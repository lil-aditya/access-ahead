// Screenshot every site at 320 px wide, the width WCAG 2.2's reflow criterion (1.4.10) asks
// for, which is also a small phone, and report anything wider than the screen, which would
// make the page scroll sideways. The planner is checked in its busiest state: the example
// day, with the table of days and every folded part open.
//
//   node tools/serve.mjs &
//   node tools/e2e/mobile.mjs [--out <folder>]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { existingSites, loadConfig, option } from "../project.mjs";
import { Browser } from "./browser.mjs";

const config = await loadConfig();
const out = option("out", path.join(process.cwd(), "screenshots"));
await mkdir(out, {recursive: true});
const WIDTH = 320;
const browser = await Browser.launch(9336);
let failed = false;
try {
  for (const [name] of existingSites(config)) {
    const page = await browser.open("about:blank");
    await browser.client.send("Emulation.setDeviceMetricsOverride", {width: WIDTH, height: 720, deviceScaleFactor: 1, mobile: true}, page);
    await browser.goto(page, `${config.environments.local[name]}/`);
    await browser.until(page, `(() => { const s = document.querySelector("#assistant-status")?.textContent || ""; return s && !s.startsWith("Connecting"); })()`, 20000, "assistant status");
    if (name === "planner") {
      await browser.evaluate(page, `localStorage.clear(), document.querySelector("#try-example").click(), true`);
      await browser.until(page, `document.querySelector("#try-example-note").textContent.startsWith("The example is filled in")`, 30000, "the example day");
      await browser.evaluate(page, `document.querySelectorAll("details").forEach(d => d.open = true), true`);
    }
    if (name === "streets") {
      // At its busiest: a town imported from OpenStreetMap, with a route checked on it.
      await browser.evaluate(page, `document.querySelector("#osm-sample").click(), true`);
      await browser.until(page, `!document.querySelector("#osm-network").hidden`, 15000, "the sample export read");
      await browser.evaluate(page, `document.querySelector("#osm-route-form button[type=submit]").click(), document.querySelectorAll("details").forEach(d => d.open = true), true`);
    }
    const wide = JSON.parse(await browser.evaluate(page, `JSON.stringify({
      scroll: document.documentElement.scrollWidth,
      offenders: [...document.querySelectorAll("body *")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > ${WIDTH + 2} && getComputedStyle(e).position !== "fixed"; })
        .filter(e => !e.closest(".table-wrap, .code, pre"))
        .slice(0, 8).map(e => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && typeof e.className === "string" ? "." + e.className.split(" ").join(".") : "") + " " + Math.round(e.getBoundingClientRect().right)),
    })`));
    const file = path.join(out, `${name}-mobile.png`);
    await browser.screenshot(page, file, WIDTH);
    if (name === "planner") {
      await browser.evaluate(page, `localStorage.clear(), true`);
    }
    const ok = wide.scroll <= WIDTH + 2;
    failed ||= !ok;
    console.log(`${ok ? "PASS" : "FAIL"} ${name}: page width ${wide.scroll}px${ok ? "" : `; too wide: ${wide.offenders.join(", ")}`}\n  ${file}`);
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
