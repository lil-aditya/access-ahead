// The agent path with a REAL model, end to end in headless Chrome: the same two turns as
// agent-check.mjs, but the planner and every partner network run on your own key and
// router, as a visitor's would. Use it once before recording the video or submitting.
//
//   LIVE_KEY=<your key> node tools/e2e/live-check.mjs                 (Otari, the default router)
//   LIVE_KEY=<your key> node tools/e2e/live-check.mjs --provider openrouter --model <model id>
//   LIVE_KEY=<your key> node tools/e2e/live-check.mjs --router <https://.../v1> --model <model>
//
// Options: --turns 1 (skip the seat request), --date YYYY-MM-DD, --out <folder>.
//
// It costs a few cents: about a dozen model calls per turn. Use a key with a low spending
// limit. The key is read from LIVE_KEY only, typed into the page's AI model settings as a
// visitor would, and never written to a file or printed. The browser may reach this
// computer and your router's host, nothing else. The theatre request it makes is stored
// only in the test browser, which is deleted at the end.
//
// Stop any other `node tools/serve.mjs` first: this starts its own on the same ports.
import { spawn } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ROOT, loadConfig, option } from "../project.mjs";
import { AccessFacts } from "../../access-kit/access-facts.js";
import { VenueData as TheatreData } from "../../sites/theatre/js/venue-data.js";
import { Browser } from "./browser.mjs";

