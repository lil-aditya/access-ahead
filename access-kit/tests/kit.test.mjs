// Unit tests for the Access Statement kit's pure modules. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessFacts } from "../access-facts.js";
import { AccessMatch } from "../access-match.js";
import { AccessActions } from "../access-actions.js";

// 2026-12-19 is a Saturday.
const TODAY = "2026-12-14";

function museum(overrides = {}) {
  return {
    kit: "access-statement/1",
    venue: {id: "museum", name: "Test Museum", kind: "museum", fictional: true},
    verified: {date: "2026-11-30", by: "Measured by staff"},
    opening: [{days: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], from: "10:00", to: "17:00"}],
    closedDates: ["2026-12-25"],
    entrance: {stepFree: true, route: "Main doors on the quay", maxStepCm: 0, doorWidthCm: 110, automaticDoor: true},
    lift: {doorWidthCm: 90},
    floors: [
      {name: "Harbour Hall", stepFree: true, what: "Ground floor"},
      {name: "Upper Gallery", viaLift: true},
      {name: "Wreck Room", stepFree: false, steps: 12},
    ],
    toilets: {accessible: true, doorWidthCm: 95, changingPlaces: true, transfer: "Both sides"},
    hearing: {hearingLoop: true, loopWhere: "Reception", captionedMedia: true},
    sensory: {quietSpace: true, quietWhere: "Calm room by the shop", noise: "Busy at weekends",
      quietTimes: [{on: {days: ["Sat"]}, from: "09:00", to: "10:00", what: "Quiet morning"}]},
    visual: {largePrint: true, audioGuide: true},
    assistance: {assistanceDogs: true, wheelchairLoan: true},
    seating: {restSeating: "Benches in every gallery", companionFree: true},
    travel: {blueBadgeBays: 3, bayDistanceM: 25, stop: {name: "Quay stop", distanceM: 150, stepFree: true}},
    sessions: [
      {id: "bsl", title: "Sign language tour", time: "11:00", on: {nth: 1, day: "Sun"}, features: ["sign_language"]},
      {id: "touch", title: "Touch tour", time: "14:00", on: {days: ["Wed"]}, features: ["touch_tour"]},
    ],
    notices: [{from: "2026-12-16", to: "2026-12-22", affects: "lift", text: "The lift is out of service for repair."}],
    ...overrides,
  };
}

function theatre() {
  return {
    kit: "access-statement/1",
    venue: {id: "theatre", name: "Test Theatre", kind: "theatre"},
    verified: {date: "2026-11-30"},
    sessionsRequired: true,
    opening: [{days: ["Tue", "Wed", "Thu", "Fri", "Sat"], from: "12:00", to: "22:30"}],
    entrance: {stepFree: true, route: "Main doors", maxStepCm: 0, doorWidthCm: 120},
    floors: [{name: "Stalls", stepFree: true}],
    toilets: {accessible: true, changingPlaces: false, nearestChangingPlaces: "The museum, 300 m"},
    hearing: {hearingLoop: true, loopWhere: "Box office"},
    sensory: {quietSpace: false, noise: "Loud in the interval"},
    seating: {companionFree: true},
    sessions: [
      {id: "eve", title: "The Play", time: "19:30", on: {days: ["Tue", "Wed", "Thu", "Fri", "Sat"]},
        features: [{feature: "captioned", on: {days: ["Thu"]}}, {feature: "sign_language", on: {nth: 1, day: "Fri"}}]},
      {id: "mat", title: "The Play", time: "14:30", on: {days: ["Sat"]}, features: ["relaxed"]},
    ],
  };
}

