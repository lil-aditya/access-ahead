// The Access Statement Builder in headless Chrome: the example, filling fields as the
// assistant does, a refused value, a repeatable row, export and import, and its shared
// check_statement read called from another origin through its action bridge.
//
//   node tools/serve.mjs &
//   node tools/e2e/builder-check.mjs [--out <folder>]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { loadConfig, option } from "../project.mjs";
import { Browser } from "./browser.mjs";

const config = await loadConfig();
const env = config.environments.local;
const out = option("out", path.join(process.cwd(), "screenshots"));
await mkdir(out, {recursive: true});
const browser = await Browser.launch(9337);
const failures = [];
const expect = (ok, text) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${text}`);
  if (!ok) {
    failures.push(text);
  }
};
try {
  const page = await browser.open(`${env.builder}/`);
  await browser.until(page, `document.querySelectorAll(".builder-section").length > 10`, 15000, "form");
  await browser.evaluate(page, `document.querySelector("#start-empty").click(), true`);
  const empty = await browser.evaluate(page, `document.querySelector("#completeness-text").textContent`);
  expect(/Answers 0 of the 19/.test(empty), `an empty draft answers nothing (${empty})`);
  await browser.evaluate(page, `document.querySelector("#load-example").click(), true`);
  const example = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    score: document.querySelector("#completeness-text").textContent,
    name: document.querySelector("#f-venue-name").value,
    door: document.querySelector("#f-entrance-doorWidthCm").value,
    preview: document.querySelectorAll("#preview .ag-section").length,
    missing: [...document.querySelectorAll("#missing-list button")].map(b => b.textContent),
  })`));
  console.log(`  example: ${example.score} next: ${example.missing.slice(0, 3).join(" | ")}`);
  expect(example.name === "Lantern Books" && example.door === "82" && example.preview > 4, "the example fills the form and the preview");
  const fill = JSON.parse(await browser.evaluate(page, `const m = await import("./js/builder-page.js");
    JSON.stringify(m.App.page.setFacts({"toilets.accessible": true, "toilets.doorWidthCm": 85, "toilets.changingPlaces": false}))`));
  const after = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    toilet: document.querySelector("#f-toilets-accessible").value,
    width: document.querySelector("#f-toilets-doorWidthCm").value,
    score: document.querySelector("#completeness-text").textContent,
  })`));
  expect(fill.ok && after.toilet === "yes" && after.width === "85", `filling fields as the assistant does updates the form (${after.score})`);
  // Through the visitors' eyes: eight kinds of visitor, and a narrower door turns wheelchair users away.
  const eyes = () => browser.evaluate(page, `JSON.stringify({
    rows: [...document.querySelectorAll("#eyes-list li")].map(li => li.className + "|" + li.querySelector(".eyes-head").textContent),
    gaps: document.querySelectorAll("#eyes-gaps li").length,
  })`).then(JSON.parse);
  const before = await eyes();
  await browser.evaluate(page, `(await import("./js/builder-page.js")).App.page.setFacts({"entrance.doorWidthCm": 60}), true`);
  const narrow = await eyes();
  const chair = rows => rows.find(r => r.includes("Uses a powered wheelchair")) || "";
  expect(before.rows.length === 8 && before.gaps > 0 && !/eyes-no/.test(chair(before.rows)) && /eyes-no/.test(chair(narrow.rows)),
    `the Builder shows the statement through eight kinds of visitor's eyes, and a 60 cm door turns wheelchair users away (${chair(narrow.rows)})`);
  await browser.evaluate(page, `(await import("./js/builder-page.js")).App.page.setFacts({"entrance.doorWidthCm": 82}), true`);
  const refused = JSON.parse(await browser.evaluate(page, `const m = await import("./js/builder-page.js");
    JSON.stringify(m.App.page.setFacts({"entrance.stepFree": false, "entrance.doorWidthCm": 9999}))`));
  const stepFree = await browser.evaluate(page, `document.querySelector("#f-entrance-stepFree").value`);
  expect(!refused.ok && /0 to 400 cm/.test(refused.reason) && stepFree === "yes", "a value out of range is refused and nothing changes");
  await browser.evaluate(page, `document.querySelector("#add-notices").click(), true`);
  await browser.evaluate(page, `{ const i = document.querySelector("#r-notices-0-text"); i.value = "Lift out of service"; i.dispatchEvent(new Event("input")); true; }`);
  const stmt = JSON.parse(await browser.evaluate(page, `const m = await import("./js/builder-model.js"); const p = await import("./js/builder-page.js");
    JSON.stringify(m.BuilderModel.toStatement(p.App.page.draft))`));
  expect(stmt.notices?.length === 1 && stmt.notices[0].affects === "lift", "a notice added with the form's button is in the statement");
  const round = JSON.parse(await browser.evaluate(page, `const m = await import("./js/builder-model.js"); const p = await import("./js/builder-page.js");
    const before = JSON.stringify(m.BuilderModel.toStatement(p.App.page.draft));
    const result = p.App.page.importJson(before);
    JSON.stringify({ok: result.ok, same: JSON.stringify(m.BuilderModel.toStatement(p.App.page.draft)) === before})`));
  expect(round.ok && round.same, "export then import gives the same statement");
  await browser.screenshot(page, path.join(out, "builder.png"));
  const problems = browser.problems(page).filter(p => !/Password field is not contained in a form/.test(p));
  expect(problems.length === 0, `no console errors on the Builder${problems.length ? `: ${problems.join(" | ")}` : ""}`);

  // Another origin calls the Builder's shared check through its action bridge. The caller
  // is a plain document on the planner's origin (its public links.json), which has no page
  // CSP: the planner's own page lists only the origins it really contacts.
  const planner = await browser.open(`${env.planner}/links.json`);
  const checked = JSON.parse(await browser.evaluate(planner, `const { BridgeCheck } = await import(${JSON.stringify(`${env.planner}/js/bridge-check.js`)});
    const origin = ${JSON.stringify(env.builder)};
    const r = await BridgeCheck.call({origin: origin, host: new URL(origin).host}, "check_statement", {json: ${JSON.stringify(JSON.stringify(stmt))}});
    JSON.stringify(r)`));
  console.log(`  checked from ${env.planner}: ${checked.completeness}; problems: ${checked.problems?.length}`);
  expect(checked.ok && /^\d+ of (19|20) /.test(checked.completeness), "another site can check a statement through the Builder's bridge");
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
