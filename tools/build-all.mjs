// Build (or, with --check, verify) every site's published network files with the
// agentify-website skill's own build script.
//
//   node tools/build-all.mjs [--check]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { SKILL, existingSites, loadConfig } from "./project.mjs";

const config = await loadConfig();
const check = process.argv.includes("--check");
let failed = false;
for (const [name, site] of existingSites(config)) {
  const args = [
    path.join(SKILL, "scripts", "build_network.mjs"),
    path.join(site.dir, `${site.network}.hocon`),
    "--manifest",
    path.join(site.dir, "agent-manifest.json"),
  ];
  if (check) {
    args.push("--check");
  }
  console.log(`\n===== ${name} (${site.network}) =====`);
  const result = spawnSync(process.execPath, args, {stdio: "inherit"});
  if (result.status !== 0) {
    failed = true;
  }
}
if (failed) {
  console.error("\nERROR: at least one site failed. See above.");
  process.exit(1);
}
console.log("\nOK: every site built.");
