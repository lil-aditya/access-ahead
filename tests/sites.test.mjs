// Node tests for the site logic that needs no browser: the planner's day plan (time checks,
// date rules, ordering, verdicts from stored facts) and the theatre's booking rules.
// Run: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessFacts } from "../access-kit/access-facts.js";
import { AccessMatch } from "../access-kit/access-match.js";
import { DayPlan } from "../sites/planner/js/day-plan.js";
import { DayLink } from "../sites/planner/js/day-link.js";
import { VenueDirectory } from "../sites/planner/js/venue-directory.js";
import { VenueAdder } from "../sites/planner/js/venue-adder.js";
import { NeedsStore } from "../sites/planner/js/needs-store.js";
import { DayVoice } from "../sites/planner/js/day-voice.js";
import { BridgeCheck } from "../sites/planner/js/bridge-check.js";
import { Outbox } from "../sites/planner/js/outbox.js";
import { validate } from "../access-kit/tests/schema-lite.mjs";
import { readFileSync } from "node:fs";
import { VenueData as CafeData } from "../sites/cafe/js/venue-data.js";
import { VenueData as MuseumData } from "../sites/museum/js/venue-data.js";
import { VenueData as TheatreData } from "../sites/theatre/js/venue-data.js";
import { VenueData as LibraryData } from "../sites/library/js/venue-data.js";
import { PlayhouseStore } from "../sites/theatre/js/playhouse-store.js";

// 2026-12-14 is a Monday; the 15th a Tuesday, the 19th a Saturday.
const TODAY = "2026-12-14";

test("venue statements have no problems the kit can find", () => {
  for (const data of [CafeData, MuseumData, TheatreData, LibraryData]) {
    assert.deepEqual(AccessFacts.problems(data.statement()), [], data.VENUE.name);
  }
});

test("the directory's networks match each venue's own network name", () => {
  const ids = {cafe: CafeData.VENUE.id, museum: MuseumData.VENUE.id, theatre: TheatreData.VENUE.id};
  for (const venue of VenueDirectory.all()) {
    assert.equal(venue.network, ids[venue.id]);
    assert.equal(venue.networkUrl, `${venue.origin}/${venue.network}`);
  }
});

test("day plan: starts on the next Saturday and refuses bad dates without changing", () => {
  const plan = new DayPlan(TODAY);
  assert.equal(plan.date, "2026-12-19");
  assert.match(plan.setDate("2026-12-13"), /passed/);
  assert.match(plan.setDate("2027-12-01"), /180 days/);
  assert.match(plan.setDate("soon"), /YYYY-MM-DD/);
  assert.equal(plan.date, "2026-12-19");
  assert.equal(plan.setDate("2026-12-15"), "");
  assert.equal(new DayPlan("2026-12-19").date, "2026-12-19");
});

test("day plan: times order the day, and bad times are refused", () => {
  const plan = new DayPlan(TODAY);
  assert.equal(plan.setTime("theatre", "19:30"), "");
  assert.equal(plan.setTime("cafe", "12:30"), "");
  assert.deepEqual(plan.order(), ["cafe", "theatre", "museum"]);
  assert.match(plan.setTime("cafe", "25:00"), /HH:MM/);
  assert.match(plan.setTime("pub", "12:00"), /No venue/);
  assert.equal(plan.stops.get("cafe").time, "12:30");
});

test("day plan: verdicts come from facts for the plan's date only", () => {
  const plan = new DayPlan(TODAY);
  const facts = AccessFacts.sanitize(AccessFacts.forDate(CafeData.statement(), "2026-12-19", {today: TODAY}));
  assert.equal(plan.evaluate({}, "cafe").state, "none");
  plan.recordFacts("cafe", facts, "asked by you");
  const checked = plan.evaluate({mobility: "manual_wheelchair", chairWidthCm: 66, changingPlaces: true}, "cafe");
  assert.equal(checked.state, "checked");
  assert.equal(checked.result.overall, "no");
  plan.setDate("2026-12-20");
  assert.equal(plan.evaluate({}, "cafe").state, "other-date");
});

test("day plan: a time outside opening hours, or with no performance, does not work", () => {
  const plan = new DayPlan(TODAY);
  plan.setDate("2026-12-15");
  plan.recordFacts("cafe", AccessFacts.forDate(CafeData.statement(), "2026-12-15", {today: TODAY}), "asked by you");
  plan.setTime("cafe", "18:00");
  let time = plan.evaluate({}, "cafe").result.checks.find(c => c.id === "time");
  assert.equal(time.verdict, "no");
  assert.match(time.detail, /08:30–17:00/);
  // The café's quiet hour is 14:00–16:00 on Tuesdays.
  plan.setTime("cafe", "14:30");
  time = plan.evaluate({quiet: true}, "cafe").result.checks.find(c => c.id === "time");
  assert.equal(time.verdict, "fits");
  plan.setTime("cafe", "12:30");
  time = plan.evaluate({quiet: true}, "cafe").result.checks.find(c => c.id === "time");
  assert.equal(time.verdict, "partial");
  const store = new PlayhouseStore({storage: null, today: TODAY});
  plan.recordFacts("theatre", AccessFacts.forDate(TheatreData.statement(), "2026-12-15", {today: TODAY, enrich: s => store.enrich(s)}), "asked by you");
  plan.setTime("theatre", "18:00");
  const theatre = plan.evaluate({}, "theatre").result;
  assert.equal(theatre.checks.find(c => c.id === "time").verdict, "no");
  assert.equal(theatre.overall, "no");
  plan.setTime("theatre", "19:30");
  assert.equal(plan.evaluate({}, "theatre").result.checks.find(c => c.id === "time").verdict, "fits");
});

