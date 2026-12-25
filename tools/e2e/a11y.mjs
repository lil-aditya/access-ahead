// Audit every site with axe-core in headless Chrome: each page as it loads, its 404 page,
// and the busier states a visitor reaches (the planner with every site's answer, the route
// map and the days that work; the streets page's route check; the Builder with its example).
//
// Rules: WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's best practices. A WCAG
// failure in this project's own markup fails the audit. A best-practice finding is a
// warning. A finding only inside the agent runtime's chat, which is the upstream runtime
// copied unchanged, is listed separately and does not fail the audit.
//
// axe-core (MPL-2.0, Deque Systems) is not copied into this project. The first run
// downloads the pinned version, checks its SHA-256, and keeps it in .cache/.
//
//   node tools/serve.mjs &
//   node tools/e2e/a11y.mjs [--only planner,builder]
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, existingSites, loadConfig, option } from "../project.mjs";
import { Browser } from "./browser.mjs";

const AXE_VERSION = "4.14.1";
const AXE_SHA256 = "29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c";
const AXE_URL = `https://cdn.jsdelivr.net/npm/axe-core@${AXE_VERSION}/axe.min.js`;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/**
 * Give axe-core's source: from .cache/ when it is there and intact, else downloaded.
 *
 * :return: The script text.
 * :raises Error: When the download fails or its hash is not the pinned one.
 */
