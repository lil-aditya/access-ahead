// Every site carries its own copy of the kit and the runtime, so each can be hosted alone.
// These tests fail when a copy differs from its source: run `node tools/sync.mjs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT, SKILL, KIT, loadConfig, existingSites, isKitFile } from "../tools/project.mjs";

function files(dir, base = dir) {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full, base) : [path.relative(base, full)];
  });
}

const config = await loadConfig();

test("each site's kit/ is the Access Statement kit, byte for byte", () => {
  const kitFiles = readdirSync(KIT).filter(isKitFile);
  for (const [name, site] of existingSites(config)) {
    assert.deepEqual(readdirSync(path.join(site.dir, "kit")).sort(), kitFiles.slice().sort(), `${name}/kit/ has other files: run node tools/sync.mjs`);
    for (const file of kitFiles) {
      assert.ok(readFileSync(path.join(KIT, file)).equals(readFileSync(path.join(site.dir, "kit", file))), `${name}/kit/${file} is stale: run node tools/sync.mjs`);
    }
  }
});

test("a site's samples/ are the kit's examples, byte for byte", () => {
  let checked = 0;
  for (const [name, site] of existingSites(config)) {
    for (const file of site.samples || []) {
      assert.ok(readFileSync(path.join(KIT, "examples", file)).equals(readFileSync(path.join(site.dir, "samples", file))), `${name}/samples/${file} is stale: run node tools/sync.mjs`);
      checked++;
    }
  }
  assert.ok(checked > 0, "the streets site serves the kit's sample export");
});

test("each site's runtime/ is the skill's runtime, unchanged", () => {
  const runtime = path.join(SKILL, "runtime");
  const expected = files(runtime);
  for (const [name, site] of existingSites(config)) {
    const copy = path.join(site.dir, "runtime");
    assert.deepEqual(files(copy).sort(), expected.slice().sort(), `${name}/runtime has other files`);
    for (const file of expected) {
      assert.ok(readFileSync(path.join(runtime, file)).equals(readFileSync(path.join(copy, file))), `${name}/runtime/${file} differs`);
    }
  }
  assert.ok(ROOT);
});

test("the kit's package.json exports every file a site copies, and each module loads", async () => {
  const pkg = JSON.parse(readFileSync(path.join(KIT, "package.json"), "utf8"));
  const kitFiles = readdirSync(KIT).filter(isKitFile).sort();
  assert.deepEqual(Object.keys(pkg.exports).sort(), kitFiles.map(f => `./${f}`));
  // Besides the files sites copy, the package ships its docs, its example and its tool.
  const extras = ["README.md", "CHANGELOG.md", "examples/harbour-sample.osm", "tools/osm-import.mjs"];
  assert.deepEqual(pkg.files.filter(f => !extras.includes(f)).sort(), kitFiles);
  for (const extra of extras) {
    assert.ok(pkg.files.includes(extra), `the package ships ${extra}`);
    assert.ok(statSync(path.join(KIT, extra)).isFile(), `${extra} exists`);
  }
  assert.equal(pkg.bin["access-osm-import"], "./tools/osm-import.mjs");
  for (const [key, target] of Object.entries(pkg.exports)) {
    assert.equal(key, target);
    if (key.endsWith(".js")) {
      const module = await import(new URL(target, `file:///${KIT.replace(/\\/g, "/")}/`).href);
      assert.ok(Object.keys(module).length > 0, `${key} exports something`);
    }
  }
});
