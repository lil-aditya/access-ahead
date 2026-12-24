// Unit tests for planning for a group: combined needs and the group's route limits.
// Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessFacts } from "../access-facts.js";
import { AccessMatch } from "../access-match.js";
import { AccessRoute } from "../access-route.js";

const TODAY = "2026-12-14";
const CHAIR = {mobility: "powered_wheelchair", chairWidthCm: 68, changingPlaces: true};
const WALKER = {mobility: "walking_aid", stairs: "few", maxWalkM: 200};
const CHILD = {quiet: true};

test("one person's needs pass through unchanged, with no group", () => {
  const one = AccessMatch.combine([CHAIR]);
  assert.deepEqual(one, AccessMatch.normalize(CHAIR));
  assert.equal(one.group, undefined);
  assert.deepEqual(AccessMatch.combine([]), AccessMatch.normalize({}));
});

test("a group needs the most any of them needs", () => {
  const group = AccessMatch.combine([CHAIR, WALKER, CHILD, {mobility: "manual_wheelchair", chairWidthCm: 72}]);
  assert.equal(group.mobility, "manual_wheelchair", "the widest chair decides door widths");
  assert.equal(group.chairWidthCm, 72);
  assert.equal(group.stairs, "few");
  assert.equal(group.maxWalkM, 200);
  assert.equal(group.changingPlaces, true);
  assert.equal(group.quiet, true);
  assert.equal(group.captions, false);
  assert.equal(group.group.length, 4);
  // A walker and a child: no wheels, but the walker's limits stand.
  assert.equal(AccessMatch.combine([WALKER, CHILD]).mobility, "walking_aid");
  // The group drops out when the needs are normalized again.
  assert.equal(AccessMatch.normalize(group).group, undefined);
});

test("a venue that fails one member fails the group, and says so", () => {
  const facts = AccessFacts.forDate({
    kit: "access-statement/1", venue: {name: "Café"}, verified: {date: "2026-12-01"},
    opening: [{days: ["Sat"], from: "09:00", to: "17:00"}],
    entrance: {stepFree: true, maxStepCm: 0, doorWidthCm: 90},
    toilets: {accessible: true, changingPlaces: false},
    sensory: {quietSpace: true, quietWhere: "Back room"},
  }, "2026-12-19", {today: TODAY});
  assert.equal(AccessMatch.evaluate(CHILD, facts).overall, "works");
  const group = AccessMatch.evaluate(AccessMatch.combine([CHAIR, CHILD]), facts);
  assert.equal(group.overall, "no");
  assert.ok(group.checks.some(c => c.id === "changingPlaces" && c.verdict === "no"));
  assert.ok(group.checks.some(c => c.id === "quiet" && c.verdict === "fits"));
});

test("a group's route suits every member, at the slowest pace", () => {
  const chair = AccessRoute.limits(CHAIR);
  const walker = AccessRoute.limits(WALKER);
  const both = AccessRoute.limits(AccessMatch.combine([CHAIR, WALKER]));
  assert.equal(both.groupSize, 2);
  assert.equal(both.minWidthCm, chair.minWidthCm);
  assert.equal(both.maxSteps, 0, "the chair takes no steps, so neither does the group");
  assert.equal(both.maxGradientPct, Math.min(chair.maxGradientPct, walker.maxGradientPct));
  assert.equal(both.speed, walker.speed, "the walker sets the pace");
  assert.equal(both.maxWalkM, 200);
  assert.ok(both.roughSurfaces.includes("cobbles"));
  // A real leg: the group's journey is slower than the chair user's alone.
  const net = AccessRoute.forDate({
    kit: "street-network/1", area: {name: "T"}, verified: {date: "2026-12-01"},
    places: [{id: "a", name: "A", x: 0, y: 0}, {id: "b", name: "B", x: 100, y: 0}],
    paths: [{id: "p", name: "Road", from: "a", to: "b", lengthM: 700, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0}],
    works: [],
  }, "2026-12-19", {today: TODAY});
  const alone = AccessRoute.leg(CHAIR, net, "a", "b");
  const together = AccessRoute.leg(AccessMatch.combine([CHAIR, WALKER]), net, "a", "b");
  assert.ok(together.minutes > alone.minutes, `${together.minutes} > ${alone.minutes}`);
});

test("the side of the toilet to transfer from: matched, refused, not known, and both for a group", () => {
  const facts = side => AccessFacts.forDate({kit: "access-statement/1", venue: {name: "Café"}, verified: {date: "2026-12-01"},
    opening: [{days: ["Sat"], from: "09:00", to: "17:00"}], toilets: {accessible: true, ...(side ? {transferSide: side} : {})}}, "2026-12-19", {today: TODAY});
  const check = (needs, side) => AccessMatch.evaluate(needs, facts(side)).checks.find(c => c.id === "transferSide");
  const right = {accessibleToilet: true, transferSide: "right"};
  assert.equal(check(right, "right").verdict, "fits");
  assert.equal(check(right, "both").verdict, "fits");
  assert.equal(check(right, "left").verdict, "no");
  assert.match(check(right, "left").detail, /only on the toilet's left side; you need its right side/);
  assert.equal(check(right, null).verdict, "unknown");
  assert.match(check(right, null).ask, /Which side of the accessible toilet has room/);
  // No side needed: no check at all.
  assert.equal(check({accessibleToilet: true}, "left"), undefined);
  // A group with one member transferring from each side needs room on both.
  const group = AccessMatch.combine([right, {accessibleToilet: true, transferSide: "left"}]);
  assert.equal(group.transferSide, "both");
  assert.equal(check(group, "left").verdict, "no");
  assert.equal(check(group, "both").verdict, "fits");
  assert.ok(AccessMatch.describe(AccessMatch.normalize(right)).includes("Transfers onto the toilet from its right side"));
  assert.equal(AccessMatch.normalize({transferSide: "sideways"}).transferSide, "either");
});
