// Copy the browser runtime and the Access Statement kit into every site, so each site
// folder can be hosted on its own. The runtime is copied unchanged from the vendored skill.
//
//   node tools/sync.mjs
import { cp, rm, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { KIT, SKILL, existingSites, loadConfig } from "./project.mjs";

const config = await loadConfig();
const kitFiles = (await readdir(KIT)).filter(name => /\.(js|css|json)$/.test(name));

for (const [name, site] of existingSites(config)) {
  const runtime = path.join(site.dir, "runtime");
  await rm(runtime, {recursive: true, force: true});
  await cp(path.join(SKILL, "runtime"), runtime, {recursive: true});
  const kit = path.join(site.dir, "kit");
  await rm(kit, {recursive: true, force: true});
  await mkdir(kit, {recursive: true});
  for (const file of kitFiles) {
    await cp(path.join(KIT, file), path.join(kit, file));
  }
  console.log(`${name}: runtime/ and kit/ (${kitFiles.length} files) copied`);
}