test("day plan: a time in a session before the doors open, such as a quiet morning, works", () => {
  const plan = new DayPlan(TODAY);
  plan.setDate("2026-12-19");
  plan.recordFacts("museum", AccessFacts.forDate(MuseumData.statement(), "2026-12-19", {today: TODAY}), "asked by you");
  plan.setTime("museum", "09:00");
  const time = plan.evaluate({quiet: true}, "museum").result.checks.find(c => c.id === "time");
  assert.equal(time.verdict, "fits", time.detail);
  assert.match(time.detail, /Quiet morning, 09:00–10:00/);
  plan.setTime("museum", "09:30");
  assert.equal(plan.evaluate({}, "museum").result.checks.find(c => c.id === "time").verdict, "fits");
  plan.setTime("museum", "08:00");
  assert.equal(plan.evaluate({}, "museum").result.checks.find(c => c.id === "time").verdict, "no");
});

test("museum: the lift notice moves with today and takes the Upper Gallery out", () => {
  const statement = MuseumData.statement(TODAY);
  const during = AccessFacts.forDate(statement, AccessFacts.addDays(TODAY, 3), {today: TODAY});
  assert.equal(during.lift.inService, false);
  const before = AccessFacts.forDate(statement, TODAY, {today: TODAY});
  assert.equal(before.lift.inService, true);
});

test("theatre: performances, features and seats left", () => {
  const store = new PlayhouseStore({storage: null, today: TODAY});
  assert.deepEqual(store.performancesOn("2026-12-14"), []);
  const saturday = store.performancesOn("2026-12-19");
  assert.deepEqual(saturday.map(p => [p.time, p.features]), [["14:30", ["relaxed"]], ["19:30", []]]);
  assert.deepEqual(store.performancesOn("2026-12-17")[0].features, ["captioned"]);
  assert.deepEqual(store.performancesOn("2026-12-25"), []);
  assert.ok(store.performances(TODAY, 14, "captioned").every(p => p.features.includes("captioned")));
  for (const p of store.performances(TODAY, 30)) {
    assert.ok(p.wheelchairSpacesLeft >= 0 && p.wheelchairSpacesLeft <= 4);
  }
  assert.ok(store.requestableIds().includes("evening@2026-12-19"));
});

test("theatre: requests are checked before details, and details before sending", () => {
  const store = new PlayhouseStore({storage: null, today: TODAY});
  const open = store.performances(TODAY, 30).find(p => p.wheelchairSpacesLeft >= 2 && p.companionSeatsLeft >= 2);
  const full = store.performances(TODAY, 60).find(p => p.wheelchairSpacesLeft === 0);
  assert.match(store.problem({performanceId: "evening@2026-12-14", wheelchairSpaces: 1, companionSeats: 0}), /no such performance/);
  assert.match(store.problem({performanceId: open.id, wheelchairSpaces: 0, companionSeats: 0}), /at least one/);
  assert.match(store.problem({performanceId: open.id, wheelchairSpaces: 3, companionSeats: 0}), /up to 2/);
  if (full) {
    assert.match(store.problem({performanceId: full.id, wheelchairSpaces: 1, companionSeats: 0}), /Only 0 wheelchair spaces/);
  }
  assert.equal(store.problem({performanceId: open.id, wheelchairSpaces: 1, companionSeats: 1}), "");
  assert.deepEqual(Object.keys(store.detailErrors({name: "A", email: "nope"})).sort(), ["email", "name"]);
  const refused = store.submit({performanceId: open.id, wheelchairSpaces: 1, companionSeats: 1}, {name: "Ada", email: "bad"});
  assert.equal(refused.ok, false);
  assert.equal(store.requests().length, 0);
  const before = store.spacesLeft(open.id);
  const done = store.submit({performanceId: open.id, wheelchairSpaces: 1, companionSeats: 1, headset: true}, {name: "  Ada Lovelace ", email: "ada@example.org"});
  assert.equal(done.ok, true);
  assert.match(done.reference, /^GSP-[0-9A-Z]{3}\d{2}$/);
  assert.ok(!JSON.stringify(done).includes("ada@example.org") && !JSON.stringify(done).includes("Ada"), "the result carries no personal details");
  assert.equal(store.spacesLeft(open.id), before - 1);
  assert.equal(store.requests()[0].name, "Ada Lovelace");
  assert.deepEqual(store.requests()[0].extras, ["headset"]);
  assert.match(store.summaryLines({performanceId: open.id, wheelchairSpaces: 2, companionSeats: 1}).join(" "), /2 wheelchair spaces.*1 companion seat .*£36/);
});

// ---- Wrenmouth Streets and the planner's routes ----
import { AccessRoute } from "../access-kit/access-route.js";
import { StreetsData } from "../sites/streets/js/streets-data.js";

