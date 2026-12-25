// The no-key path, in headless Chrome: fill in needs on Access Ahead, press "Ask all three
// venues", and check that each venue's own bridge answered with facts, that the page's code
// gave verdicts, and that the venues received nothing but their own public files.
//
//   node tools/serve.mjs --log <log> &
//   node tools/e2e/manual-check.mjs --log <same log> [--out <folder>]
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { loadConfig, option } from "../project.mjs";
import { Browser } from "./browser.mjs";

const config = await loadConfig();
const out = option("out", path.join(process.cwd(), "screenshots"));
const logFile = option("log");
await mkdir(out, {recursive: true});
const planner = `${config.environments.local.planner}/`;
const startedAt = Date.now();
const browser = await Browser.launch(9334);
const failures = [];
const expect = (ok, text) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${text}`);
  if (!ok) {
    failures.push(text);
  }
};
try {
  // Show me an example day: one press, no key, on a page with no needs yet.
  const example = await browser.open(planner);
  await browser.until(example, `document.querySelectorAll(".venue-card").length === 3`, 15000, "the example page");
  await browser.evaluate(example, `localStorage.clear(), true`);
  await browser.goto(example, planner);
  await browser.until(example, `document.querySelectorAll(".venue-card").length === 3`, 15000, "the example page, fresh");
  await browser.evaluate(example, `document.querySelector("#try-example").click(), true`);
  await browser.until(example, `document.querySelector("#try-example-note").textContent.startsWith("The example is filled in")`, 30000, "the example filled in");
  const shown = JSON.parse(await browser.evaluate(example, `JSON.stringify({
    mobility: document.querySelector("#mobility").value,
    checked: [...document.querySelectorAll(".venue-card")].every(c => c.dataset.overall && c.dataset.overall !== "none"),
    legs: document.querySelectorAll("#route-legs li.leg").length,
    times: [...document.querySelectorAll(".venue-card .time-badge")].filter(b => /[0-9][0-9]:[0-9][0-9]/.test(b.textContent)).length,
    days: document.querySelectorAll("#days-result tbody tr").length,
  })`));
  expect(shown.mobility === "powered_wheelchair" && shown.checked && shown.legs === 2 && shown.times === 3 && shown.days === 28,
    `Show me an example day fills in needs, the best day's verdicts, routes and planned times in one press (${JSON.stringify(shown)})`);
  // Step-by-step directions under each journey, and the day in plain words, read aloud only
  // with a voice on this device.
  const steps = JSON.parse(await browser.evaluate(example, `JSON.stringify([...document.querySelectorAll("#route-legs .leg-steps li")].map(li => li.textContent))`));
  expect(steps.length >= 2 && /^Go [a-z-]+ (along|across) /.test(steps[0]) && steps.some(t => /^Then (turn|bear|carry)/.test(t)) && steps.some(t => /where you arrive/.test(t)), `each journey has step-by-step directions, with which way to set off and turn (${steps[0]})`);
  await browser.evaluate(example, `document.querySelector("#read-day").click(), true`);
  const spoken = await browser.until(example, `(() => { const n = document.querySelector("#export-note").textContent; return /no voice of its own|Reading your day aloud/.test(n) ? n : ""; })()`, 5000, "the read-aloud answer");
  const plain = JSON.parse(await browser.evaluate(example, `JSON.stringify({open: document.querySelector("#plain-words").open, words: [...document.querySelectorAll("#plain-words-list li")].map(li => li.textContent)})`));
  expect(plain.open && /^Your day out on /.test(plain.words[0]) && plain.words.some(w => /^At [0-9][0-9]:[0-9][0-9], /.test(w)) && plain.words.some(w => /^Getting to /.test(w)),
    `Read my day aloud shows the day in plain words and reads it only with a voice on this device (${spoken.slice(0, 60)}…)`);
  await browser.evaluate(example, `window.speechSynthesis?.cancel(), true`);
  // A companion changes the needs: the planned times say they need planning again.
  await browser.evaluate(example, `{ document.querySelector("#person-label").value = "Sam"; document.querySelector("#add-person-form").requestSubmit(); true; }`);
  const stale = await browser.evaluate(example, `document.querySelector("#schedule-status").textContent + "|" + document.querySelectorAll("#schedule-result .tl-stop").length`);
  expect(/needs changed/.test(stale) && stale.endsWith("|0"), `times planned for other needs are dropped, with the reason (${stale})`);
  await browser.evaluate(example, `document.querySelector("#forget").click(), true`);
  const page = await browser.open(planner);
  await browser.until(page, `document.querySelectorAll(".venue-card").length === 3`, 15000, "three venue cards");
  // Needs, set through the page's own form as a visitor would.
  await browser.evaluate(page, `(() => {
    const f = document.querySelector("#needs-form");
    f.elements.mobility.value = "powered_wheelchair";
    f.elements.mobility.dispatchEvent(new Event("change", {bubbles: true}));
    f.elements.chairWidthCm.value = "68";
    f.elements.chairWidthCm.dispatchEvent(new Event("input", {bubbles: true}));
    for (const name of ["changingPlaces", "accessibleToilet", "quiet", "companion"]) {
      f.elements[name].checked = true;
      f.elements[name].dispatchEvent(new Event("change", {bubbles: true}));
    }
    return true;
  })()`);
  const chips = await browser.evaluate(page, `[...document.querySelectorAll("#needs-summary li")].map(li => li.textContent)`);
  expect(chips.includes("Powered wheelchair, 68 cm wide") && chips.length === 6, `needs summary shows the needs (${chips.join(" | ")})`);
  await browser.evaluate(page, `document.querySelector("#ask-all").click(), true`);
  await browser.until(page, `[...document.querySelectorAll(".venue-card")].every(c => c.dataset.overall && c.dataset.overall !== "none") || [...document.querySelectorAll(".status-error")].length > 0`, 40000, "all three venues answered");
  const cards = await browser.evaluate(page, `[...document.querySelectorAll(".venue-card")].map(c => ({
    id: c.id, overall: c.dataset.overall, badge: c.querySelector(".overall").textContent,
    status: c.querySelector(".venue-status").textContent,
    meta: c.querySelector(".facts-meta")?.textContent || "",
    checks: [...c.querySelectorAll(".verdict-item")].map(li => li.className.replace("verdict-item ", "") + " " + li.querySelector(".check-label").textContent + ": " + li.querySelector(".check-detail").textContent),
    questions: [...c.querySelectorAll(".questions li")].map(li => li.textContent),
  }))`);
  for (const card of cards) {
    console.log(`\n${card.id}: ${card.badge} ${card.status}\n  ${card.meta}`);
    for (const check of card.checks) {
      console.log(`  - ${check}`);
    }
    for (const q of card.questions) {
      console.log(`  ? ${q}`);
    }
  }
  expect(cards.every(c => c.overall !== "none" && c.meta.includes("asked by you")), "every venue answered through its own bridge");
  await browser.until(page, `document.querySelectorAll("#route-legs li.leg").length === 2`, 20000, "two route legs");
  const route = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    meta: document.querySelector("#route-meta").textContent,
    map: !!document.querySelector("#route-map svg.access-map"),
    routeLines: document.querySelectorAll("#route-map svg line[stroke='#2b3a8f']").length,
    legs: [...document.querySelectorAll("#route-legs li.leg")].map(li => li.className + " " + li.innerText.replace(/\s+/g, " ")),
  })`));
  console.log(`\nroute: ${route.meta}`);
  for (const leg of route.legs) {
    console.log(`  - ${leg}`);
  }
  expect(route.meta.includes("asked by you") && route.map && route.routeLines > 0, "the streets service answered and the map shows the route");
  expect(route.legs.every(l => /leg v-(fits|partial|no|unknown)/.test(l) && /→/.test(l)), "each leg between stops has a verdict from the street network");
  const museum = cards.find(c => c.id === "venue-museum");
  expect(museum.checks.some(c => /^v-(partial|fits) Getting around inside/.test(c)), "the museum's floors were checked");
  const cafe = cards.find(c => c.id === "venue-cafe");
  expect(cafe.checks.some(c => /^v-no Changing Places/.test(c) && /Sea Museum/.test(c)), "the café has no Changing Places and names the nearest");
  // The side of the toilet: the café has room on its left only.
  await browser.evaluate(page, `{ const f = document.querySelector("#needs-form"); f.elements.transferSide.value = "right"; f.elements.transferSide.dispatchEvent(new Event("change", {bubbles: true})); true; }`);
  const transfer = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    visible: !document.querySelector("#transfer-field").hidden,
    cafe: [...document.querySelectorAll("#venue-cafe .verdict-item")].map(li => li.className + " " + li.textContent).find(t => t.includes("Room to transfer")) || "",
    museum: [...document.querySelectorAll("#venue-museum .verdict-item")].map(li => li.className).find((c, i, all) => document.querySelectorAll("#venue-museum .verdict-item")[i].textContent.includes("Room to transfer")) || "",
  })`));
  expect(transfer.visible && /v-no/.test(transfer.cafe) && /only on the toilet's left side; you need its right side/.test(transfer.cafe) && /v-fits/.test(transfer.museum),
    `the side of the toilet a visitor transfers from is checked: the café has room on its left only (${transfer.cafe.slice(0, 80)}…)`);
  await browser.evaluate(page, `{ const f = document.querySelector("#needs-form"); f.elements.transferSide.value = "either"; f.elements.transferSide.dispatchEvent(new Event("change", {bubbles: true})); true; }`);
  const state = JSON.parse(await browser.evaluate(page, `const m = await import("./js/planner-page.js"); JSON.stringify(m.App.page.getState())`));
  expect(state.venues.every(v => v.overall), "get_plan_state carries a verdict for every venue");
  // A time set by hand on a card: the visitor's own input, as a person types it.
  await browser.evaluate(page, `{ const i = document.querySelector("#time-cafe"); i.focus(); i.value = "12:30"; i.dispatchEvent(new Event("change", {bubbles: true})); i.blur(); true; }`);
  const timed = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    badge: document.querySelector("#venue-cafe .time-badge").textContent,
    check: [...document.querySelectorAll("#venue-cafe .verdict-item .check-label")].map(l => l.textContent).find(t => t.startsWith("At ")) || "",
    state: (await import("./js/planner-page.js")).App.page.getState().venues.find(v => v.id === "cafe")?.time || null,
  })`));
  expect(timed.badge === "12:30" && timed.check.startsWith("At 12:30") && timed.state === "12:30", `a time typed on the café's card is on the plan and checked against its hours (${JSON.stringify(timed)})`);
  // Find days that work: every site's whole published data once, then four weeks here.
  await browser.evaluate(page, `document.querySelector("#find-days").click(), true`);
  await browser.until(page, `document.querySelectorAll("#days-result tbody tr").length === 28`, 30000, "28 days worked out");
  const days = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    tally: document.querySelector("#days-result .tally")?.textContent || "",
    best: [...document.querySelectorAll(".best-day")].map(li => li.querySelector(".best-head").innerText.replace(/\s+/g, " ")),
    mondays: [...document.querySelectorAll("#days-result tbody tr")].filter(tr => tr.querySelector("th").textContent.startsWith("Mon")).map(tr => tr.lastElementChild.textContent),
  })`));
  console.log(`
