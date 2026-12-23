// Load every site's page in headless Chrome, with the hosted headers applied by
// tools/serve.mjs (start it first), and report console errors, CSP violations and whether
// the assistant mounted. Saves a full-page screenshot of each.
//
//   node tools/serve.mjs &
//   node tools/e2e/smoke.mjs [--out <folder>]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { existingSites, loadConfig, option } from "../project.mjs";
import { Browser } from "./browser.mjs";

const config = await loadConfig();
const out = option("out", path.join(process.cwd(), "screenshots"));
await mkdir(out, {recursive: true});
const browser = await Browser.launch();
let failed = false;
try {
  const only = option("only");
  for (const [name] of existingSites(config).filter(([n]) => !only || only.split(",").includes(n))) {
    const url = `${config.environments.local[name]}/`;
    const page = await browser.open(url);
    const status = await browser.until(page, `(() => { const s = document.querySelector("#assistant-status")?.textContent || ""; return s && !s.startsWith("Connecting") ? s : ""; })()`, 20000, "assistant status");
    await browser.until(page, `document.querySelector(".ag-section, .venue-card, .ag-error, svg.access-map, .builder-section") !== null`, 10000, "page content");
    const file = path.join(out, `${name}.png`);
    await browser.screenshot(page, file);
    const problems = browser.problems(page).filter(p => !/Password field is not contained in a form/.test(p));
    console.log(`\n${name}: ${url}\n  assistant: ${status}\n  screenshot: ${file}`);
    if (problems.length) {
      failed = true;
      for (const p of problems) {
        console.log(`  PROBLEM ${p}`);
      }
    } else {
      console.log("  no console errors");
    }
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