const streetsFor = offset => AccessRoute.forDate(StreetsData.network(TODAY), AccessFacts.addDays(TODAY, offset), {today: TODAY});

test("streets: every path joins two places, and every venue is on the network", () => {
  const net = StreetsData.network(TODAY);
  const ids = new Set(net.places.map(p => p.id));
  for (const path of net.paths) {
    assert.ok(ids.has(path.from) && ids.has(path.to), path.id);
  }
  const venues = net.places.filter(p => p.venue).map(p => p.venue).sort();
  // The town's survey has the library too, though Access Ahead does not list it.
  assert.deepEqual(venues, [CafeData.VENUE.id, TheatreData.VENUE.id, MuseumData.VENUE.id, LibraryData.VENUE.id].sort());
  assert.ok(net.places.filter(p => p.stop).length >= 3);
});

test("streets: the cable work sends a wheelchair round, and only on its dates", () => {
  const chair = {mobility: "powered_wheelchair", chairWidthCm: 68};
  const normal = AccessRoute.leg(chair, streetsFor(0), "cafe", "museum");
  assert.equal(normal.verdict, "fits");
  assert.ok(normal.pathIds.includes("harbour_4"));
  const works = AccessRoute.leg(chair, streetsFor(3), "cafe", "museum");
  assert.equal(works.verdict, "partial");
  assert.ok(!works.pathIds.includes("harbour_4"));
  assert.match(works.warnings[0], /detour of \d+ m, because Harbour Road \(east\) is only 70 cm wide/);
  // Someone on foot fits through 70 cm and keeps the direct way.
  assert.ok(AccessRoute.leg({}, streetsFor(3), "cafe", "museum").pathIds.includes("harbour_4"));
});

test("streets: walkers may take Church Steps; wheels never do; resurfacing means the bus", () => {
  assert.ok(AccessRoute.leg({}, streetsFor(0), "cafe", "theatre").pathIds.includes("church_steps"));
  const chair = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 64}, streetsFor(0), "cafe", "theatre");
  assert.ok(!chair.pathIds.includes("church_steps"));
  // Lower Gull Street climbs 9%: too steep to push a manual chair up, so the way there goes
  // round by Ropewalk; the way back can come down it, slowly, with a gentler way offered.
  assert.ok(!chair.pathIds.includes("gull_lower"), "the 9% climb is not on the way up");
  const back = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 64}, streetsFor(0), "theatre", "cafe");
  assert.ok(back.pathIds.includes("gull_lower"), "the way back comes down Gull Street");
  assert.ok(back.distanceM < chair.distanceM);
  assert.ok(back.warnings.some(w => /goes down at 9%/.test(w)));
  assert.ok(back.gentler, "a gentler way than the steep descent is offered");
  assert.ok(back.steps.some(st => /steeply downhill \(9%\)/.test(st.text)));
  const closed = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 64}, streetsFor(15), "museum", "theatre");
  assert.equal(closed.verdict, "no");
  assert.match(closed.detail, /Gull Street \(upper\): Closed to pedestrians/);
  assert.match(closed.bus.text, /The Quay stop.*Gull Street stop/);
});

test("day plan: legs follow the order of the day, from the street network for its date", () => {
  const plan = new DayPlan(TODAY);
  const needs = {mobility: "powered_wheelchair", chairWidthCm: 68};
  assert.equal(plan.legs(needs).state, "none");
  plan.setDate(AccessFacts.addDays(TODAY, 3));
  plan.recordStreets(AccessRoute.sanitize(streetsFor(3)), "asked by you");
  plan.setTime("theatre", "19:30");
  plan.setTime("cafe", "12:30");
  plan.setTime("museum", "14:00");
  const {state, legs} = plan.legs(needs);
  assert.equal(state, "checked");
  assert.deepEqual(legs.map(l => `${l.fromVenue}>${l.toVenue}`), ["cafe>museum", "museum>theatre"]);
  assert.equal(legs[0].verdict, "partial");
  plan.setDate(AccessFacts.addDays(TODAY, 4));
  assert.equal(plan.legs(needs).state, "other-date");
  plan.clear();
  assert.equal(plan.legs(needs).state, "none");
});

// ---- Find days that work ----
import { DayFinder } from "../sites/planner/js/day-finder.js";
import { AccessActions } from "../access-kit/access-actions.js";

async function finderData() {
  const store = new PlayhouseStore({storage: null, today: TODAY});
  const statement = (data, enrich = null) => AccessActions.statementAction({loadStatement: async () => data.statement(TODAY), enrich: enrich, today: () => TODAY}).execute({});
  return {
    venues: {
      cafe: await statement(CafeData),
      museum: await statement(MuseumData),
      theatre: await statement(TheatreData, s => store.enrich(s)),
    },
    survey: await AccessActions.streetSurveyAction({loadNetwork: async () => StreetsData.network(TODAY)}).execute({}),
    errors: [],
  };
}