Find days: ${days.tally}
  best: ${days.best.join(" | ")}`);
  expect(days.best.length > 0, "find days lists the best days");
  expect(days.mondays.length >= 4 && days.mondays.every(t => t.includes("Doesn't work")), "Mondays never work: the theatre is dark");
  const chosen = await browser.evaluate(page, `{ const b = document.querySelector(".best-day button"); const t = b.textContent; b.click(); t; }`);
  await browser.until(page, `[...document.querySelectorAll(".venue-card .facts-meta")].every(m => m.textContent.includes("published statement")) && document.querySelector("#route-meta").textContent.includes("published survey")`, 10000, "plan filled from the published data");
  const planned = await browser.evaluate(page, `document.querySelector("#plan-date-text").textContent`);
  expect(chosen.endsWith(planned), `planning a found day fills every card and the route for it (${planned})`);
  // What left this device: four asks with a date each, then four whole statements with nothing.
  const outbox = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    count: document.querySelector("#outbox-count").textContent,
    summary: document.querySelector("#outbox-summary").textContent,
    items: [...document.querySelectorAll("#outbox-list li")].map(li => li.textContent),
  })`));
  expect(outbox.count === "8" && outbox.summary === "8 requests to 4 sites. Each carried a date or dates and nothing else, or nothing at all."
    && outbox.items.filter(t => /get_access_facts, sent \{"date":"\d{4}-\d{2}-\d{2}"\}\. You pressed Ask all sites\./.test(t)).length === 3
    && outbox.items.filter(t => /get_access_statement, sent \{\}\. Find days that work\./.test(t)).length === 3,
    `the page lists what left the device, and its own check says each request carried a date or nothing (${outbox.summary})`);

  // Take the day away: the calendar file and the printout.
  const ics = await browser.evaluate(page, `const p = await import("./js/planner-page.js"); const e = await import("./js/day-export.js");
    e.DayExport.ics(p.App.page.getState())`);
  const lines = ics.split("\r\n");
  expect((ics.match(/BEGIN:VEVENT/g) || []).length === 3 && lines.every(l => new TextEncoder().encode(l).length <= 75), "the calendar has one event per stop, folded to 75 octets");
  expect(/SUMMARY:Saltgrass Caf/.test(ics) && /Getting here from/.test(ics.replace(/\r\n /g, "")), "each event carries its verdict and the route in");
  await browser.client.send("Emulation.setEmulatedMedia", {media: "print"}, page);
  const printView = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    needs: getComputedStyle(document.querySelector("#needs")).display,
    chat: getComputedStyle(document.querySelector("#assistant")).display,
    cards: [...document.querySelectorAll(".venue-card")].filter(c => getComputedStyle(c).display !== "none").length,
  })`));
  await browser.screenshot(page, path.join(out, "planner-print.png"));
  await browser.client.send("Emulation.setEmulatedMedia", {media: ""}, page);
  expect(printView.needs === "none" && printView.chat === "none" && printView.cards === 3, "the printout shows the plan and hides the form and the chat");
  await browser.screenshot(page, path.join(out, "planner-checked.png"));

  // A link to the day: the date and the times, never the needs.
  await browser.evaluate(page, `document.querySelector("#share-day").click(), true`);
  const shared = JSON.parse(await browser.until(page, `(() => { const u = document.querySelector("#export-note .share-url")?.textContent; return u ? JSON.stringify({url: u, hash: location.hash, date: document.querySelector("#plan-date").value}) : ""; })()`, 5000, "the link to the day"));
  expect(shared.url.endsWith(shared.hash) && shared.hash === `#day=${shared.date}&cafe=12:30` && !/wheelchair|68|toilet|quiet/i.test(shared.url), `the link holds the date and the café's time only (${shared.hash})`);
  const opened = await browser.open(`${planner}#day=${shared.date}&museum=14:00&theatre=19:30&mobility=none&chairWidthCm=99`);
  await browser.until(opened, `document.querySelector("#export-note").textContent.startsWith("Opened a shared day")`, 10000, "the shared day opened");
  const openedDay = JSON.parse(await browser.evaluate(opened, `JSON.stringify({
    date: document.querySelector("#plan-date").value,
    times: ["cafe", "museum", "theatre"].map(id => document.querySelector("#venue-" + id + " .time-badge").textContent).join(","),
    asked: [...document.querySelectorAll(".venue-card")].some(c => c.dataset.overall && c.dataset.overall !== "none"),
    needs: document.querySelector("#mobility").value + "/" + document.querySelector("#chairWidthCm").value,
  })`));
  expect(openedDay.date === shared.date && openedDay.times === ",14:00,19:30" && !openedDay.asked && openedDay.needs === "powered_wheelchair/68", `opening a link sets its date and times, keeps this device's needs, ignores needs put in the link, and asks no site (${JSON.stringify(openedDay)})`);

  // Plan the times for me: worked out on the page from the facts and streets already in.
  await browser.evaluate(page, `document.querySelector("#plan-times").click(), true`);
  await browser.until(page, `document.querySelectorAll("#schedule-result .tl-stop").length > 0 || document.querySelector("#schedule-status").textContent !== "" && !document.querySelector("#plan-times").disabled`, 15000, "a worked-out day");
  const sched = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    head: document.querySelector("#schedule-result .schedule-head")?.textContent || "",
    stops: [...document.querySelectorAll("#schedule-result .tl-stop")].map(li => ({time: li.querySelector(".tl-time").textContent, name: li.querySelector(".tl-name").textContent, why: [...li.querySelectorAll(".tl-why li")].map(x => x.textContent)})),
    legs: [...document.querySelectorAll("#schedule-result .tl-leg")].map(li => li.textContent),
    status: document.querySelector("#schedule-status").textContent,
    toilets: document.querySelector("#schedule-result .tl-toilets")?.textContent || "",
    sources: [...document.querySelectorAll(".venue-card .facts-meta")].map(m => m.textContent.includes("published statement")),
    sessions: (await import("./js/planner-page.js")).App.page.getState().venues.find(v => v.id === "theatre").sessions?.map(x => x.time) || [],
  })`));
  console.log(`\nPlan the times: ${sched.head} ${sched.status}`);
  for (const stop of sched.stops) {
    console.log(`  ${stop.time} ${stop.name}: ${stop.why.join(" ")}`);
  }
  for (const leg of sched.legs) {
    console.log(`  - ${leg}`);
  }
  const cafeStop = sched.stops.find(x => x.name === "Saltgrass Café");
  const theatreStop = sched.stops.find(x => x.name === "Gull Street Playhouse");
  expect(sched.stops.length === 3 && cafeStop?.time.startsWith("12:30") && cafeStop.why.includes("The time you set."), "the scheduler plans all three stops and keeps the time the visitor set");
  expect(!theatreStop || sched.sessions.some(t => theatreStop.time.includes(`· ${t}`)), `the theatre's time is one of its performances (${theatreStop?.time} of ${sched.sessions.join(", ")})`);
  expect(sched.legs.length === sched.stops.length - 1 && sched.legs.every(l => / min /.test(l) && !l.includes("not checked yet")), "each journey in the plan has its minutes from the street network");
  expect(sched.sources.every(Boolean), "the scheduler used the facts already on the page and asked no site");
  expect(/^Changing Places toilet on your day: Wrenmouth Sea Museum/.test(sched.toilets) && /Longest time without one: \d\d:\d\d–\d\d:\d\d/.test(sched.toilets),
    `the plan says where the Changing Places toilet is and the longest time without one (${sched.toilets.slice(0, 120)}…)`);
  await browser.evaluate(page, `document.querySelector("#use-times").click(), true`);
  const used = JSON.parse(await browser.evaluate(page, `JSON.stringify({
    badges: Object.fromEntries(["cafe", "museum", "theatre"].map(id => [id, document.querySelector("#venue-" + id + " .time-badge").textContent])),
    timeChecks: [...document.querySelectorAll(".venue-card .verdict-item")].filter(li => li.querySelector(".check-label").textContent.startsWith("At ")).map(li => li.className),
    note: document.querySelector("#schedule-result .schedule-actions")?.textContent || "",
    state: (await import("./js/planner-page.js")).App.page.getState().plannedTimes,
    focus: document.activeElement?.className || document.activeElement?.tagName,
  })`));
  expect(used.focus === "schedule-head", `keyboard focus stays on the planned day when its button goes (${used.focus})`);
  expect(used.timeChecks.length === 3 && used.timeChecks.every(c => !c.includes("v-no")) && used.state.timesOnCards === true && used.note.includes("on your cards"),
    `using the times puts them on the cards, and no card's time check fails (${JSON.stringify(used.badges)})`);
  // The assistant's action: every time planned afresh, from an earlier start.
  const fresh = JSON.parse(await browser.evaluate(page, `JSON.stringify((await import("./js/planner-page.js")).App.page.planTimes({keepTimes: false, startAfter: "09:00", restMinutes: 30}))`));
  expect(fresh.ok === true && fresh.stops.length === 3 && fresh.stops.every(x => x.why.length) && fresh.timesOnCards === true, `plan_times sets the times and gives a reason for each (${fresh.outFor})`);
  await browser.screenshot(page, path.join(out, "planner-schedule.png"));

  // A venue the planner does not list joins by its address: Wrenmouth Library's own link
  // fills in the address, and nothing is contacted until the visitor presses Add.
  const libraryOrigin = config.environments.local.library;
  const libraryPage = await browser.open(`${libraryOrigin}/`);
  await browser.until(libraryPage, `document.querySelector("#planner-add-link")?.href.includes("#add=")`, 10000, "the library's link to Access Ahead");
  const addLink = await browser.evaluate(libraryPage, `document.querySelector("#planner-add-link").href`);
  expect(addLink === `${planner}#add=${encodeURIComponent(libraryOrigin)}`, `the library links to Access Ahead with its address (${addLink})`);
  const adder = await browser.open(addLink);
  await browser.until(adder, `document.querySelector("#venue-address").value !== ""`, 10000, "the address filled in");
  const filled = JSON.parse(await browser.evaluate(adder, `JSON.stringify({
    value: document.querySelector("#venue-address").value,
    focused: document.activeElement?.id,
    cards: document.querySelectorAll(".venue-card").length,
    status: document.querySelector("#add-venue-status").textContent,
  })`));
  expect(filled.value === libraryOrigin && filled.focused === "venue-address" && filled.cards === 3 && /nothing has been contacted/.test(filled.status), "the link only fills in the address: no card, no contact");
  // The same open day as above: next Saturday can be a holiday, when everything is closed.
  await browser.evaluate(adder, `{ const d = document.querySelector("#plan-date"); d.value = ${JSON.stringify(shared.date)}; d.dispatchEvent(new Event("change", {bubbles: true})); true; }`);
  await browser.evaluate(adder, `document.querySelector("#add-venue-button").click(), true`);
  const libraryCard = "#venue-site-localhost-8096";
  await browser.until(adder, `document.querySelector("${libraryCard}")?.dataset.overall && document.querySelector("${libraryCard}").dataset.overall !== "none"`, 20000, "the library's card with its verdict");
  const added = JSON.parse(await browser.evaluate(adder, `JSON.stringify({
    name: document.querySelector("${libraryCard} h3").textContent,
    tag: document.querySelector("${libraryCard} .added-tag")?.textContent || "",
    meta: document.querySelector("${libraryCard} .facts-meta")?.textContent || "",
    checks: document.querySelectorAll("${libraryCard} .verdict-item").length,
    askAll: document.querySelector("#ask-all").textContent,
    status: document.querySelector("#add-venue-status").textContent,
  })`));
  expect(added.name === "Wrenmouth Library" && added.tag === "Added by you" && added.meta.includes("asked by you") && added.checks > 0, `pressing Add reads the library's own facts and checks them like any venue's (${added.status})`);
  expect(added.askAll === "Ask all five sites", `the library is asked with the others from now on (${added.askAll})`);
  await browser.evaluate(adder, `{ const i = document.querySelector("#time-site-localhost-8096"); i.focus(); i.value = "10:30"; i.dispatchEvent(new Event("change", {bubbles: true})); i.blur(); true; }`);
  await browser.evaluate(adder, `document.querySelector("#ask-all").click(), true`);
  await browser.until(adder, `[...document.querySelectorAll(".venue-card")].every(c => c.dataset.overall && c.dataset.overall !== "none") && document.querySelectorAll("#route-legs li.leg").length === 3`, 40000, "five sites answered, three legs");
  const libraryLegs = await browser.evaluate(adder, `[...document.querySelectorAll("#route-legs li.leg")].map(li => li.className + " " + li.querySelector(".check-label").textContent).filter(t => t.includes("Wrenmouth Library"))`);
  expect(libraryLegs.length === 1 && !libraryLegs[0].includes("v-unknown"), `the journey from the library is worked out from the town's streets (${libraryLegs.join(" | ")})`);
  await browser.evaluate(adder, `document.querySelector("#plan-times").click(), true`);
  await browser.until(adder, `document.querySelectorAll("#schedule-result .tl-stop, #schedule-result .tl-left li").length > 0`, 15000, "a day with the library");
  const withLibrary = await browser.evaluate(adder, `[...document.querySelectorAll("#schedule-result .tl-stop")].map(x => x.querySelector(".tl-time").textContent + " " + x.querySelector(".tl-name").textContent).join(" | ")`);
  expect(withLibrary.includes("Wrenmouth Library") && withLibrary.split(" | ").length === 4, `the scheduler plans the added venue too (${withLibrary})`);
  await browser.screenshot(adder, path.join(out, "planner-added-venue.png"));
  // Kept on this device while Remember is on, and gone when removed.
  await browser.goto(adder, planner);
  await browser.until(adder, `document.querySelectorAll(".venue-card").length === 4`, 10000, "the added venue after a reload");
  await browser.evaluate(adder, `document.querySelector("${libraryCard} .remove-venue").click(), true`);
  const removed = JSON.parse(await browser.evaluate(adder, `JSON.stringify({cards: document.querySelectorAll(".venue-card").length, askAll: document.querySelector("#ask-all").textContent, kept: localStorage.getItem("access-ahead-venues")})`));
  expect(removed.cards === 3 && removed.askAll === "Ask all four sites" && removed.kept === null, "an added venue stays after a reload, and Remove takes it off the plan and the device");
  const refusals = [];
  for (const address of [new URL(config.environments.local.streets).host, "http://example.org", "localhost:8099"]) {
    await browser.evaluate(adder, `{ const i = document.querySelector("#venue-address"); i.value = ${JSON.stringify(address)}; document.querySelector("#add-venue-button").click(); true; }`);
    refusals.push(await browser.until(adder, `(() => { const s = document.querySelector("#add-venue-status"); return s.classList.contains("status-error") ? s.textContent : ""; })()`, 15000, "a refusal"));
  }
  expect(/not a venue/.test(refusals[0]) && /Only https/.test(refusals[1]) && /could not be reached\. Check the address/.test(refusals[2]) && await browser.evaluate(adder, `document.querySelectorAll(".venue-card").length`) === 3, `a site that is not a venue, a plain http address and one that does not answer are refused, each with a plain reason (${refusals.join(" | ")})`);

  // Who's coming: a companion with their own needs, and the day checked for both.
  await browser.evaluate(adder, `{ const d = document.querySelector("#plan-date"); d.value = ${JSON.stringify(shared.date)}; d.dispatchEvent(new Event("change", {bubbles: true})); document.querySelector("#ask-all").click(); true; }`);
  await browser.until(adder, `[...document.querySelectorAll(".venue-card")].every(c => c.dataset.overall && c.dataset.overall !== "none")`, 30000, "the venues asked again");
  await browser.evaluate(adder, `{ document.querySelector("#person-label").value = "Sam"; document.querySelector("#add-person-form").requestSubmit(); true; }`);
  await browser.until(adder, `document.querySelector("#needs-heading").textContent === "Sam's access needs"`, 5000, "Sam's needs on the form");
  await browser.evaluate(adder, `{ const f = document.querySelector("#needs-form"); f.elements.quiet.checked = false; f.elements.quiet.dispatchEvent(new Event("change", {bubbles: true})); f.elements.captions.checked = true; f.elements.captions.dispatchEvent(new Event("change", {bubbles: true})); true; }`);
  const group = JSON.parse(await browser.evaluate(adder, `JSON.stringify({
    people: [...document.querySelectorAll(".person")].map(b => b.textContent),
    perPerson: [...document.querySelectorAll(".venue-card .per-person")].map(p => p.textContent),
    forSam: [...document.querySelectorAll(".venue-card .check-for")].filter(t => t.textContent.includes("for Sam")).map(t => t.closest(".check-label").textContent),
    forYou: [...document.querySelectorAll(".venue-card .check-for")].filter(t => t.textContent.includes("for you")).length,
    summary: [...document.querySelectorAll("#needs-summary .person-needs")].map(p => p.textContent),
    kept: JSON.parse(localStorage.getItem("access-ahead-needs") || "{}").people?.map(p => p.label) || [],
  })`));
  expect(group.people.length === 2 && group.summary.join(",") === "You,Sam" && group.perPerson.length === 3 && group.perPerson.every(p => p.startsWith("For each of you: You:") && p.includes("Sam:")),
    `a companion added on the form gets their own needs, and every card gives each person's result (${group.perPerson[0]})`);
  expect(group.forSam.some(t => /^Captions/.test(t)) && group.forYou > 0 && group.kept.join(",") === "You,Sam",
    `each check says who it is for, and the group is kept on this device (${group.forSam.join(" | ")})`);
  await browser.evaluate(adder, `document.querySelector(".remove-person").click(), true`);
  const alone = await browser.evaluate(adder, `document.querySelectorAll(".person").length + "/" + document.querySelectorAll(".venue-card .per-person").length + "/" + document.querySelector("#needs-heading").textContent`);
  expect(alone === "1/0/Your access needs", `removing the companion plans for the visitor alone again (${alone})`);

  // A venue's own access guide says who it works for that day, from the same kit.
  const museumPage = await browser.open(`${config.environments.local.museum}/`);
  await browser.until(museumPage, `!!document.querySelector(".ag-datebar input")`, 10000, "the museum's guide");
  await browser.evaluate(museumPage, `{ const i = document.querySelector(".ag-datebar input"); i.value = ${JSON.stringify(shared.date)}; i.dispatchEvent(new Event("change")); true; }`);
  await browser.until(museumPage, `document.querySelectorAll(".ag-who li").length === 8`, 10000, "who it works for");
  const who = await browser.evaluate(museumPage, `[...document.querySelectorAll(".ag-who li")].map(li => li.textContent).join(" | ")`);
  expect(/Uses a powered wheelchair: /.test(who) && /Hard of hearing: works/.test(who), `a venue's own guide says who it works for that day (${who.slice(0, 90)}…)`);

  // With the keyboard: a busy button keeps focus, and a rebuilt one hands it to the day.
  const keys = await browser.open(planner);
  await browser.until(keys, `document.querySelectorAll(".venue-card").length === 3`, 15000, "a fresh planner");
  const pressEnter = async (selector, until) => {
    await browser.evaluate(keys, `document.querySelector(${JSON.stringify(selector)}).focus(), true`);
    await browser.client.send("Input.dispatchKeyEvent", {type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r"}, keys);
    await browser.client.send("Input.dispatchKeyEvent", {type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13}, keys);
    await browser.until(keys, until, 30000, selector);
    return browser.evaluate(keys, `document.activeElement?.id || document.activeElement?.tagName`);
  };
  const afterFind = await pressEnter("#find-days", `document.querySelectorAll("#days-result tbody tr").length > 0`);
  const afterPlan = await pressEnter(".best-day button", `document.querySelector("#route-meta").textContent.includes("published survey")`);
  expect(afterFind === "find-days" && afterPlan === "day-heading", `keyboard focus stays on Find days that work while it works, then moves to the day planned (${afterFind}, ${afterPlan})`);

  // The streets service's own route checker, on a date in the resurfacing works.
  const streetsPage = await browser.open(`${config.environments.local.streets}/`);
  await browser.until(streetsPage, `!!document.querySelector("#streets-map svg.access-map")`, 15000, "streets map");
  const streetsRoute = JSON.parse(await browser.evaluate(streetsPage, `{
    const m = await import("./js/streets-page.js");
    const { AccessFacts } = await import("./kit/access-facts.js");
    m.App.page.setDate(AccessFacts.addDays(AccessFacts.todayIso(), 15));
    const f = document.querySelector("#route-form").elements;
    f.from.value = "museum"; f.to.value = "theatre"; f.mobility.value = "manual_wheelchair"; f.chairWidthCm.value = "64"; f.stairs.value = "no";
    document.querySelector("#route-form button[type=submit]").click();
    JSON.stringify({text: document.querySelector("#route-result").innerText, routeLines: document.querySelectorAll("#streets-map line[stroke='#2b3a8f']").length, works: document.querySelector("#works-list").innerText});
  }`));
  console.log(`
Streets route check: ${streetsRoute.text.replace(/\s+/g, " ").slice(0, 300)}`);
  expect(/Doesn't work/.test(streetsRoute.text) && /Closed to pedestrians/.test(streetsRoute.text) && /Take the bus/.test(streetsRoute.text), "the streets page's own checker finds the closure and suggests the bus");
  expect(/Gull Street \(upper\): Closed to pedestrians/.test(streetsRoute.works), "the streets page lists that day's works");
  // Publishing another town from OpenStreetMap: the kit's sample export, read on the page.
  await browser.evaluate(streetsPage, `document.querySelector("#osm-sample").click(), true`);
  await browser.until(streetsPage, `/Harbour sample/.test(document.querySelector("#osm-result").textContent)`, 15000, "the sample export read");
  const importFocus = await browser.evaluate(streetsPage, `document.activeElement?.id || ""`);
  const imported = JSON.parse(await browser.evaluate(streetsPage, `{
    const report = document.querySelector("#osm-result").innerText;
    const from = document.querySelector("#osm-from").selectedOptions[0]?.textContent;
    const to = document.querySelector("#osm-to").selectedOptions[0]?.textContent;
    document.querySelector("#osm-route-form button[type=submit]").click();
    document.querySelector("#osm-download").click();
    JSON.stringify({
      report, from, to,
      shown: !document.querySelector("#osm-network").hidden,
      drawn: document.querySelectorAll("#osm-map svg.access-map line, #osm-map svg.access-map polyline").length,
      route: document.querySelector("#osm-route-result").innerText,
      focus: document.activeElement?.id || "",
      note: document.querySelector("#osm-download-note").textContent,
    });
  }`));
  console.log(`\nImported sample: ${imported.report.replace(/\s+/g, " ").slice(0, 240)}\nRoute on it: ${imported.route.replace(/\s+/g, " ").slice(0, 240)}`);
  expect(/9 places and 10 paths/.test(imported.report) && /To survey next/.test(imported.report) && /Measure the slope of 2 paths/.test(imported.report) && /© OpenStreetMap contributors/.test(imported.report) && importFocus === "osm-result",
    `the streets page reads the sample OpenStreetMap export on the device, says what to survey next, and moves focus to the result (${importFocus})`);
  expect(imported.shown && imported.drawn >= 10 && imported.from === "Saltwater Café (venue)" && imported.to === "Tidepool Gallery (venue)",
    `the imported network is drawn, with its venues offered for a route (${imported.drawn} paths drawn)`);
  expect(/With care/.test(imported.route) && /Then turn left along Crossing of Harbour Street/.test(imported.route) && /Chapel Lane/.test(imported.route) && imported.focus === "osm-route-result",
    "a route on the imported town keeps a manual wheelchair off its steps and its raised kerb, turn by turn");
  expect(/harbour-sample-fictional-street-network\.json is downloaded/.test(imported.note), `the imported network can be downloaded (${imported.note})`);
  const refused = await browser.evaluate(streetsPage, `{
    const input = document.querySelector("#osm-file");
    const files = new DataTransfer();
    files.items.add(new File(["just some text"], "notes.osm"));
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
    await new Promise(r => setTimeout(r, 300));
    JSON.stringify({text: document.querySelector("#osm-result").innerText, hidden: document.querySelector("#osm-network").hidden});
  }`);
  const refusedShown = JSON.parse(refused);
  expect(/not an OpenStreetMap export/.test(refusedShown.text) && refusedShown.hidden, `a file that is not an export is refused with the reason (${refusedShown.text})`);
  const streetsProblems = browser.problems(streetsPage).filter(p => !/Password field is not contained in a form/.test(p));
  expect(streetsProblems.length === 0, `no console errors on the streets page${streetsProblems.length ? `: ${streetsProblems.join(" | ")}` : ""}`);
  console.log(`\nscreenshot: ${path.join(out, "planner-checked.png")}`);
  const problems = browser.problems(page).filter(p => !/Password field is not contained in a form/.test(p));
  expect(problems.length === 0, `no console errors${problems.length ? `: ${problems.join(" | ")}` : ""}`);
} finally {
  await browser.close();
}

if (logFile) {
  // What reached the venues during this run: only their public files, no query strings,
  // no Authorization header and no cookies.
  const lines = readFileSync(logFile, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(l => l.time >= startedAt && l.site !== "planner");
  const paths = [...new Set(lines.map(l => `${l.site} ${l.method} ${l.path}`))];
  console.log(`\nRequests the venues received (${lines.length}):\n  ${paths.join("\n  ")}`);
  expect(new Set(lines.map(l => l.site)).size === 4, "the three venues and the streets service were contacted");
  expect(lines.every(l => !l.authorization && !l.cookie), "no venue request carried an Authorization header or a cookie");
  expect(lines.every(l => l.method === "GET" || l.method === "OPTIONS"), "venues received only GET requests");
}
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