const PROVIDERS = {
  otari: {router: "https://api.otari.ai/api/v1", model: "alibaba/qwen3.8-flash"},
  openrouter: {router: "https://openrouter.ai/api/v1", model: null},
};
const key = process.env.LIVE_KEY || "";
const provider = option("provider", "otari");
const preset = PROVIDERS[provider] || {router: null, model: null};
const router = option("router", preset.router);
const model = option("model", preset.model);
if (!key || !router || !model) {
  console.error([
    "Set LIVE_KEY to your model provider's key, then run this again. For example:",
    "  PowerShell:  $env:LIVE_KEY = \"<key>\"; node tools/e2e/live-check.mjs",
    "  bash:        LIVE_KEY=<key> node tools/e2e/live-check.mjs",
    "Otari is the default. For OpenRouter add --provider openrouter --model <model id>;",
    "for any OpenAI-compatible router add --router <base URL ending in /v1> --model <model>.",
  ].join("\n"));
  process.exit(2);
}
const mask = text => String(text).split(key).join("[your key]");
const routerUrl = new URL(router);
const loopbackRouter = ["127.0.0.1", "localhost", "[::1]"].includes(routerUrl.hostname);
const turns = Number(option("turns", "2"));
const NAME = "Live Test Visitor";
const EMAIL = "live.test@example.org";
const config = await loadConfig();
const env = config.environments.local;
const out = option("out", path.join(process.cwd(), "screenshots"));
await mkdir(out, {recursive: true});
const today = AccessFacts.todayIso();
// The next Saturday with a performance, unless a date is given.
let date = option("date");
if (!date) {
  date = AccessFacts.addDays(today, 1);
  while (AccessFacts.dayName(date) !== "Sat" || !AccessFacts.sessionsOn(TheatreData.statement(), date).length) {
    date = AccessFacts.addDays(date, 1);
  }
}
const findings = [];
const expect = (ok, text) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${mask(text)}`);
  findings.push({ok, text: mask(text)});
};

const logFile = path.join(os.tmpdir(), `access-ahead-live-check-${Date.now()}.jsonl`);
const serveArgs = [path.join(ROOT, "tools", "serve.mjs"), "--log", logFile];
if (loopbackRouter) {
  serveArgs.push("--extra-connect", routerUrl.origin);
}
const server = spawn(process.execPath, serveArgs, {stdio: ["ignore", "pipe", "inherit"]});
await new Promise((resolve, reject) => {
  let seen = 0;
  server.on("exit", code => reject(new Error(`tools/serve.mjs stopped (${code}): is another server using the ports?`)));
  server.stdout.on("data", chunk => {
    seen += (String(chunk).match(/header rules/g) || []).length;
    if (seen >= Object.keys(config.sites).length) {
      resolve();
    }
  });
});
const browser = await Browser.launch(9337, {allowHosts: loopbackRouter ? [] : [routerUrl.hostname]});

/**
 * Send one message and answer consent cards and the theatre's window prompt until the turn
 * ends. Counts the page's requests to the router while it runs.
 */
async function runTurn(page, message, onWindow) {
  const cards = [];
  const started = Date.now();
  const calls = {requests: 0, failed: []};
  const listener = event => {
    if (event.sessionId !== page) {
      return;
    }
    if (event.method === "Network.requestWillBeSent" && event.params.request.method === "POST" && event.params.request.url.startsWith(router)) {
      calls.requests++;
    }
    if (event.method === "Network.responseReceived" && event.params.response.url.startsWith(router) && event.params.response.status >= 400) {
      calls.failed.push(event.params.response.status);
    }
  };
  browser.client.onEvent(listener);
  await browser.evaluate(page, `{ const i = document.querySelector("#ns-input"); i.value = ${JSON.stringify(message)}; document.querySelector("#ns-send").click(); "sent"; }`);
  const deadline = Date.now() + 240000;
  let active = false;
  while (Date.now() < deadline) {
    const state = JSON.parse(await browser.evaluate(page, `JSON.stringify({
      turn: document.querySelector(".ns-inputbar")?.dataset.turnActive || null,
      consent: document.querySelector(".ns-consent:not(.ns-action-window) .ns-consent-actions")?.closest(".ns-consent").innerText || null,
      prompt: document.querySelector(".ns-action-window .ns-consent-actions")?.closest(".ns-action-window").innerText || null,
    })`));
    if (state.turn === "true") {
      active = true;
    }
    if (state.consent) {
      cards.push(state.consent.replace(/\s+/g, " ").trim());
      await browser.evaluate(page, `{ const b = document.querySelector('.ns-consent:not(.ns-action-window) .ns-consent-actions button[data-d="allow"]'); b?.click(); Boolean(b); }`);
    } else if (state.prompt) {
      await browser.gesture(page, `(() => { const b = document.querySelector('.ns-action-window .ns-consent-actions button[data-d="open"]'); b?.click(); return Boolean(b); })()`);
      await onWindow();
    } else if (active && state.turn !== "true") {
      break;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  browser.client.offEvent(listener);
  const reply = await browser.evaluate(page, `[...document.querySelectorAll("#ns-msgs .ns-msg.bot")].map(m => m.innerText).pop() || ""`);
  return {cards, reply: mask(reply), seconds: Math.round((Date.now() - started) / 1000), calls, timedOut: Date.now() >= deadline};
}

const report = [`# Live check: ${new Date().toISOString()}`, "", `Router: ${routerUrl.origin}, model ${model}. Date planned: ${AccessFacts.dateText(date)} (${date}).`, ""];
try {
  const page = await browser.open(`${env.planner}/`);
  await browser.client.send("Network.enable", {}, page);
  await browser.until(page, `typeof window.__nsweb === "object" && !!document.querySelector("#ns-apply")`, 20000, "runtime ready");
  await browser.evaluate(page, `{
    for (const [id, value] of [["#ns-key", ${JSON.stringify(key)}], ["#ns-router", ${JSON.stringify(router)}], ["#ns-model", ${JSON.stringify(model)}]]) {
      const input = document.querySelector(id); input.value = value; input.dispatchEvent(new Event("input", {bubbles: true}));
    }
    document.querySelector("#ns-apply").click(); "applied";
  }`);
  await browser.until(page, `!!window.__nsweb?.engine?.byokKey && !!document.querySelector("#ns-send")`, 20000, "key applied");
  const logStart = Date.now();

  // ---- Turn 1 ----
  // The video's opening message: the visitor's needs, and a companion's.
  const ask1 = `I use a powered wheelchair, 68 cm wide, and I need an accessible toilet and a Changing Places toilet. My son Sam needs somewhere quiet. Plan ${AccessFacts.dateText(date)}: lunch at Saltgrass at 12:30, the museum at 14:00 and the 19:30 show at Gull Street, and check the routes between them.`;
  console.log(`Turn 1 (a real model; this takes up to a few minutes): ${ask1}`);
  const turn1 = await runTurn(page, ask1, async () => {});
  const plan = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    venues: [...document.querySelectorAll(".venue-card")].map(c => ({id: c.id, overall: c.dataset.overall, badge: c.querySelector(".overall")?.textContent || "", meta: c.querySelector(".facts-meta")?.textContent || "", time: c.querySelector(".time-badge").textContent})),
    legs: [...document.querySelectorAll("#route-legs li.leg")].map(li => li.innerText.replace(/\\s+/g, " ").slice(0, 200)),
    needs: document.querySelector("#needs-summary").textContent,
    people: (await import("./js/planner-page.js")).App.page.store.people.map(p => ({label: p.label, mobility: p.needs.mobility, chair: p.needs.chairWidthCm, quiet: p.needs.quiet})),
  })`));
  report.push("## Turn 1", "", `> ${ask1}`, "", `${turn1.seconds} s, ${turn1.calls.requests} model requests${turn1.calls.failed.length ? `, failed: ${turn1.calls.failed.join(", ")}` : ""}${turn1.timedOut ? ", TIMED OUT" : ""}.`, "", "Consent cards:", "", ...turn1.cards.map(c => `- ${c}`), "", "Plan on the page:", "", ...plan.venues.map(v => `- ${v.id} at ${v.time || "no time"}: ${v.badge || v.overall} (${v.meta})`), ...plan.legs.map(l => `- ${l}`), "", "Reply:", "", turn1.reply, "");
  console.log(`\nTurn 1 took ${turn1.seconds} s with ${turn1.calls.requests} model requests.\nReply: ${turn1.reply.slice(0, 600)}\n`);
  expect(!turn1.timedOut && turn1.calls.failed.length === 0, `the router accepted every request (${turn1.calls.requests} requests${turn1.calls.failed.length ? `; failed with ${turn1.calls.failed.join(", ")}` : ""})`);
  const you = plan.people[0];
  expect(you.mobility === "powered_wheelchair" && you.chair === 68, `the planner recorded the visitor's needs (${you.mobility}/${you.chair})`);
  expect(plan.people.length >= 2 && plan.people.slice(1).some(p => p.quiet), `the planner recorded the companion's needs under their name (${plan.people.map(p => p.label).join(", ")})`);
  expect(plan.venues.map(v => v.time).join(",") === "12:30,14:00,19:30", `the planner set the day and its times (${plan.venues.map(v => `${v.id} ${v.time || "-"}`).join(", ")})`);
  expect(turn1.cards.length === 4, `four consent cards, one per site (${turn1.cards.length})`);
  expect(turn1.cards.every(c => c.includes(`Access facts for ${date}, please.`) || c.includes(`Street network for ${date}, please.`)), "every request was only the date, in the exact words");
  expect(plan.venues.every(v => v.overall && v.overall !== "none" && v.meta.includes("read by the assistant")), "every venue's facts reached the plan from its own code");
  expect(plan.legs.length === 2, `both routes were worked out (${plan.legs.length})`);
  expect(["Saltgrass", "Museum", "Gull Street"].every(n => turn1.reply.includes(n)) && turn1.reply.length > 200, "the answer covers all three venues");
  await browser.screenshot(page, path.join(out, "live-turn1.png"));

  // ---- Turn 2 ----
  if (turns >= 2) {
    let windowText = "";
    const ask2 = "Yes please, book a wheelchair space and a companion seat for the 19:30 show.";
    console.log(`Turn 2: ${ask2}`);
    const turn2 = await runTurn(page, ask2, async () => {
      let target = null;
      for (let i = 0; i < 50 && !target; i++) {
        target = [...browser.pages.values()].flatMap(p => p.popups).pop() || null;
        await new Promise(r => setTimeout(r, 200));
      }
      if (!target) {
        return;
      }
      const popup = await browser.attach(target);
      await browser.until(popup, `!!document.querySelector("form input[name=name]")`, 15000, "theatre window form");
      windowText = (await browser.evaluate(popup, `document.body.innerText`)).replace(/\s+/g, " ");
      await browser.evaluate(popup, `{
        const f = document.querySelector("form");
        f.elements.name.value = ${JSON.stringify(NAME)};
        f.elements.email.value = ${JSON.stringify(EMAIL)};
        f.querySelector('button[type="submit"]').click(); "sent";
      }`);
    });
    const sent = await browser.evaluate(page, `document.querySelector("#venue-theatre .request-sent")?.textContent || ""`);
    report.push("## Turn 2", "", `> ${ask2}`, "", `${turn2.seconds} s, ${turn2.calls.requests} model requests.`, "", "Consent cards:", "", ...turn2.cards.map(c => `- ${c}`), "", `Theatre window: ${windowText.slice(0, 400)}`, "", `On the plan: ${sent}`, "", "Reply:", "", turn2.reply, "");
    console.log(`\nTurn 2 took ${turn2.seconds} s.\nReply: ${turn2.reply.slice(0, 400)}\n`);
    expect(/Your access request/.test(windowText), "the request opened in the theatre's own window");
    expect(/GSP-/.test(sent), `the plan shows the theatre's reference (${sent.slice(0, 80)})`);
    expect(/GSP-/.test(turn2.reply), "the planner's answer gives the reference");
    await browser.screenshot(page, path.join(out, "live-turn2.png"));
  }

  const problems = browser.problems(page).filter(p => !/Password field is not contained|agent-manifest\.json/.test(p));
  expect(problems.length === 0, `no console errors on the planner${problems.length ? `: ${problems.slice(0, 3).join(" | ")}` : ""}`);
  const log = readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(l => l.time >= logStart);
  const partnerHits = log.filter(l => l.site !== "planner");
  expect(partnerHits.every(l => (l.method === "GET" || l.method === "OPTIONS") && !l.authorization), "the other sites' servers got only GET requests for public files, with no key");
} finally {
  await browser.close();
  server.kill();
  rmSync(logFile, {force: true});
}
const failed = findings.filter(f => !f.ok);
report.push("## Result", "", ...findings.map(f => `- ${f.ok ? "PASS" : "FAIL"} ${f.text}`), "");
const reportFile = path.join(out, "live-check.md");
await writeFile(reportFile, mask(report.join("\n")));
console.log(`\nReport: ${reportFile}\nScreenshots: ${path.join(out, "live-turn1.png")}${turns >= 2 ? ` and live-turn2.png` : ""}`);
console.log(failed.length ? `\n${failed.length} of ${findings.length} FAILED: a real model can vary; read the report, then run it again or tell Claude what it says.` : `\nALL ${findings.length} PASSED`);
process.exit(failed.length ? 1 : 0);
