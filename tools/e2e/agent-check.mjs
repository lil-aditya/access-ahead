// The agent path, end to end in headless Chrome, with a scripted model router.
//
// Turn 1: the visitor tells the planner their needs and their day. The planner's front
// agent records the needs, sets the day, and hands the date to its internal scout agent,
// which asks the three venue networks and the streets service, each after a consent card. Each venue network runs in the visitor's browser on the visitor's (fake) key and
// calls its own bridge; the page fills the plan from the venues' own answers; the planner
// reads the plan state, has the page work out the day's times in code, and answers.
// Turn 2: the visitor asks for a wheelchair space. The scout asks the theatre, whose
// shared write opens in the theatre's own window, where the visitor types their details.
//
// Checks: consent before any contact, what each model saw, that the key reached only the
// router, that venues saw no needs and no key, and that the typed details reached no model.
//
// Stop any other `node tools/serve.mjs` first: this starts its own on the same ports.
//   node tools/e2e/agent-check.mjs [--out <folder>]
import { spawn } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ROOT, loadConfig, option } from "../project.mjs";
import { AccessFacts } from "../../access-kit/access-facts.js";
import { VenueData as TheatreData } from "../../sites/theatre/js/venue-data.js";
import { Browser } from "./browser.mjs";
import { MockRouter } from "./mock-router.mjs";

