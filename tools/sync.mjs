// Copy the browser runtime and the Access Statement kit into every site, so each site
// folder can be hosted on its own. The runtime is copied unchanged from the vendored skill.
// A site that lists "samples" in sites.config.json also gets those kit examples, in
// samples/.
//
//   node tools/sync.mjs
import { cp, rm, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { KIT, SKILL, existingSites, isKitFile, loadConfig } from "./project.mjs";

const config = await loadConfig();
const kitFiles = (await readdir(KIT)).filter(isKitFile);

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
  const samples = site.samples || [];
  if (samples.length) {
    const dir = path.join(site.dir, "samples");
    await rm(dir, {recursive: true, force: true});
    await mkdir(dir, {recursive: true});
    for (const file of samples) {
      await cp(path.join(KIT, "examples", file), path.join(dir, file));
    }
  }
  console.log(`${name}: runtime/ and kit/ (${kitFiles.length} files)${samples.length ? ` and samples/ (${samples.length})` : ""} copied`);
}
