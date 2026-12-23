// Shared helpers for the project tools: where things are, and the sites' configuration.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL = path.join(ROOT, "vendor", "agentify-website");
export const KIT = path.join(ROOT, "access-kit");

/**
 * Each site's Cloudflare Pages project name. Its default address is
 * https://<name>.pages.dev, or https://<prefix>-<name>.pages.dev with deploy.mjs --prefix.
 */
export const PAGES_PROJECTS = {
  planner: "access-ahead",
  cafe: "saltgrass-cafe",
  museum: "wrenmouth-sea-museum",
  theatre: "gull-street-playhouse",
  streets: "wrenmouth-streets",
  builder: "access-statement-builder",
  library: "wrenmouth-library",
};

/**
 * Say whether a file of the kit is one each site serves from its kit/ folder: the modules,
 * the stylesheet and the schema, but not the kit's own package.json.
 *
 * :param name: A file name in access-kit/.
 * :return: True to copy it.
 */
export function isKitFile(name) {
  return /\.(js|css|json)$/.test(name) && name !== "package.json";
}

/**
 * Read sites.config.json.
 *
 * :return: The configuration, with each site's absolute folder added as dir.
 */
export async function loadConfig() {
  const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
  for (const [name, site] of Object.entries(config.sites)) {
    site.dir = path.join(ROOT, site.folder);
    site.exists = existsSync(site.dir);
    if (!site.exists) {
      console.warn(`WARNING: ${name}: ${site.folder} does not exist yet; skipped.`);
    }
  }
  return config;
}

/**
 * Give the sites whose folders exist.
 *
 * :param config: The configuration from loadConfig().
 * :return: [name, site] pairs.
 */
export function existingSites(config) {
  return Object.entries(config.sites).filter(([, site]) => site.exists);
}

/**
 * Read the value of a --name option from the command line.
 *
 * :param name: The option name without dashes.
 * :param fallback: The value when the option is absent.
 * :return: The value.
 */
export function option(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}
