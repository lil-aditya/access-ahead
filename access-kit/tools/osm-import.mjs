#!/usr/bin/env node
// Turn an OpenStreetMap export into a street network for the Access Statement kit.
//
//   node access-kit/tools/osm-import.mjs export.osm --name "Wrenmouth town centre" \
//     --venue 123456789=saltgrass_cafe --out street-network.json
//
// The export is the .osm file from openstreetmap.org's Export button, or Overpass JSON. The
// network goes to --out, or to standard output; what was read, and what the map does not say
// yet, goes to standard error. Nothing is sent anywhere.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { AccessOsm } from "../access-osm.js";

const USAGE = `Usage: node osm-import.mjs <export.osm or export.json> [options]

  --name TEXT          The area's name, such as "Wrenmouth town centre".
  --page URL           The area's public page.
  --date YYYY-MM-DD    When the map was checked (default today).
  --by TEXT            Who checked it.
  --venue ID=NETWORK   A venue on the map: its OpenStreetMap node id (the venue or its
                       entrance) and its agentic website's network name. Repeat for each.
  --out FILE           Where to write the network (default: standard output).`;

/**
 * Read the command line.
 *
 * :param argv: The arguments after the script.
 * :return: {file, options, out}.
 * :raises Error: With the usage, when it cannot be read.
 */
export function readArgs(argv) {
  const options = {venues: {}};
  let file = null;
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`${arg} needs a value.\n\n${USAGE}`);
      }
      return argv[++i];
    };
    if (arg === "--name" || arg === "--page" || arg === "--date" || arg === "--by") {
      options[arg.slice(2)] = value();
    } else if (arg === "--venue") {
      const [id, network] = value().split("=");
      if (!/^-?\d+$/.test(id || "") || !/^[A-Za-z0-9_-]+$/.test(network || "")) {
        throw new Error(`--venue takes NODEID=network_name, such as 123456789=saltgrass_cafe.\n\n${USAGE}`);
      }
      options.venues[id] = network;
    } else if (arg === "--out") {
      out = value();
    } else if (arg === "--help" || arg === "-h") {
      throw new Error(USAGE);
    } else if (!arg.startsWith("--") && file === null) {
      file = arg;
    } else {
      throw new Error(`Unknown option ${arg}.\n\n${USAGE}`);
    }
  }
  if (!file) {
    throw new Error(USAGE);
  }
  return {file, options, out};
}

/**
 * The report in plain words.
 */
export function describe(report) {
  const lines = [
    `Read ${report.ways} ways: ${report.places} places and ${report.paths} paths, ${(report.lengthM / 1000).toFixed(1)} km in all.`,
    `The map gives the slope of ${report.known.gradientPct}% of paths, the width of ${report.known.widthCm}%, the surface of ${report.known.surface}%, and the kerbs at ${report.known.kerbCm}% of ${report.crossings} crossings.`,
  ];
  if (report.next.length) {
    lines.push("To survey next:", ...report.next.map(t => `  - ${t}`));
  }
  if (report.skipped.length) {
    lines.push("Left out:", ...report.skipped.map(t => `  - ${t}`));
  }
  return lines.join("\n");
}

async function main() {
  const {file, options, out} = readArgs(process.argv.slice(2));
  const {network, report} = AccessOsm.toNetwork(await readFile(file, "utf8"), options);
  const json = `${JSON.stringify(network, null, 2)}\n`;
  if (out) {
    await writeFile(out, json);
  } else {
    process.stdout.write(json);
  }
  process.stderr.write(`${describe(report)}\n${out ? `Wrote ${out}.\n` : ""}`);
}

// Run when called as a script, not when a test imports it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