test("find days: four weeks worked out on the device, closed days never work", async () => {
  const data = await finderData();
  const plan = new DayPlan(TODAY);
  plan.setTime("cafe", "12:30");
  plan.setTime("museum", "14:00");
  plan.setTime("theatre", "19:30");
  const needs = {mobility: "powered_wheelchair", chairWidthCm: 68, accessibleToilet: true};
  const rows = DayFinder.days(data, needs, plan);
  assert.equal(rows.length, DayFinder.DAYS);
  // The theatre has no performance on Mondays, so a Monday never works.
  for (const r of rows.filter(r => AccessFacts.dayName(r.date) === "Mon")) {
    assert.equal(r.overall, "no", r.date);
  }
  // During the cable work the café-to-museum leg is a detour: at best "with care".
  const during = rows.find(r => r.date === AccessFacts.addDays(TODAY, 4));
  assert.equal(during.legs.find(l => l.from === "cafe").verdict, "partial");
  const best = DayFinder.best(rows);
  assert.equal(best.length, 5);
  for (let i = 1; i < best.length; i++) {
    assert.ok(DayFinder.score(best[i - 1]) <= DayFinder.score(best[i]));
  }
  assert.ok(best.every(r => r.closest === !(r.overall === "works" || r.overall === "care")));
  // A Changing Places toilet is never at the café or the theatre: every day falls short,
  // and the best days are still the ones with the fewest other problems, such as no lift repair.
  const strict = DayFinder.days(data, {...needs, changingPlaces: true}, plan);
  assert.ok(strict.every(r => r.overall === "no"));
  const closest = DayFinder.best(strict);
  assert.ok(closest.every(r => r.closest));
  assert.ok(DayFinder.score(closest[0]) < Math.max(...strict.map(DayFinder.score)));
  const weekends = DayFinder.days(data, needs, plan, {weekendsOnly: true});
  assert.ok(weekends.every(r => ["Sat", "Sun"].includes(AccessFacts.dayName(r.date))));
});

test("find days: a missing site is a gap, not a guess", async () => {
  const data = await finderData();
  delete data.venues.museum;
  data.survey = null;
  const rows = DayFinder.days(data, {mobility: "manual_wheelchair"}, new DayPlan(TODAY));
  assert.ok(rows.every(r => r.venues.museum.overallText === "No facts" && r.overall !== "works"));
  assert.ok(rows.every(r => r.routes === null));
});

// ---- Take the day away: the calendar file ----
import { DayExport } from "../sites/planner/js/day-export.js";

test("calendar: escaping and folding follow RFC 5545", () => {
  assert.equal(DayExport.escape("a, b; c\\d\ne"), "a\\, b\\; c\\\\d\\ne");
  const long = `DESCRIPTION:${"Café ".repeat(40)}`;
  const folded = DayExport.fold(long);
  for (const line of folded.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, line);
  }
  assert.equal(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join(""), long);
  assert.equal(DayExport.addMinutes("23:00", 120), "23:59");
});