async function axeSource() {
  const file = path.join(ROOT, ".cache", `axe-core-${AXE_VERSION}.min.js`);
  const digest = bytes => createHash("sha256").update(bytes).digest("hex");
  if (existsSync(file)) {
    const bytes = readFileSync(file);
    if (digest(bytes) === AXE_SHA256) {
      return bytes.toString("utf8");
    }
  }
  console.log(`Downloading axe-core ${AXE_VERSION} from ${AXE_URL}`);
  const response = await fetch(AXE_URL);
  if (!response.ok) {
    throw new Error(`Could not download axe-core: ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (digest(bytes) !== AXE_SHA256) {
    throw new Error("The downloaded axe-core does not match the pinned SHA-256; not using it.");
  }
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, bytes);
  return bytes.toString("utf8");
}

const config = await loadConfig();
const env = config.environments.local;
const only = option("only");
const axe = await axeSource();
const browser = await Browser.launch(9336);
const failures = [];
let warnings = 0;
let upstream = 0;

/**
 * Open a page with its CSP set aside, so axe can run in it. smoke.mjs checks the pages
 * under their real headers; this audit checks only what a visitor perceives.
 *
 * :param url: The address.
 * :return: The page's session id.
 */
async function open(url) {
  const {targetId} = await browser.client.send("Target.createTarget", {url: "about:blank"});
  const page = await browser.attach(targetId);
  await browser.client.send("Page.setBypassCSP", {enabled: true}, page);
  await browser.goto(page, url);
  return page;
}

/**
 * Run axe on a page in its current state and report what it found.
 *
 * :param page: The page's session id.
 * :param label: What the report calls this state.
 */
async function audit(page, label) {
  const loaded = await browser.client.send("Runtime.evaluate", {expression: `${axe}\n;typeof axe`, returnByValue: true}, page);
  if (loaded.result?.value !== "object") {
    throw new Error(`axe-core did not load on ${label}`);
  }
  const options = JSON.stringify({runOnly: {type: "tag", values: TAGS}, resultTypes: ["violations"], iframes: false});
  const run = await browser.client.send("Runtime.evaluate", {
    expression: `(async () => {
      const result = await axe.run(document, ${options});
      const inRuntime = target => {
        try {
          return !!document.querySelector(target[target.length - 1])?.closest("[data-ns-slot]");
        } catch {
          return false;
        }
      };
      return JSON.stringify(result.violations.map(v => ({
        id: v.id, impact: v.impact, help: v.help, wcag: v.tags.some(t => /^wcag2/.test(t)),
        nodes: v.nodes.map(n => ({target: n.target.join(" "), runtime: inRuntime(n.target), summary: (n.failureSummary || "").replace(/\\s+/g, " ").slice(0, 240)})),
      })));
    })()`,
    awaitPromise: true, returnByValue: true,
  }, page);
  if (run.exceptionDetails) {
    throw new Error(`axe failed on ${label}: ${run.exceptionDetails.exception?.description || run.exceptionDetails.text}`);
  }
  const violations = JSON.parse(run.result.value);
  const ours = violations.map(v => ({...v, nodes: v.nodes.filter(n => !n.runtime)})).filter(v => v.nodes.length);
  const theirs = violations.map(v => ({...v, nodes: v.nodes.filter(n => n.runtime)})).filter(v => v.nodes.length);
  const failing = ours.filter(v => v.wcag);
  console.log(`${failing.length ? "FAIL" : "PASS"} ${label}: ${failing.length} WCAG A/AA issues, ${ours.length - failing.length} best-practice warnings, ${theirs.length} in the upstream runtime`);
  for (const v of ours) {
    console.log(`  ${v.wcag ? "WCAG" : "warn"} ${v.id} (${v.impact}): ${v.help}`);
    for (const n of v.nodes.slice(0, 4)) {
      console.log(`       at ${n.target}: ${n.summary}`);
    }
    if (v.nodes.length > 4) {
      console.log(`       and ${v.nodes.length - 4} more`);
    }
  }
  for (const v of theirs) {
    console.log(`  runtime ${v.id} (${v.impact}): ${v.help}`);
    for (const n of v.nodes.slice(0, 2)) {
      console.log(`       at ${n.target}: ${n.summary}`);
    }
  }
  if (failing.length) {
    failures.push(label);
  }
  warnings += ours.length - failing.length;
  upstream += theirs.length;
}

const wanted = name => !only || only.split(",").includes(name);
try {
  for (const [name] of existingSites(config).filter(([n]) => wanted(n))) {
    const page = await open(`${env[name]}/`);
    await browser.until(page, `(() => { const s = document.querySelector("#assistant-status")?.textContent || ""; return s && !s.startsWith("Connecting"); })()`, 20000, `${name}: assistant status`);
    await audit(page, `${name}: the page as it loads`);
    const missing = await open(`${env[name]}/no/such/page`);
    await audit(missing, `${name}: the 404 page`);
    if (name === "planner") {
      for (const doc of ["accessibility.html", "privacy.html"]) {
        await audit(await open(`${env[name]}/${doc}`), `planner: ${doc}`);
      }
    }

    if (name === "planner") {
      await browser.evaluate(page, `(() => {
        const f = document.querySelector("#needs-form");
        f.elements.mobility.value = "powered_wheelchair";
        f.elements.mobility.dispatchEvent(new Event("change", {bubbles: true}));
        f.elements.chairWidthCm.value = "68";
        f.elements.chairWidthCm.dispatchEvent(new Event("input", {bubbles: true}));
        for (const field of ["changingPlaces", "accessibleToilet", "quiet", "companion", "captions"]) {
          if (f.elements[field]) {
            f.elements[field].checked = true;
            f.elements[field].dispatchEvent(new Event("change", {bubbles: true}));
          }
        }
        document.querySelector("#ask-all").click();
        return true;
      })()`);
      await browser.until(page, `[...document.querySelectorAll(".venue-card")].every(c => c.dataset.overall && c.dataset.overall !== "none") && document.querySelectorAll("#route-legs li.leg").length === 2`, 40000, "planner: every site answered");
      await audit(page, "planner: verdicts, route map and legs");
      await browser.evaluate(page, `document.querySelector("#plan-times").click(), true`);
      // On a day every venue is closed, such as Boxing Day, the result is the list of stops left out.
      await browser.until(page, `document.querySelectorAll("#schedule-result .tl-stop, #schedule-result .tl-left li").length > 0`, 15000, "planner: times worked out");
      // Open the folded parts, the day in plain words and each journey's steps, so they are audited too.
      await browser.evaluate(page, `document.querySelectorAll("#day details").forEach(d => d.open = true), true`);
      await audit(page, "planner: the times worked out, with plain words and steps open");
      await browser.evaluate(page, `{ document.querySelector("#venue-address").value = ${JSON.stringify(config.environments.local.library)}; document.querySelector("#add-venue-button").click(); true; }`);
      await browser.until(page, `!!document.querySelector(".venue-card .added-tag")`, 20000, "planner: a venue added");
      await audit(page, "planner: a venue added by its address");
      await browser.evaluate(page, `{ document.querySelector("#person-label").value = "Sam"; document.querySelector("#add-person-form").requestSubmit();
        const f = document.querySelector("#needs-form"); f.elements.signLanguage.checked = true; f.elements.signLanguage.dispatchEvent(new Event("change", {bubbles: true})); true; }`);
      await browser.until(page, `document.querySelectorAll(".person").length === 2`, 5000, "planner: a group of two");
      await audit(page, "planner: a group of two, with each person's results");
      await browser.evaluate(page, `document.querySelector("#find-days").click(), true`);
      await browser.until(page, `document.querySelectorAll("#days-result tbody tr").length > 0`, 30000, "planner: days worked out");
      await audit(page, "planner: days that work");
    }
    if (["cafe", "museum", "theatre", "library"].includes(name)) {
      // Who it works for shows on a day the venue is open: try the coming days until one is.
      await browser.evaluate(page, `(async () => {
        const input = document.querySelector(".ag-datebar input");
        for (let i = 1; i < 21 && !document.querySelector(".ag-who"); i++) {
          const d = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
          input.value = d;
          input.dispatchEvent(new Event("change"));
          await new Promise(r => setTimeout(r, 150));
        }
        return true;
      })()`);
      await browser.until(page, `!!document.querySelector(".ag-who li")`, 10000, `${name}: an open day`);
      await audit(page, `${name}: an open day, with who it works for`);
    }
    if (name === "streets") {
      await browser.until(page, `!!document.querySelector("#streets-map svg.access-map")`, 15000, "streets map");
      await browser.evaluate(page, `{
        const f = document.querySelector("#route-form").elements;
        f.from.value = "museum"; f.to.value = "theatre"; f.mobility.value = "manual_wheelchair"; f.chairWidthCm.value = "64"; f.stairs.value = "no";
        document.querySelector("#route-form button[type=submit]").click();
        true;
      }`);
      await browser.until(page, `document.querySelector("#route-result")?.innerText.trim().length > 0`, 10000, "streets: route result");
      await audit(page, "streets: a route checked");
      // Another town published from OpenStreetMap: the report, the map and a route on it.
      await browser.evaluate(page, `document.querySelector("#osm-sample").click(), true`);
      await browser.until(page, `!document.querySelector("#osm-network").hidden`, 15000, "streets: the sample export read");
      await browser.evaluate(page, `document.querySelector("#osm-route-form button[type=submit]").click(), true`);
      await browser.until(page, `document.querySelector("#osm-route-result")?.innerText.trim().length > 0`, 10000, "streets: a route on the imported town");
      await audit(page, "streets: a town imported from OpenStreetMap, with a route on it");
    }
    if (name === "builder") {
      await browser.until(page, `document.querySelectorAll(".builder-section").length > 10`, 15000, "builder form");
      await browser.evaluate(page, `document.querySelector("#load-example").click(), true`);
      await browser.until(page, `document.querySelectorAll("#preview .ag-section").length > 0`, 10000, "builder preview");
      await audit(page, "builder: the example statement");
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${failures.length ? `${failures.length} states FAILED: ${failures.join("; ")}` : "ALL PASSED"} (${warnings} best-practice warnings, ${upstream} findings in the upstream runtime)`);
process.exit(failures.length ? 1 : 0);