test("dates: parse, add, weekday and readable text", () => {
  assert.equal(AccessFacts.parseDate("2026-02-30"), null);
  assert.equal(AccessFacts.parseDate("19/12/2026"), null);
  assert.equal(AccessFacts.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(AccessFacts.dayName("2026-12-19"), "Sat");
  assert.equal(AccessFacts.dateText("2026-12-19"), "Sat, Dec 19, 2026");
  assert.equal(AccessFacts.daysBetween("2026-12-14", "2026-12-19"), 5);
  assert.equal(AccessFacts.todayIso(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});

test("recurrence: weekly days, nth weekday, last weekday and exact dates", () => {
  assert.ok(AccessFacts.falls({days: ["Sat"]}, "2026-12-19"));
  assert.ok(!AccessFacts.falls({days: ["Sun"]}, "2026-12-19"));
  // First Friday of December 2026 is the 4th; the 11th is the second.
  assert.ok(AccessFacts.falls({nth: 1, day: "Fri"}, "2026-12-04"));
  assert.ok(!AccessFacts.falls({nth: 1, day: "Fri"}, "2026-12-11"));
  // Last Thursday of December 2026 is the 31st.
  assert.ok(AccessFacts.falls({nth: -1, day: "Thu"}, "2026-12-31"));
  assert.ok(!AccessFacts.falls({nth: -1, day: "Thu"}, "2026-12-24"));
  assert.ok(AccessFacts.falls({dates: ["2026-12-24"]}, "2026-12-24"));
  assert.ok(!AccessFacts.falls(null, "2026-12-24"));
});

test("facts: refuse a past date, a far date and a malformed date", () => {
  assert.equal(AccessFacts.forDate(museum(), "2026-12-13", {today: TODAY}).ok, false);
  assert.equal(AccessFacts.forDate(museum(), "2027-07-01", {today: TODAY}).ok, false);
  assert.match(AccessFacts.forDate(museum(), "next sat", {today: TODAY}).reason, /YYYY-MM-DD/);
  assert.equal(AccessFacts.forDate(museum(), TODAY, {today: TODAY}).date, TODAY);
});

test("facts: opening hours, closed weekdays and closed dates", () => {
  assert.deepEqual(AccessFacts.forDate(museum(), "2026-12-19", {today: TODAY}).open, {isOpen: true, hours: "10:00–17:00", note: null});
  assert.equal(AccessFacts.forDate(museum(), "2026-12-21", {today: TODAY}).open.isOpen, false); // Monday
  const christmas = AccessFacts.forDate(museum(), "2026-12-25", {today: TODAY});
  assert.equal(christmas.open.isOpen, false);
  assert.deepEqual(christmas.sessions, []);
});

test("facts: a lift notice takes lift floors out on its dates only", () => {
  const during = AccessFacts.forDate(museum(), "2026-12-19", {today: TODAY});
  assert.equal(during.lift.inService, false);
  assert.match(during.lift.note, /out of service.*Dec 22/);
  assert.deepEqual(during.floors.map(f => f.reachableStepFree), [true, false, false]);
  assert.equal(during.notices.length, 1);
  const after = AccessFacts.forDate(museum(), "2026-12-23", {today: TODAY});
  assert.equal(after.lift.inService, true);
  assert.deepEqual(after.floors.map(f => f.reachableStepFree), [true, true, false]);
  assert.equal(after.notices.length, 0);
});

test("facts: sessions with date-dependent features, quiet times and next dates", () => {
  const thursday = AccessFacts.forDate(theatre(), "2026-12-17", {today: TODAY});
  assert.deepEqual(thursday.sessions.map(s => [s.time, s.features]), [["19:30", ["captioned"]]]);
  const saturday = AccessFacts.forDate(theatre(), "2026-12-19", {today: TODAY});
  assert.deepEqual(saturday.sessions.map(s => [s.time, s.features]), [["14:30", ["relaxed"]], ["19:30", []]]);
  assert.equal(saturday.next.captioned.date, "2026-12-24");
  assert.equal(saturday.next.sign_language.date, "2027-01-01");
  assert.equal(saturday.sessionsRequired, true);
  const quiet = AccessFacts.forDate(museum(), "2026-12-19", {today: TODAY});
  assert.deepEqual(quiet.sensory.quietTimes, [{from: "09:00", to: "10:00", what: "Quiet morning"}]);
});

test("facts: enrich adds live session details", () => {
  const facts = AccessFacts.forDate(theatre(), "2026-12-19", {
    today: TODAY,
    enrich: session => ({wheelchairSpaces: 4, wheelchairSpacesLeft: session.time === "14:30" ? 0 : 2}),
  });
  assert.deepEqual(facts.sessions.map(s => s.extra.wheelchairSpacesLeft), [0, 2]);
});

test("facts: missing facts stay null, never guessed", () => {
  const sparse = AccessFacts.forDate({kit: "access-statement/1", venue: {name: "Sparse"}}, "2026-12-19", {today: TODAY});
  assert.equal(sparse.entrance.stepFree, null);
  assert.equal(sparse.toilets.accessible, null);
  assert.equal(sparse.open.isOpen, null);
  assert.equal(sparse.lift, null);
  assert.deepEqual(sparse.floors, []);
});

test("statement problems are reported", () => {
  assert.deepEqual(AccessFacts.problems(museum()), []);
  const bad = museum({kit: "x", verified: {}, notices: [{from: "2026-12-20", to: "2026-12-10", affects: "roof", text: "Roof"}]});
  const problems = AccessFacts.problems(bad);
  assert.equal(problems.length, 4);
});

test("sanitize keeps known fields only and fixes types", () => {
  const raw = AccessFacts.forDate(museum(), "2026-12-19", {today: TODAY});
  const clean = AccessFacts.sanitize(raw);
  assert.equal(clean.entrance.doorWidthCm, 110);
  assert.equal(clean.lift.inService, false);
  const evil = {...raw, script: "<img onerror=x>", entrance: {...raw.entrance, doorWidthCm: "wide", route: "x".repeat(1000)}};
  const cleaned = AccessFacts.sanitize(evil);
  assert.equal(cleaned.script, undefined);
  assert.equal(cleaned.entrance.doorWidthCm, null);
  assert.equal(cleaned.entrance.route.length, 300);
  assert.throws(() => AccessFacts.sanitize({kit: "other"}));
  assert.throws(() => AccessFacts.sanitize({...raw, date: "soon"}));
  // Matching sanitized facts gives the same verdicts as the originals.
  const needs = {mobility: "powered_wheelchair", chairWidthCm: 68, accessibleToilet: true, hearingLoop: true};
  assert.deepEqual(AccessMatch.evaluate(needs, clean), AccessMatch.evaluate(needs, raw));
});

test("needs: normalize clamps values and drops unknown keys", () => {
  const needs = AccessMatch.normalize({mobility: "jetpack", chairWidthCm: 400, maxStepCm: "3", stairs: "no", quiet: "yes", evil: 1});
  assert.equal(needs.mobility, "none");
  assert.equal(needs.chairWidthCm, null);
  assert.equal(needs.maxStepCm, 3);
  assert.equal(needs.quiet, false);
  assert.equal(needs.evil, undefined);
  assert.equal(AccessMatch.normalize({mobility: "manual_wheelchair", chairWidthCm: 400}).chairWidthCm, 150);
  assert.ok(AccessMatch.isEmpty(AccessMatch.normalize({})));
  assert.deepEqual(AccessMatch.describe(AccessMatch.normalize({mobility: "powered_wheelchair", chairWidthCm: 68, changingPlaces: true})),
    ["Powered wheelchair, 68 cm wide", "Steps up to 2 cm", "Changing Places toilet (hoist and adult changing bench)"]);
});

test("match: a wheelchair at the museum during the lift repair works with care", () => {
  const facts = AccessFacts.forDate(museum(), "2026-12-19", {today: TODAY});
  const result = AccessMatch.evaluate({mobility: "powered_wheelchair", chairWidthCm: 68, accessibleToilet: true, changingPlaces: true}, facts);
  const byId = Object.fromEntries(result.checks.map(c => [c.id, c]));
  assert.equal(byId.open.verdict, "fits");
  assert.equal(byId.entrance.verdict, "fits");
  assert.equal(byId.door.verdict, "fits");
  assert.equal(byId.floors.verdict, "partial");
  assert.match(byId.floors.detail, /Harbour Hall.*Upper Gallery: The lift is out of service.*Wreck Room: 12 steps and no lift/);
  assert.equal(byId.toilet.verdict, "fits");
  assert.equal(byId.changingPlaces.verdict, "fits");
  assert.equal(result.overall, "care");
  // After the repair the lift floor is back, the Wreck Room still has steps.
  const later = AccessMatch.evaluate({mobility: "powered_wheelchair", chairWidthCm: 68}, AccessFacts.forDate(museum(), "2026-12-23", {today: TODAY}));
  assert.match(later.checks.find(c => c.id === "floors").detail, /Upper Gallery \(by lift\)/);
});

test("match: door widths give no, tight and fits; an assumed width says so", () => {
  const facts = AccessFacts.forDate(museum({entrance: {stepFree: true, doorWidthCm: 72}}), "2026-12-23", {today: TODAY});
  const door = needs => AccessMatch.evaluate(needs, facts).checks.find(c => c.id === "door");
  assert.equal(door({mobility: "manual_wheelchair", chairWidthCm: 75}).verdict, "no");
  assert.equal(door({mobility: "manual_wheelchair", chairWidthCm: 70}).verdict, "partial");
  assert.equal(door({mobility: "manual_wheelchair", chairWidthCm: 60}).verdict, "fits");
  assert.match(door({mobility: "manual_wheelchair"}).detail, /Assuming a 70 cm/);
  assert.equal(door({mobility: "walking_aid"}), undefined);
});

test("match: a step above the visitor's tolerance does not work", () => {
  const cafe = museum({entrance: {stepFree: false, maxStepCm: 6, main: "One 6 cm step at the front door."}, floors: [{name: "Café", stepFree: true}], lift: undefined});
  const facts = AccessFacts.forDate(cafe, "2026-12-23", {today: TODAY});
  const entrance = needs => AccessMatch.evaluate(needs, facts).checks.find(c => c.id === "entrance");
  assert.equal(entrance({mobility: "manual_wheelchair"}).verdict, "no");
  assert.equal(entrance({mobility: "walking_aid", maxStepCm: 10}).verdict, "fits");
  assert.equal(entrance({mobility: "none"}), undefined);
});

test("match: theatre captions, relaxed sessions, wheelchair spaces and closed days", () => {
  const enrich = session => ({wheelchairSpaces: 4, wheelchairSpacesLeft: session.time === "14:30" ? 0 : 1});
  const saturday = AccessFacts.forDate(theatre(), "2026-12-19", {today: TODAY, enrich: enrich});
  const result = AccessMatch.evaluate({mobility: "manual_wheelchair", captions: true, quiet: true, changingPlaces: true, companion: true}, saturday);
  const byId = Object.fromEntries(result.checks.map(c => [c.id, c]));
  assert.equal(byId.captions.verdict, "no");
  assert.match(byId.captions.detail, /Next: The Play, Thu, Dec 24, 2026 at 19:30/);
  assert.equal(byId.quiet.verdict, "fits");
  assert.match(byId.quiet.detail, /Relaxed performance/);
  assert.equal(byId.wheelchairSpace.verdict, "fits");
  assert.match(byId.changingPlaces.detail, /Nearest: The museum, 300 m/);
  assert.equal(byId.companion.verdict, "fits");
  assert.equal(result.overall, "no");
  const monday = AccessMatch.evaluate({captions: true}, AccessFacts.forDate(theatre(), "2026-12-21", {today: TODAY}));
  assert.equal(monday.overall, "closed");
  const full = AccessFacts.forDate(theatre(), "2026-12-17", {today: TODAY, enrich: () => ({wheelchairSpaces: 4, wheelchairSpacesLeft: 0})});
  assert.equal(AccessMatch.evaluate({mobility: "scooter"}, full).checks.find(c => c.id === "wheelchairSpace").verdict, "no");
});

test("match: unknown facts become questions, and the overall is check first", () => {
  const facts = AccessFacts.forDate({kit: "access-statement/1", venue: {name: "Sparse"}, opening: [{days: ["Sat"], from: "09:00", to: "17:00"}]},
    "2026-12-19", {today: TODAY});
  const result = AccessMatch.evaluate({mobility: "manual_wheelchair", accessibleToilet: true, hearingLoop: true, quiet: true}, facts);
  assert.equal(result.overall, "check");
  assert.ok(result.questions.length >= 4);
  assert.ok(result.questions.every(q => q.endsWith("?")));
  // No needs: only the opening check, and the result says so.
  const none = AccessMatch.evaluate({}, facts);
  assert.equal(none.needsEmpty, true);
  assert.deepEqual(none.checks.map(c => c.id), ["open"]);
});

test("match: quiet times give with care, walking distance and parking", () => {
  const cafe = museum({sensory: {quietSpace: false, noise: "Loud at lunch", quietTimes: [{on: {days: ["Tue"]}, from: "14:00", to: "16:00", what: "Quiet hour"}]}});
  const tuesday = AccessFacts.forDate(cafe, "2026-12-15", {today: TODAY});
  const quiet = AccessMatch.evaluate({quiet: true}, tuesday).checks.find(c => c.id === "quiet");
  assert.equal(quiet.verdict, "partial");
  assert.match(quiet.detail, /14:00–16:00.*Loud at lunch/);
  const walk = AccessMatch.evaluate({maxWalkM: 100}, tuesday).checks.find(c => c.id === "walk");
  assert.equal(walk.verdict, "no");
  const parking = AccessMatch.evaluate({blueBadge: true, maxWalkM: 20}, tuesday).checks.find(c => c.id === "parking");
  assert.equal(parking.verdict, "partial");
});

test("actions: get_access_facts shares public facts with every site, and only reads", async () => {
  const local = AccessActions.factsAction({loadStatement: async () => museum(), today: () => TODAY});
  const shared = AccessActions.factsAction({loadStatement: async () => museum(), shared: true, today: () => TODAY});
  assert.equal(local.effect, "read");
  assert.equal(local.availability, undefined);
  assert.equal(shared.availability, "bridge");
  assert.deepEqual(shared.callerOrigins, ["*"]);
  assert.deepEqual(Object.keys(shared.inputSchema.properties), ["date"]);
  const facts = await shared.execute({date: "2026-12-19"});
  assert.equal(facts.venue.name, "Test Museum");
  assert.equal((await shared.execute({})).date, TODAY);
});

test("whole statement: facts for any date match the per-date read, live details included", async () => {
  const enrich = session => ({wheelchairSpaces: 4, wheelchairSpacesLeft: session.time === "14:30" ? 0 : 3});
  const action = AccessActions.statementAction({loadStatement: async () => theatre(), enrich: enrich, shared: true, today: () => TODAY});
  assert.equal(action.availability, "bridge");
  assert.deepEqual(action.callerOrigins, ["*"]);
  assert.deepEqual(Object.keys(action.inputSchema.properties), []);
  const payload = await action.execute({});
  assert.equal(payload.live["mat@2026-12-19"].wheelchairSpacesLeft, 0);
  for (const date of ["2026-12-17", "2026-12-19", "2026-12-21"]) {
    const direct = AccessFacts.sanitize(AccessFacts.forDate(theatre(), date, {today: TODAY, enrich: enrich}));
    assert.deepEqual(AccessFacts.fromStatement(payload, date, {today: TODAY}), direct, date);
  }
  assert.equal(AccessFacts.fromStatement(payload, "2026-12-01", {today: TODAY}).ok, false);
  assert.throws(() => AccessFacts.fromStatement({kit: "x"}, "2026-12-19"));
  // A statement with junk in it still gives clean facts.
  const junk = {kit: "access-statement/1", statement: {...museum(), entrance: {doorWidthCm: "wide", stepFree: "yes"}, sessions: "lots"}};
  const facts = AccessFacts.fromStatement(junk, "2026-12-19", {today: TODAY});
  assert.equal(facts.entrance.doorWidthCm, null);
  assert.equal(facts.entrance.stepFree, null);
  assert.deepEqual(facts.sessions, []);
});

test("completeness counts the questions a statement answers; false is an answer", () => {
  const full = AccessFacts.completeness(museum());
  assert.equal(full.total, 20);
  assert.ok(full.answered >= 18, JSON.stringify(full.missing));
  const empty = AccessFacts.completeness({kit: "access-statement/1", venue: {name: "Empty"}});
  assert.equal(empty.answered, 0);
  // No lift on any floor: the lift door is not asked about.
  assert.equal(empty.total, 19);
  const noLoop = AccessFacts.completeness({hearing: {hearingLoop: false}});
  assert.ok(!noLoop.missing.some(m => m.path === "hearing.hearingLoop"));
  assert.equal(AccessFacts.completeness(null).answered, 0);
});