const KEY = "sk-test-not-a-real-key";
const ROUTER_PORT = 9911;
const NAME = "Ada Testperson";
const EMAIL = "ada.test@example.org";
const config = await loadConfig();
const env = config.environments.local;
const out = option("out", path.join(process.cwd(), "screenshots"));
await mkdir(out, {recursive: true});
const today = AccessFacts.todayIso();
// The next Saturday with a performance: a Saturday can be a holiday the theatre is closed.
let date = AccessFacts.addDays(today, 1);
while (AccessFacts.dayName(date) !== "Sat" || !AccessFacts.sessionsOn(TheatreData.statement(), date).length) {
  date = AccessFacts.addDays(date, 1);
}
const failures = [];
const expect = (ok, text) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${text}`);
  if (!ok) {
    failures.push(text);
  }
};

const router = new MockRouter(KEY, date);
await router.listen(ROUTER_PORT);
const logFile = path.join(os.tmpdir(), `access-ahead-agent-check-${Date.now()}.jsonl`);
const server = spawn(process.execPath, [path.join(ROOT, "tools", "serve.mjs"), "--log", logFile, "--extra-connect", router.origin], {stdio: ["ignore", "pipe", "inherit"]});
await new Promise(resolve => {
  let seen = 0;
  server.stdout.on("data", chunk => {
    seen += (String(chunk).match(/header rules/g) || []).length;
    if (seen >= Object.keys(config.sites).length) {
      resolve();
    }
  });
});
const browser = await Browser.launch(9335);

/**
 * Answer consent cards and partner-window prompts until the turn ends.
 */
async function runTurn(page, message, onWindow) {
  const cards = [];
  await browser.evaluate(page, `{ const i = document.querySelector("#ns-input"); i.value = ${JSON.stringify(message)}; document.querySelector("#ns-send").click(); "sent"; }`);
  const deadline = Date.now() + 90000;
  let started = false;
  while (Date.now() < deadline) {
    const state = JSON.parse(await browser.evaluate(page, `JSON.stringify({
      turn: document.querySelector(".ns-inputbar")?.dataset.turnActive || null,
      consent: document.querySelector(".ns-consent:not(.ns-action-window) .ns-consent-actions")?.closest(".ns-consent").innerText || null,
      prompt: document.querySelector(".ns-action-window .ns-consent-actions")?.closest(".ns-action-window").innerText || null,
    })`));
    if (state.turn === "true") {
      started = true;
    }
    if (state.consent) {
      cards.push({text: state.consent, at: Date.now()});
      await browser.evaluate(page, `{ const b = document.querySelector('.ns-consent:not(.ns-action-window) .ns-consent-actions button[data-d="allow"]'); b?.click(); Boolean(b); }`);
    } else if (state.prompt) {
      // The visitor's click: a user gesture, so the theatre's window may open.
      await browser.gesture(page, `(() => { const b = document.querySelector('.ns-action-window .ns-consent-actions button[data-d="open"]'); b?.click(); return Boolean(b); })()`);
      await onWindow();
    } else if (started && state.turn !== "true") {
      break;
    }
    await new Promise(r => setTimeout(r, 200));
  }
  const reply = await browser.evaluate(page, `[...document.querySelectorAll("#ns-msgs .ns-msg.bot")].map(m => m.innerText).pop() || ""`);
  return {cards, reply};
}

try {
  const page = await browser.open(`${env.planner}/`);
  await browser.until(page, `typeof window.__nsweb === "object" && !!document.querySelector("#ns-apply")`, 20000, "runtime ready");
  await browser.evaluate(page, `{
    for (const [id, value] of [["#ns-key", ${JSON.stringify(KEY)}], ["#ns-router", ${JSON.stringify(`${router.origin}/v1`)}], ["#ns-model", ${JSON.stringify(MockRouter.MODEL)}]]) {
      const input = document.querySelector(id); input.value = value; input.dispatchEvent(new Event("input", {bubbles: true}));
    }
    document.querySelector("#ns-apply").click(); "applied";
  }`);
  await browser.until(page, `window.__nsweb?.engine?.byokKey === ${JSON.stringify(KEY)} && !!document.querySelector("#ns-send")`, 20000, "key applied");
  router.watch(["68 cm", "Powered wheelchair", "powered_wheelchair", "Changing Places toilet (hoist", "Morwenna", NAME, EMAIL]);
  const routerStart = router.records.length;
  const logStart = Date.now();

  // ---- Turn 1 ----
  const turn1 = await runTurn(page, `I use a powered wheelchair, 68 cm wide, and I need an accessible toilet and a Changing Places toilet. Plan ${AccessFacts.dateText(date)}: lunch at Saltgrass at 12:30, the museum at 14:00 and the 19:30 show at Gull Street.`, async () => {});
  console.log(`\nTurn 1 reply: ${turn1.reply.slice(0, 400)}`);
  expect(turn1.cards.length === 4, `four consent cards, one per site (${turn1.cards.length})`);
  const streetsCard = turn1.cards.find(c => c.text.includes("Wrenmouth Streets"));
  expect(streetsCard && streetsCard.text.includes(new URL(env.streets).host) && streetsCard.text.includes(`Street network for ${date}, please.`), "Wrenmouth Streets' card names it, its host and the exact request");
  for (const [name, host] of [["Saltgrass Café", new URL(env.cafe).host], ["Wrenmouth Sea Museum", new URL(env.museum).host], ["Gull Street Playhouse", new URL(env.theatre).host]]) {
    const card = turn1.cards.find(c => c.text.includes(name));
    expect(card && card.text.includes(host) && card.text.includes(`Access facts for ${date}, please.`), `${name}'s card names it, its host and the exact request`);
  }
  const plan = JSON.parse(await browser.evaluate(page, `JSON.stringify([...document.querySelectorAll(".venue-card")].map(c => ({id: c.id, overall: c.dataset.overall, meta: c.querySelector(".facts-meta")?.textContent || "", time: c.querySelector(".time-badge").textContent})))`));
  expect(plan.every(c => c.overall !== "none" && c.meta.includes("read by the assistant")), "every venue's facts reached the plan from its own code");
  expect(plan.map(c => c.time).join(",") === "12:30,14:00,19:30", `the day is in time order (${plan.map(c => `${c.id} ${c.time}`).join(", ")})`);
  const mobility = await browser.evaluate(page, `document.querySelector("#mobility").value + "/" + document.querySelector("#chairWidthCm").value`);
  expect(mobility === "powered_wheelchair/68", "the needs form shows the needs the planner recorded");
  expect(/PLANNER_FINAL: .*Saltgrass Café=.*Wrenmouth Sea Museum=.*Gull Street Playhouse=/.test(turn1.reply) && !turn1.reply.includes("undefined"), "the planner answered from the plan state's verdicts");
  expect(/routes: Saltgrass Café->Wrenmouth Sea Museum=.*; Wrenmouth Sea Museum->Gull Street Playhouse=/.test(turn1.reply), "the plan state carried both routes, worked out on the page");
  const group = JSON.parse(await browser.evaluate(page, `JSON.stringify({people: [...document.querySelectorAll(".person")].map(b => b.firstChild.textContent), summary: document.querySelector("#needs-summary").textContent})`));
  expect(group.people.join(",") === `You,${MockRouter.COMPANION}` && group.summary.includes(MockRouter.COMPANION) && /group: You, Auntie Morwenna/.test(turn1.reply),
    `the planner recorded a companion's needs under their name, and the plan is for the group (${group.people.join(", ")})`);
  expect(/times: Saltgrass Café@12:30, Wrenmouth Sea Museum@14:00, Gull Street Playhouse@19:30/.test(turn1.reply), "website_plan_times worked out the day in the page's code and kept the visitor's times");
  const legsShown = await browser.evaluate(page, `document.querySelectorAll("#route-legs li.leg").length`);
  expect(legsShown === 2 && await browser.evaluate(page, `!!document.querySelector("#route-map svg.access-map")`), "the route panel shows the map and both legs");
  const chats = router.records.slice(routerStart).filter(r => r.path === "/v1/chat/completions" && r.method === "POST");
  expect(chats.filter(r => r.role !== "planner").every(r => !r.watchedSeen.includes("Morwenna")), "the companion's name reached no partner and not the scout");
  const venueChats = chats.filter(r => ["cafe", "museum", "theatre", "streets"].includes(r.role));
  expect(new Set(venueChats.map(r => r.role)).size === 4, "each partner network ran in the browser on the visitor's router");
  expect(venueChats.filter(r => !r.toolResults.length).every(r => r.lastUser === `Access facts for ${date}, please.` || (r.role === "streets" && r.lastUser === `Street network for ${date}, please.`)), "each partner received only the request text");
  expect(venueChats.every(r => r.watchedSeen.length === 0), `no venue model saw the visitor's needs (${venueChats.flatMap(r => r.watchedSeen).join(", ") || "none"})`);
  expect(venueChats.filter(r => r.role !== "streets").every(r => r.tools.includes("website_get_access_facts") && !r.tools.includes("website_get_plan_state")), "venues got their own shared reads and none of the planner's tools");
  expect(venueChats.filter(r => r.role === "streets").every(r => r.tools.includes("website_get_street_network") && !r.tools.includes("website_check_route")), "the streets network got its shared read, and not its page-only route check");
  expect(chats.every(r => r.keyOk && r.origin === env.planner), "every model call came from the planner's page with the visitor's key");
  const front = chats.filter(r => r.role === "planner");
  const scout = chats.filter(r => r.role === "scout");
  expect(front.length > 0 && front.every(r => r.tools.includes("access_ahead_scout") && r.tools.includes("website_update_needs") && r.tools.includes("website_plan_times") && !r.tools.some(t => /saltgrass|museum|playhouse|streets/.test(t))), "the front agent can call its scout and its own page actions, but no other site");
  expect(scout.length > 0 && scout.every(r => ["saltgrass_cafe", "wrenmouth_sea_museum", "gull_street_playhouse", "wrenmouth_streets"].every(t => r.tools.includes(t)) && !r.tools.includes("website_update_needs")), "only the internal scout agent can contact other sites, and it cannot change the visitor's needs");
  expect(scout.every(r => r.watchedSeen.length === 0) && scout.filter(r => !r.toolResults.length).every(r => r.lastUser === `Facts for ${date}.`), `the scout saw only the date, never the visitor's needs (${scout.flatMap(r => r.watchedSeen).join(", ") || "none"})`);

  // ---- Turn 2 ----
  let windowText = "";
  const turn2 = await runTurn(page, "Yes please, book a wheelchair space and a companion seat for the 19:30 show.", async () => {
    const popupTarget = await (async () => {
      for (let i = 0; i < 50; i++) {
        const info = [...browser.pages.values()].flatMap(p => p.popups);
        if (info.length) {
          return info[info.length - 1];
        }
        await new Promise(r => setTimeout(r, 200));
      }
      return null;
    })();
    if (!popupTarget) {
      return;
    }
    const popup = await browser.attach(popupTarget);
    await browser.until(popup, `!!document.querySelector("form input[name=name]")`, 15000, "theatre window form");
    windowText = await browser.evaluate(popup, `document.body.innerText`);
    await browser.evaluate(popup, `{
      const f = document.querySelector("form");
      f.elements.name.value = ${JSON.stringify(NAME)};
      f.elements.email.value = ${JSON.stringify(EMAIL)};
      f.querySelector('button[type="submit"]').click(); "sent";
    }`);
  });
  console.log(`\nTheatre window said: ${windowText.replace(/\s+/g, " ").slice(0, 300)}`);
  console.log(`Turn 2 reply: ${turn2.reply.slice(0, 300)}`);
  expect(/Gull Street Playhouse/.test(windowText) && /Your access request/.test(windowText) && /1 wheelchair space/.test(windowText), "the request opened in the theatre's own window with what will be sent");
  const sent = await browser.until(page, `document.querySelector("#venue-theatre .request-sent")?.textContent || ""`, 10000, "request on the plan");
  expect(/GSP-/.test(sent), `the plan shows the theatre's reference (${sent})`);
  expect(/GSP-/.test(turn2.reply), "the planner's answer carries the reference");
  const stuck = await browser.evaluate(page, `[...document.querySelectorAll(".status-asking")].map(s => s.textContent).join(" | ")`);
  const sentLog = JSON.parse(await browser.evaluate(page, `JSON.stringify({summary: document.querySelector("#outbox-summary").textContent, items: [...document.querySelectorAll("#outbox-list li")].map(li => li.textContent)})`));
  expect(sentLog.items.filter(t => /(get_access_facts|get_street_network), sent \{"date":"[0-9-]+"\}\. The assistant asked, after you agreed on its card\./.test(t)).length === 4
    && /All but 1 carried a date or dates and nothing else.*request access seats to Gull Street Playhouse, with performance id, wheelchair spaces, companion seats\./.test(sentLog.summary),
    `the page's record of what left the device shows the four date-only reads and the one seat request (${sentLog.summary})`);
  expect(!stuck, `no venue card is left "asking" after the turns${stuck ? `: ${stuck}` : ""}`);
  const allChats = router.records.slice(routerStart).filter(r => r.method === "POST");
  expect(allChats.every(r => !r.watchedSeen.includes(NAME) && !r.watchedSeen.includes(EMAIL)), "the name and email typed in the theatre's window reached no model");
  await browser.screenshot(page, path.join(out, "planner-agent.png"));
  console.log(`screenshot: ${path.join(out, "planner-agent.png")}`);
  const problems = browser.problems(page).filter(p => !/Password field is not contained|agent-manifest\.json/.test(p));
  expect(problems.length === 0, `no console errors on the planner${problems.length ? `: ${problems.join(" | ")}` : ""}`);

  // ---- What reached each server ----
  const log = readFileSync(logFile, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(l => l.time >= logStart);
  const venueHits = log.filter(l => l.site !== "planner");
  expect(venueHits.every(l => !l.authorization), "no venue request carried an Authorization header");
  expect(venueHits.every(l => l.method === "GET" || l.method === "OPTIONS"), "venues received only GET requests for public files");
  const firstCard = Math.min(...turn1.cards.map(c => c.at));
  const firstVenueHit = Math.min(...venueHits.map(l => l.time));
  expect(firstVenueHit >= firstCard, "no venue was contacted before the first consent card was answered");
} finally {
  await browser.close();
  server.kill();
  router.close();
  rmSync(logFile, {force: true});
}
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
