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
    // A mistyped address: the site's own 404 page, with status 404, styled from any depth.
    const missingUrl = `${url}no/such/page`;
    const missing = await fetch(missingUrl);
    const missingPage = await browser.open(missingUrl);
    const missingView = JSON.parse(await browser.evaluate(missingPage, `JSON.stringify({h1: document.querySelector("h1")?.textContent || "", styled: getComputedStyle(document.querySelector(".site-header") || document.body).borderBottomStyle !== "none" || getComputedStyle(document.body).fontFamily !== "Times New Roman"})`));
    // Chrome logs the page's own 404 status; anything else is a problem.
    const missingProblems = browser.problems(missingPage).filter(p => !(p.includes("status of 404") && p.trim().endsWith(missingUrl)));
    const missingOk = missing.status === 404 && missingView.h1 === "There is no page at this address" && missingView.styled && missingProblems.length === 0;
    console.log(`  ${missingOk ? "404 page OK" : "404 page PROBLEM"}: ${missing.status} ${missingView.h1}${missingProblems.length ? ` | ${missingProblems.join(" | ")}` : ""}`);
    failed ||= !missingOk;
    // The planner's accessibility statement and privacy notice: static, under their own CSP.
    for (const doc of name === "planner" ? ["accessibility.html", "privacy.html"] : []) {
      const docPage = await browser.open(`${url}${doc}`);
      const view = JSON.parse(await browser.evaluate(docPage, `JSON.stringify({h1: document.querySelector("h1")?.textContent || "", sections: document.querySelectorAll("main h2").length, links: [...document.querySelectorAll("main a")].map(a => a.getAttribute("href"))})`));
      const docOk = view.h1.length > 0 && view.sections >= 3 && browser.problems(docPage).length === 0;
      console.log(`  ${docOk ? "OK" : "PROBLEM"} ${doc}: ${view.h1} (${view.sections} sections)${browser.problems(docPage).length ? ` | ${browser.problems(docPage).join(" | ")}` : ""}`);
      failed ||= !docOk;
    }
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