test("calendar: one event per checked stop, with times, verdicts, questions and the route in", () => {
  const state = {
    date: "2026-12-19", dateText: "Sat, Dec 19, 2026",
    venues: [
      {id: "cafe", name: "Saltgrass Café", page: "https://cafe.example/", time: "12:30", address: "14 Harbour Road, Wrenmouth",
        overall: "Works, with care", checks: [{label: "Quiet", verdict: "With care", detail: "Quiet hour 14:00–16:00."}, {label: "Door width", verdict: "Works", detail: "85 cm"}],
        questions: ["Does a companion go free?"], notices: [], requests: []},
      {id: "museum", name: "Wrenmouth Sea Museum", page: "https://museum.example/", time: null, overall: "Doesn't work for you",
        checks: [], questions: [], notices: ["The lift is out of service"], requests: []},
      {id: "theatre", name: "Gull Street Playhouse", page: "https://theatre.example/", time: "19:30", overall: "Works for you",
        checks: [], questions: [], notices: [], sessions: [{time: "19:30", end: "21:40"}], requests: [{reference: "GSP-ABC01", summary: "1 wheelchair space"}]},
      {id: "x", name: "Unchecked", page: "https://x.example/", facts: "No facts yet"},
    ],
    route: {legs: [{from: "Saltgrass Café", to: "Gull Street Playhouse", verdict: "With care", detail: "870 m", warnings: ["A detour of 210 m"], gentler: null, bus: null}]},
  };
  const ics = DayExport.ics(state, new Date("2026-12-14T10:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  const unfolded = ics.replace(/\r\n /g, "");
  assert.equal((unfolded.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.match(unfolded, /DTSTART:20261219T123000\r\nDTEND:20261219T140000/);
  assert.match(unfolded, /DTSTART;VALUE=DATE:20261219\r\nDTEND;VALUE=DATE:20261220/);
  assert.match(unfolded, /DTSTART:20261219T193000\r\nDTEND:20261219T214000/);
  assert.match(unfolded, /SUMMARY:Saltgrass Café: Works\\, with care/);
  assert.match(unfolded, /LOCATION:14 Harbour Road\\, Wrenmouth/);
  assert.match(unfolded, /With care: Quiet\. Quiet hour 14:00–16:00\./);
  assert.ok(!/Works: Door width/.test(unfolded), "checks that work are left out");
  assert.match(unfolded, /Ask them: Does a companion go free\?/);
  assert.match(unfolded, /Getting here from Saltgrass Café: With care\. 870 m A detour of 210 m\./);
  assert.match(unfolded, /Access request GSP-ABC01/);
  assert.equal(DayExport.ics({...state, venues: [state.venues[3]]}), null);
});

// ---- The Access Statement Builder ----
import { BuilderModel } from "../sites/builder/js/builder-model.js";
import { EXAMPLE } from "../sites/builder/js/example.js";
import { SharedActions } from "../sites/builder/js/shared-actions.js";

test("builder: values are checked against their fields", () => {
  const draft = BuilderModel.empty();
  assert.equal(BuilderModel.set(draft, "entrance.doorWidthCm", "90"), "");
  assert.equal(draft.entrance.doorWidthCm, 90);
  assert.match(BuilderModel.set(draft, "entrance.doorWidthCm", 9999), /0 to 400 cm/);
  assert.equal(BuilderModel.set(draft, "entrance.stepFree", "yes"), "");
  assert.equal(draft.entrance.stepFree, true);
  assert.equal(BuilderModel.set(draft, "entrance.stepFree", false), "");
  assert.equal(draft.entrance.stepFree, false);
  assert.match(BuilderModel.set(draft, "verified.date", "last week"), /date like/);
  assert.match(BuilderModel.set(draft, "venue.kind", "spaceship"), /one of/);
  assert.match(BuilderModel.set(draft, "nonsense.field", 1), /no field/);
  assert.equal(BuilderModel.set(draft, "travel.blueBadgeBays", 2.6), "");
  assert.equal(draft.travel.blueBadgeBays, 3);
  assert.equal(BuilderModel.set(draft, "entrance.doorWidthCm", null), "");
  assert.equal(draft.entrance.doorWidthCm, undefined);
});

test("builder: the example survives export and import unchanged, and checks clean", () => {
  const statement = BuilderModel.toStatement(BuilderModel.fromStatement(EXAMPLE));
  assert.deepEqual(BuilderModel.toStatement(BuilderModel.fromStatement(statement)), statement);
  assert.deepEqual(AccessFacts.problems(statement), []);
  assert.equal(statement.floors[1].steps, 14);
  assert.equal(statement.sensory.quietTimes[0].on.days[0], "Tue");
  // The statement it makes works with the kit for any date.
  const facts = AccessFacts.forDate(statement, "2026-12-19", {today: TODAY});
  assert.equal(facts.venue.name, "Lantern Books");
  assert.equal(facts.sessions[0].features[0], "relaxed");
});

test("builder: the demo venues' statements keep every answered question through the builder", () => {
  for (const data of [CafeData, MuseumData, TheatreData, LibraryData]) {
    const original = data.statement(TODAY);
    const through = BuilderModel.toStatement(BuilderModel.fromStatement(original));
    assert.equal(AccessFacts.completeness(through).answered, AccessFacts.completeness(original).answered, data.VENUE.name);
  }
});

test("builder: the shared check reports problems and completeness, and refuses non-JSON", () => {
  const ok = SharedActions.check(JSON.stringify(EXAMPLE));
  assert.equal(ok.ok, true);
  assert.match(ok.completeness, /^\d+ of 19/);
  const bad = SharedActions.check(JSON.stringify({kit: "access-statement/1", notices: [{from: "2026-12-20", to: "2026-12-01", affects: "roof", text: "x"}]}));
  assert.ok(bad.problems.length >= 3);
  assert.equal(SharedActions.check("{not json").ok, false);
  assert.equal(SharedActions.check("[1,2]").ok, false);
  assert.equal(SharedActions.tipsAction(true).callerOrigins[0], "*");
  // How the statement works today for each kind of visitor, and what to measure next.
  assert.equal(ok.throughVisitorsEyes.visitors.length, 8);
  assert.ok(ok.throughVisitorsEyes.answerNext.length > 0);
});

test("day link: holds the date and the times only, and reads back the same day", () => {
  const hash = DayLink.encode("2026-12-19", {cafe: "12:30", museum: null, theatre: "19:30", elsewhere: "10:00"});
  assert.equal(hash, "#day=2026-12-19&cafe=12:30&theatre=19:30");
  assert.deepEqual(DayLink.decode(hash), {date: "2026-12-19", stops: [
    {venue: "cafe", time: "12:30"}, {venue: "museum", time: null}, {venue: "theatre", time: "19:30"},
  ]});
  assert.equal(DayLink.encode("2026-12-19", {cafe: "9:30", museum: "14:00 "}), "#day=2026-12-19");
});

test("day link: reads nothing but a real date and the known venues' times", () => {
  assert.equal(DayLink.decode(""), null);
  assert.equal(DayLink.decode("#"), null);
  assert.equal(DayLink.decode("#mobility=powered_wheelchair"), null);
  assert.equal(DayLink.decode("#day=2026-02-30"), null);
  assert.equal(DayLink.decode("#day=tomorrow"), null);
  const day = DayLink.decode("#day=2026-12-19&cafe=25:00&museum=14%3A00&mobility=powered_wheelchair&chairWidthCm=68");
  assert.deepEqual(day, {date: "2026-12-19", stops: [
    {venue: "cafe", time: null}, {venue: "museum", time: "14:00"}, {venue: "theatre", time: null},
  ]});
  assert.ok(!/wheelchair|68/.test(JSON.stringify(day)));
});

test("fill links: hosted addresses replace the default or prefixed Pages addresses, and nothing else", async () => {
  const { fillLinks } = await import("../tools/fill-links.mjs");
  const { mkdtemp, writeFile, readFile, rm } = await import("node:fs/promises");
  const os = await import("node:os");
  const path = await import("node:path");
  const dir = await mkdtemp(path.join(os.tmpdir(), "fill-links-"));
  const doc = path.join(dir, "doc.md");
  try {
    await writeFile(doc, "- https://access-ahead.pages.dev/ and https://ada-saltgrass-cafe.pages.dev/saltgrass_cafe.network.json\n- https://example.pages.dev/ stays\n");
    const origins = {planner: "https://bo-access-ahead.pages.dev", cafe: "https://cafe.example.org/", museum: "", theatre: "http://localhost:8093"};
    assert.deepEqual(await fillLinks(origins, [doc]), [doc]);
    assert.equal(await readFile(doc, "utf8"), "- https://bo-access-ahead.pages.dev/ and https://cafe.example.org/saltgrass_cafe.network.json\n- https://example.pages.dev/ stays\n");
    assert.deepEqual(await fillLinks(origins, [doc]), []);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test("add a venue: addresses as people type them become https origins, and the rest are refused", () => {
  assert.equal(VenueAdder.originOf("wrenmouth-library.pages.dev"), "https://wrenmouth-library.pages.dev");
  assert.equal(VenueAdder.originOf(" https://example.org/visit/access?x=1 "), "https://example.org");
  assert.equal(VenueAdder.originOf("localhost:8096"), "http://localhost:8096");
  assert.equal(VenueAdder.originOf("http://127.0.0.1:8096/"), "http://127.0.0.1:8096");
  for (const bad of ["", "http://example.org", "ftp://example.org", "javascript:alert(1)", "not a url", "intranet", "https://me:pw@example.org"]) {
    assert.throws(() => VenueAdder.originOf(bad), Error, bad);
  }
});

test("add a venue: the directory keeps added venues apart, cleans them and keeps them on the device", () => {
  const memory = new Map();
  const storage = {getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k)};
  VenueDirectory.added = [];
  try {
    const venue = VenueDirectory.add({origin: "http://localhost:8096", name: "Wrenmouth Library", kind: "library", network: "wrenmouth_library"});
    assert.equal(venue.id, "site-localhost-8096");
    assert.equal(venue.added, true);
    assert.equal(venue.kind, "Library");
    assert.equal(venue.networkUrl, "http://localhost:8096/wrenmouth_library");
    assert.equal(VenueDirectory.all().length, 4);
    assert.equal(VenueDirectory.publicList().length, 3, "the public directory lists only the planner's own venues");
    assert.throws(() => VenueDirectory.add({origin: "http://localhost:8096", name: "Again"}), /already in your plan/);
    assert.throws(() => VenueDirectory.add({origin: VenueDirectory.byId("cafe").origin, name: "Café again"}), /already in your plan/);
    assert.throws(() => VenueDirectory.add({origin: "http://example.org", name: "Plain http"}), /not a venue address/);
    assert.equal(VenueDirectory.clean({origin: "https://x.example", name: "<b>X</b>", network: "../evil"}).network, null);
    VenueDirectory.save(storage);
    VenueDirectory.added = [];
    VenueDirectory.load(storage);
    assert.equal(VenueDirectory.byId("site-localhost-8096").name, "Wrenmouth Library");
    VenueDirectory.add({origin: "https://a.example", name: "A"});
    VenueDirectory.add({origin: "https://b.example", name: "B"});
    assert.throws(() => VenueDirectory.add({origin: "https://c.example", name: "C"}), /up to 3/);
    assert.equal(VenueDirectory.remove("site-a-example"), true);
    VenueDirectory.save(storage, false);
    assert.equal(memory.has(VenueDirectory.KEY), false, "turning Remember off removes the kept copy");
    memory.set(VenueDirectory.KEY, JSON.stringify([{origin: "javascript:alert(1)"}, {origin: "https://ok.example", name: "OK"}]));
    VenueDirectory.load(storage);
    assert.deepEqual(VenueDirectory.added.map(v => v.origin), ["https://ok.example"]);
  } finally {
    VenueDirectory.added = [];
  }
});

test("add a venue: an added venue's stop is planned, routed and scheduled like the others", () => {
  VenueDirectory.added = [];
  try {
    const venue = VenueDirectory.add({origin: "http://localhost:8096", name: "Wrenmouth Library", kind: "library", network: "wrenmouth_library"});
    const plan = new DayPlan(TODAY);
    plan.setDate("2026-12-19");
    plan.addStop(venue.id);
    for (const [id, data] of [["cafe", CafeData], ["museum", MuseumData], ["theatre", TheatreData], [venue.id, LibraryData]]) {
      plan.recordFacts(id, AccessFacts.forDate(data.statement(), "2026-12-19", {today: TODAY}), "asked by you");
    }
    plan.recordStreets(AccessRoute.forDate(StreetsData.network(TODAY), "2026-12-19", {today: TODAY}), "asked by you");
    assert.equal(plan.evaluate({mobility: "powered_wheelchair", changingPlaces: true}, venue.id).result.overall, "works");
    plan.setTime(venue.id, "10:30");
    plan.setTime("cafe", "12:30");
    const legs = plan.legs({}).legs;
    assert.ok(legs.some(l => l.fromVenue === venue.id && l.toVenue === "cafe" && l.verdict !== "unknown"), "the library is on the town's streets");
    const day = plan.schedule({}, {keepTimes: false}).day;
    assert.equal(day.ok, true);
    assert.ok(day.visits.some(v => v.id === venue.id));
    assert.equal(plan.removeStop(venue.id), true);
    assert.equal(plan.stops.has(venue.id), false);
  } finally {
    VenueDirectory.added = [];
  }
});

test("who's coming: a group of people, each with their own needs, planned together", () => {
  const memory = new Map();
  const storage = {getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k)};
  // An earlier version kept one person's needs as a plain object: that becomes "You".
  memory.set(NeedsStore.KEY, JSON.stringify({mobility: "powered_wheelchair", chairWidthCm: 68}));
  const store = new NeedsStore(storage);
  assert.deepEqual(store.people.map(p => p.label), ["You"]);
  assert.equal(store.needs.chairWidthCm, 68);
  assert.equal(store.needs.group, undefined, "alone, the needs are the visitor's own");
  const sam = store.addPerson("  Sam  ");
  store.select(sam);
  store.update({quiet: true});
  assert.equal(store.person.label, "Sam");
  assert.equal(store.needs.quiet, true);
  assert.equal(store.needs.mobility, "powered_wheelchair");
  assert.equal(store.needs.group.length, 2);
  assert.throws(() => store.addPerson("sam"), /already in your group/);
  assert.throws(() => store.addPerson("   "), /Type a name/);
  // The assistant names a new companion: they are added.
  const dad = store.updateFor("Dad", {mobility: "walking_aid", maxWalkM: 150});
  assert.equal(dad.label, "Dad");
  assert.equal(store.updateFor("me", {captions: true}).index, 0);
  assert.equal(store.needs.maxWalkM, 150);
  assert.equal(store.needs.captions, true);
  // Kept and read back.
  const again = new NeedsStore(storage);
  assert.deepEqual(again.people.map(p => p.label), ["You", "Sam", "Dad"]);
  assert.equal(again.people[1].needs.quiet, true);
  // Removing the selected person shows the visitor's needs; the visitor cannot be removed.
  again.select(1);
  assert.equal(again.removePerson(1), true);
  assert.equal(again.current, 0);
  assert.equal(again.removePerson(0), false);
  again.select(1);
  assert.equal(again.person.label, "Dad");
  again.forget();
  assert.deepEqual(again.people.map(p => p.label), ["You"]);
  assert.equal(memory.has(NeedsStore.KEY), false);
});

test("who's coming: a venue and a journey are checked for the whole group", () => {
  const plan = new DayPlan(TODAY);
  plan.setDate("2026-12-19");
  plan.recordFacts("cafe", AccessFacts.forDate(CafeData.statement(), "2026-12-19", {today: TODAY}), "asked by you");
  plan.recordStreets(AccessRoute.forDate(StreetsData.network(TODAY), "2026-12-19", {today: TODAY}), "asked by you");
  const store = new NeedsStore(null);
  store.select(store.addPerson("Gran"));
  store.update({changingPlaces: true});
  // The café works for the visitor alone, but not for Gran: so not for the group.
  assert.notEqual(plan.evaluate(store.people[0].needs, "cafe").result.overall, "no");
  assert.equal(plan.evaluate(store.needs, "cafe").result.overall, "no");
  store.select(0);
  store.update({mobility: "manual_wheelchair", chairWidthCm: 64});
  plan.recordFacts("theatre", AccessFacts.forDate(TheatreData.statement(), "2026-12-19", {today: TODAY}), "asked by you");
  plan.setTime("cafe", "12:30");
  plan.setTime("theatre", "19:30");
  const alone = plan.legs(store.people[0].needs).legs[0];
  store.select(1);
  store.update({mobility: "walking_aid"});
  const together = plan.legs(store.needs).legs[0];
  assert.ok(together.minutes >= alone.minutes, "the group goes at the slowest pace");
});

test("plain words: the day in short sentences, in order, with what does not work and the way between", () => {
  const state = {
    dateText: "Sat, Jan 9, 2027",
    group: {people: [{who: "You"}, {who: "Sam"}]},
    venues: [
      {name: "Saltgrass Café", time: "12:30", overall: "Doesn't work for you", checks: [
        {label: "Changing Places toilet", verdict: "Doesn't work", detail: "No Changing Places toilet here.", for: ["You"]},
        {label: "Companion seat", verdict: "Not known", detail: "The venue does not say."},
      ]},
      {name: "Wrenmouth Sea Museum", time: "14:00", overall: "Works for you", checks: []},
      {name: "Gull Street Playhouse", time: null, overall: null},
    ],
    route: {legs: [{from: "Saltgrass Café", to: "Wrenmouth Sea Museum", verdict: "Works", detail: "660 m, about 10 min, by Harbour Road."}]},
    plannedTimes: {toilets: "Changing Places toilet on your day: Wrenmouth Sea Museum, 14:00–15:30."},
  };
  const words = DayVoice.words(state);
  assert.equal(words[0], "Your day out on Sat, Jan 9, 2027.");
  assert.match(words[1], /both of you: You and Sam/);
  assert.ok(words.includes("At 12:30, Saltgrass Café. Doesn't work for you."));
  assert.ok(words.some(w => /^Changing Places toilet does not work for you\. No Changing Places toilet here\.$/.test(w)));
  assert.ok(words.some(w => /1 thing is not known\. Ask Saltgrass Café before you go\./.test(w)));
  assert.ok(words.some(w => /^Getting to Wrenmouth Sea Museum: works\. 660 m/.test(w)));
  assert.ok(!words.some(w => w.includes("Gull Street")), "a venue with no facts is left out");
  assert.equal(words[words.length - 1], state.plannedTimes.toilets);
  assert.match(DayVoice.words({dateText: "Mon", venues: []}).join(" "), /No venue has been checked/);
});

test("plain words: only a voice on this device reads them", () => {
  const synth = voices => ({getVoices: () => voices});
  assert.equal(DayVoice.localVoice(null), null);
  assert.equal(DayVoice.localVoice(synth([{name: "Cloud", lang: "en-GB", localService: false}])), null);
  assert.equal(DayVoice.localVoice(synth([{name: "US", lang: "en-US", localService: true}, {name: "UK", lang: "en-GB", localService: true}])).name, "UK");
  assert.equal(DayVoice.localVoice(synth([{name: "Fr", lang: "fr-FR", localService: true}])), null);
});

test("a site that cannot be asked is explained in plain words", () => {
  assert.match(BridgeCheck.reason(new TypeError("Failed to fetch"), "a.example"), /^a\.example could not be reached\. Check the address/);
  assert.match(BridgeCheck.reason(new Error("Action bridge unavailable. Check framing policy, callerOrigins and login; no action was sent."), "b.example"), /did not open its action bridge/);
  assert.match(BridgeCheck.reason(new Error("Action response timed out; outcome unknown."), "c.example"), /did not answer in time/);
  assert.equal(BridgeCheck.reason(new Error("b.example does not share get_access_facts with this site."), "b.example"), "b.example does not share get_access_facts with this site.");
});

test("every statement and street network the sites publish fits the kit's published schemas", () => {
  const schema = name => JSON.parse(readFileSync(new URL(`../access-kit/${name}`, import.meta.url), "utf8"));
  const statementSchema = schema("access-statement.schema.json");
  for (const data of [CafeData, MuseumData, TheatreData, LibraryData]) {
    assert.deepEqual(validate(statementSchema, data.statement()), [], data.VENUE.name);
  }
  assert.deepEqual(validate(statementSchema, EXAMPLE), [], "the Builder's example");
  assert.deepEqual(validate(schema("street-network.schema.json"), StreetsData.network(TODAY)), [], "Wrenmouth's streets");
});

test("what left this device: the page checks its own record of every request", () => {
  Outbox.entries = [];
  assert.equal(Outbox.summary().text, "Nothing has left this device yet.");
  Outbox.record({to: "localhost:8091", site: "Saltgrass Café", action: "get_access_facts", sent: {date: "2027-01-09"}, why: "You pressed Ask all sites"});
  Outbox.record({to: "localhost:8094", site: "Wrenmouth Streets", action: "get_street_survey", sent: {}, why: "Find days that work"});
  let summary = Outbox.summary();
  assert.equal(summary.onlyDates, true);
  assert.equal(summary.text, "2 requests to 2 sites. Each carried a date or dates and nothing else, or nothing at all.");
  Outbox.record({to: "localhost:8093", site: "Gull Street Playhouse", action: "request_access_seats", sent: {date: "2027-01-09", time: "19:30", wheelchairSpaces: 1}, why: "The assistant asked, after you agreed on its card"});
  summary = Outbox.summary();
  assert.equal(summary.onlyDates, false);
  assert.match(summary.text, /All but 1 carried a date or dates.*request access seats to Gull Street Playhouse, with date, time, wheelchair spaces\./);
  assert.equal(Outbox.kind(Outbox.entries[1]), "nothing");
  Outbox.entries = [];
});

test("transfer side: a visitor who transfers from the right is turned away only by the café", () => {
  const needs = {mobility: "manual_wheelchair", chairWidthCm: 62, accessibleToilet: true, transferSide: "right"};
  const verdict = data => AccessMatch.evaluate(needs, AccessFacts.forDate(data.statement(), "2026-12-19", {today: TODAY})).checks.find(c => c.id === "transferSide").verdict;
  assert.equal(verdict(CafeData), "no", "the café's room is on the left");
  assert.equal(verdict(MuseumData), "fits");
  assert.equal(verdict(TheatreData), "fits");
  assert.equal(verdict(LibraryData), "fits");
});

test("Wrenmouth's directions set off and turn the way its map shows", () => {
  const net = streetsFor(26);
  const walk = AccessRoute.leg({}, net, "cafe", "museum");
  assert.deepEqual(walk.steps.map(s => s.heading || s.turn), ["south", "left", "bear right"]);
  assert.match(walk.steps[0].text, /^Go south along Pier Lane for 60 m to Pier Lane corner/);
  assert.match(walk.steps[1].text, /^Then turn left along Harbour Road for 490 m to Quay corner/);
  // The way back is the mirror: north-west along The Quay, then right up Pier Lane.
  const back = AccessRoute.leg({}, net, "museum", "cafe");
  assert.deepEqual(back.steps.map(s => s.heading || s.turn), ["north-west", "bear left", "right"]);
});
