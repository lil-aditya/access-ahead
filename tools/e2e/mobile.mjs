// Screenshot every site at a phone's width (390 px) and report anything wider than the
// screen, which would make the page scroll sideways.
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
const browser = await Browser.launch(9336);
let failed = false;
try {
  for (const [name] of existingSites(config)) {
    const page = await browser.open("about:blank");
    await browser.client.send("Emulation.setDeviceMetricsOverride", {width: 390, height: 844, deviceScaleFactor: 1, mobile: true}, page);
    await browser.goto(page, `${config.environments.local[name]}/`);
    await browser.until(page, `(() => { const s = document.querySelector("#assistant-status")?.textContent || ""; return s && !s.startsWith("Connecting"); })()`, 20000, "assistant status");
    const wide = JSON.parse(await browser.evaluate(page, `JSON.stringify({
      scroll: document.documentElement.scrollWidth,
      offenders: [...document.querySelectorAll("body *")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > 392 && getComputedStyle(e).position !== "fixed"; })
        .filter(e => !e.closest(".table-wrap, .code, pre"))
        .slice(0, 8).map(e => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && typeof e.className === "string" ? "." + e.className.split(" ").join(".") : "") + " " + Math.round(e.getBoundingClientRect().right)),
    })`));
    const file = path.join(out, `${name}-mobile.png`);
    await browser.screenshot(page, file, 390);
    const ok = wide.scroll <= 392;
    failed ||= !ok;
    console.log(`${ok ? "PASS" : "FAIL"} ${name}: page width ${wide.scroll}px${ok ? "" : `; too wide: ${wide.offenders.join(", ")}`}\n  ${file}`);
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
