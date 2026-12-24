// Unit tests for the kit's day scheduler. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessFacts } from "../access-facts.js";
import { AccessSchedule } from "../access-schedule.js";

// 2026-12-19 is a Saturday.
const TODAY = "2026-12-14";
const DATE = "2026-12-19";

function facts(statement) {
  return AccessFacts.forDate({kit: "access-statement/1", verified: {date: "2026-12-01"}, ...statement}, DATE, {today: TODAY});
}

const CAFE = facts({
  venue: {id: "cafe", name: "Test Café", kind: "cafe", visitMinutes: 60},
  opening: [{days: ["Sat"], from: "08:30", to: "17:00"}],
  sensory: {quietTimes: [{on: {days: ["Sat"]}, from: "15:00", to: "16:30", what: "Quiet hour"}]},
});
const MUSEUM = facts({
  venue: {id: "museum", name: "Test Museum", kind: "museum", visitMinutes: 90},
  opening: [{days: ["Sat"], from: "10:00", to: "17:00"}],
  sensory: {quietTimes: [{on: {days: ["Sat"]}, from: "09:00", to: "10:00", what: "Quiet morning"}]},
  sessions: [{id: "quiet", title: "Quiet morning", time: "09:00", end: "10:00", on: {days: ["Sat"]}, features: ["quiet"]}],
});
const THEATRE = facts({
  venue: {id: "theatre", name: "Test Theatre", kind: "theatre"},
  sessionsRequired: true,
  opening: [{days: ["Sat"], from: "12:00", to: "22:30"}],
  sessions: [
    {id: "mat", title: "The Play", time: "14:30", end: "16:40", on: {days: ["Sat"]}, features: ["relaxed"]},
    {id: "eve", title: "The Play", time: "19:30", end: "21:40", on: {days: ["Sat"]}},
  ],
});

const stops = (fixed = {}) => [
  {id: "cafe", name: "Test Café", facts: CAFE, fixed: fixed.cafe || null},
  {id: "museum", name: "Test Museum", facts: MUSEUM, fixed: fixed.museum || null},
  {id: "theatre", name: "Test Theatre", facts: THEATRE, fixed: fixed.theatre || null},
];
const tenMinutes = () => ({minutes: 10, verdict: "fits"});

test("the visit length comes from the statement, kept through sanitize", () => {
  assert.equal(CAFE.venue.visitMinutes, 60);
  assert.equal(AccessFacts.sanitize(CAFE).venue.visitMinutes, 60);
  assert.equal(AccessFacts.sanitize({...CAFE, venue: {...CAFE.venue, visitMinutes: 9000}}).venue.visitMinutes, null);
  assert.equal(THEATRE.venue.visitMinutes, null);
});

test("windows join a session before opening to the opening hours", () => {
  assert.deepEqual(AccessSchedule.windows(MUSEUM, ["quiet"]).ranges, [[9 * 60, 17 * 60]]);
  assert.equal(AccessSchedule.windows(MUSEUM).hoursKnown, true);
  // The quiet morning is for those who need it: everyone else comes when the doors open.
  assert.deepEqual(AccessSchedule.windows(MUSEUM).ranges, [[10 * 60, 17 * 60]]);
  assert.deepEqual(AccessSchedule.windows(THEATRE).ranges, [[12 * 60, 22 * 60 + 30]]);
});

test("a day fits every stop in order, inside the hours, with travel and a rest", () => {
  const day = AccessSchedule.plan({}, stops(), tenMinutes);
  assert.equal(day.ok, true);
  assert.equal(day.visits.length, 3);
  assert.deepEqual(day.left, []);
  const toMin = AccessSchedule.toMinutes;
  for (let i = 1; i < day.visits.length; i++) {
    assert.ok(toMin(day.visits[i].arrive) >= toMin(day.visits[i - 1].end) + 10 + 15, "travel and rest between stops");
  }
  const cafe = day.visits.find(v => v.id === "cafe");
  assert.ok(cafe.start >= "12:00" && cafe.start <= "13:30", `the café at lunch, not ${cafe.start}`);
  const theatre = day.visits.find(v => v.id === "theatre");
  assert.ok(["14:30", "19:30"].includes(theatre.start));
  assert.equal(toMin(theatre.arrive), toMin(theatre.start) - 15, "arrive early for a performance");
  assert.ok(day.visits[0].arrive >= "10:00");
});

test("a visitor who needs quiet gets the quiet times and the relaxed performance", () => {
  const day = AccessSchedule.plan({quiet: true}, stops(), tenMinutes, {startAfter: "09:00"});
  const byId = Object.fromEntries(day.visits.map(v => [v.id, v]));
  assert.equal(byId.museum.start, "09:00");
  assert.equal(byId.theatre.start, "14:30");
  assert.ok(byId.museum.why.some(w => w.includes("quiet time")));
  // From 10:00 the quiet morning is missed, and the plan says how to catch it.
  const later = AccessSchedule.plan({quiet: true}, stops(), tenMinutes, {startAfter: "10:00"});
  assert.ok(later.notes.some(n => n.includes("start before 10:00")));
});

test("times the visitor set are kept, and the rest is planned around them", () => {
  const day = AccessSchedule.plan({}, stops({theatre: "19:30", cafe: "12:30"}), tenMinutes);
  const byId = Object.fromEntries(day.visits.map(v => [v.id, v]));
  assert.equal(byId.theatre.start, "19:30");
  assert.equal(byId.cafe.start, "12:30");
  assert.ok(byId.cafe.why.includes("The time you set."));
  assert.equal(day.visits.length, 3);
});

test("a journey that does not work is avoided when another order works", () => {
  // The café and the theatre are badly linked; with the museum between them it all works.
  const travel = (from, to) => [from, to].sort().join() === "cafe,theatre"
    ? {minutes: 12, verdict: "no"} : {minutes: 10, verdict: "fits"};
  const day = AccessSchedule.plan({}, stops(), travel);
  assert.ok(day.legs.every(l => l.verdict === "fits"), JSON.stringify(day.legs));
});

test("a closed venue is left out, with the reason", () => {
  const closed = facts({venue: {id: "x", name: "Shut", kind: "shop"}, opening: [{days: ["Mon"], from: "09:00", to: "17:00"}]});
  const day = AccessSchedule.plan({}, [...stops(), {id: "x", name: "Shut", facts: closed}], tenMinutes);
  assert.equal(day.visits.length, 3);
  assert.equal(day.left.length, 1);
  assert.equal(day.left[0].id, "x");
});

test("a day when every venue is closed has no visits, and says why for each", () => {
  const closed = facts({venue: {id: "x", name: "Shut", kind: "shop"}, opening: [{days: ["Mon"], from: "09:00", to: "17:00"}]});
  const day = AccessSchedule.plan({}, [{id: "x", name: "Shut", facts: closed}], tenMinutes);
  assert.equal(day.ok, false);
  assert.deepEqual(day.visits, []);
  assert.equal(day.left.length, 1);
  assert.equal(AccessSchedule.plan({}, [], tenMinutes).ok, false);
});

test("when the time out is too short, the fewest stops are left out", () => {
  const day = AccessSchedule.plan({}, stops(), tenMinutes, {maxOutHours: 4});
  assert.equal(day.ok, true);
  assert.ok(day.outMinutes <= 240);
  assert.equal(day.visits.length + day.left.length, 3);
  assert.ok(day.left.length >= 1);
  assert.ok(day.left.every(l => l.why));
});

test("unknown journeys are counted as assumed minutes, and said so", () => {
  const day = AccessSchedule.plan({}, stops(), () => null);
  assert.equal(day.ok, true);
  assert.ok(day.legs.every(l => l.assumed && l.minutes === AccessSchedule.ASSUMED_TRAVEL_MINUTES));
  assert.ok(day.notes.some(n => n.includes("check the routes")));
});

test("options are checked and times outside the day are refused", () => {
  const o = AccessSchedule.options({startAfter: "25:00", restMinutes: "500", maxOutHours: "x"});
  assert.equal(o.startAfter, "10:00");
  assert.equal(o.restMinutes, 120);
  assert.equal(o.maxOutHours, null);
  assert.equal(AccessSchedule.plan({}, stops(), tenMinutes, {startAfter: "18:00", doneBy: "09:00"}).ok, false);
});

test("a visitor who needs a Changing Places toilet sees where they are and the longest time without one", () => {
  const withCp = facts({
    venue: {id: "museum", name: "Test Museum", kind: "museum", visitMinutes: 90},
    opening: [{days: ["Sat"], from: "10:00", to: "17:00"}],
    toilets: {accessible: true, changingPlaces: true},
  });
  const cafe = facts({
    venue: {id: "cafe", name: "Test Café", kind: "cafe", visitMinutes: 60},
    opening: [{days: ["Sat"], from: "08:30", to: "17:00"}],
    toilets: {accessible: true, changingPlaces: false, nearestChangingPlaces: "Test Museum, 300 m"},
  });
  const day = AccessSchedule.plan({changingPlaces: true}, [
    {id: "museum", name: "Test Museum", facts: withCp},
    {id: "cafe", name: "Test Café", facts: cafe},
    {id: "theatre", name: "Test Theatre", facts: THEATRE, fixed: "19:30"},
  ], tenMinutes);
  assert.equal(day.toilets.need, "Changing Places toilet");
  assert.deepEqual(day.toilets.at.map(t => t.id), ["museum"]);
  assert.ok(day.toilets.longestGap.minutes > 0);
  assert.ok(day.toilets.longestGap.during.includes("Test Theatre"));
  assert.ok(day.toilets.nearest.some(n => n.name === "Test Café" && n.nearest.includes("300 m")));
  // The museum, the only one with the toilet, goes as late as it can, nearer the evening.
  const museum = day.visits.find(v => v.id === "museum");
  const cafeVisit = day.visits.find(v => v.id === "cafe");
  assert.ok(museum.start > cafeVisit.start, `museum ${museum.start} after café ${cafeVisit.start}`);
  // With no toilet need, nothing is said about toilets.
  assert.equal(AccessSchedule.plan({}, stops(), tenMinutes).toilets, null);
});

test("toilet gaps run from the first arrival to the last end, journeys included", () => {
  const v = (name, arrive, end, toilet) => ({name, arrive, end, toilet});
  const {gaps, longest} = AccessSchedule.toiletGaps([v("A", 600, 660, false), v("B", 700, 800, true), v("C", 900, 1000, null)]);
  assert.deepEqual(gaps.map(g => [g.from, g.to]), [[600, 700], [800, 1000]]);
  assert.equal(longest.minutes, 200);
  assert.deepEqual(longest.during, ["C"]);
});
