// Unit tests for the kit's street routing. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessRoute } from "../access-route.js";

const TODAY = "2026-12-14";

// A small town: A and B are joined directly by a steep, kerbed lane and a stepped
// shortcut, and the long way round by a smooth road, with a bus stop at each end.
function town() {
  return {
    kit: "street-network/1",
    area: {name: "Test town"},
    verified: {date: "2026-12-01"},
    places: [
      {id: "a", name: "A", x: 0, y: 0, venue: "venue_a"},
      {id: "b", name: "B", x: 100, y: 0, venue: "venue_b"},
      {id: "m", name: "Middle", x: 50, y: 50},
      {id: "far", name: "Far corner", x: 50, y: -100},
      {id: "stop_a", name: "Stop A", x: 0, y: 20, stop: true},
      {id: "stop_b", name: "Stop B", x: 100, y: 20, stop: true},
    ],
    paths: [
      {id: "steps", name: "The Steps", from: "a", to: "b", lengthM: 100, gradientPct: 0, widthCm: 150, surface: "paved", kerbCm: 0, steps: 12},
      {id: "lane1", name: "Steep Lane", from: "a", to: "m", lengthM: 80, gradientPct: 9, widthCm: 120, surface: "paved", kerbCm: 0, steps: 0},
      {id: "lane2", name: "Kerb Lane", from: "m", to: "b", lengthM: 80, gradientPct: 1, widthCm: 120, surface: "cobbles", kerbCm: 6, steps: 0},
      {id: "road1", name: "Long Road", from: "a", to: "far", lengthM: 200, gradientPct: 2, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
      {id: "road2", name: "Long Road", from: "far", to: "b", lengthM: 200, gradientPct: 6, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "stopa", name: "Stop path", from: "a", to: "stop_a", lengthM: 20, gradientPct: 0, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "stopb", name: "Stop path", from: "b", to: "stop_b", lengthM: 20, gradientPct: 0, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
    ],
    works: [
      {path: "road1", from: "2026-12-20", to: "2026-12-22", change: {widthCm: 60}, text: "Scaffolding"},
      {path: "road2", from: "2026-12-24", to: "2026-12-24", change: {closed: true}, text: "Parade"},
    ],
  };
}

const net = date => AccessRoute.forDate(town(), date, {today: TODAY});

test("forDate applies works on their dates only and refuses bad dates", () => {
  assert.equal(net("2026-12-19").paths.find(p => p.id === "road1").widthCm, 200);
  const during = net("2026-12-21").paths.find(p => p.id === "road1");
  assert.equal(during.widthCm, 60);
  assert.match(during.works[0], /Scaffolding \(until Tue, Dec 22, 2026\)/);
  assert.equal(net("2026-12-24").paths.find(p => p.id === "road2").closed, true);
  assert.equal(net("2026-12-21").works.length, 1);
  assert.equal(AccessRoute.forDate(town(), "2026-12-01", {today: TODAY}).ok, false);
  assert.equal(AccessRoute.forDate(town(), "tomorrow", {today: TODAY}).ok, false);
});

test("limits follow the needs", () => {
  const chair = AccessRoute.limits({mobility: "manual_wheelchair", chairWidthCm: 66});
  assert.equal(chair.maxSteps, 0);
  assert.equal(chair.maxKerbCm, 2);
  assert.equal(chair.maxGradientPct, 8);
  assert.equal(chair.minWidthCm, 76);
  const walker = AccessRoute.limits({});
  assert.equal(walker.maxSteps, Infinity);
  assert.equal(walker.maxGradientPct, null);
  assert.equal(walker.minWidthCm, null);
  assert.equal(AccessRoute.limits({stairs: "few"}).maxSteps, 3);
  assert.equal(AccessRoute.limits({mobility: "scooter"}).chairAssumed, true);
});

test("a walker takes the stepped shortcut; a wheelchair goes the long way round", () => {
  const walk = AccessRoute.leg({}, net("2026-12-19"), "a", "b");
  assert.equal(walk.verdict, "fits");
  assert.deepEqual(walk.pathIds, ["steps"]);
  const wheel = AccessRoute.leg({mobility: "powered_wheelchair", chairWidthCm: 68}, net("2026-12-19"), "a", "b");
  assert.equal(wheel.verdict, "partial");
  assert.deepEqual(wheel.pathIds, ["road1", "road2"]);
  assert.equal(wheel.distanceM, 400);
  assert.match(wheel.warnings[0], /detour of 300 m, because The Steps has 12 steps/);
});

test("steep stretches warn, and too steep blocks", () => {
  const manual = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, net("2026-12-19"), "a", "b");
  // Long Road climbs 6%: above the 5% comfort limit, below the 8% maximum.
  assert.equal(manual.verdict, "partial");
  assert.ok(manual.warnings.some(w => /Long Road climbs at 6%/.test(w)));
  const judged = AccessRoute.assess(net("2026-12-19").paths.find(p => p.id === "lane1"), AccessRoute.limits({mobility: "manual_wheelchair"}));
  assert.match(judged.blockers[0], /climbs at 9%/);
});

test("works can close the only route; then the bus is suggested", () => {
  const leg = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, net("2026-12-21"), "a", "b");
  assert.equal(leg.verdict, "no");
  assert.match(leg.detail, /Works that day: Long Road: Scaffolding/);
  assert.match(leg.bus.text, /Stop A is 20 m from the start, and Stop B is 20 m from the end/);
  const parade = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, net("2026-12-24"), "a", "b");
  assert.equal(parade.verdict, "no");
});

test("a kerb within the visitor's tolerance is fine; above it blocks", () => {
  const walkingAid = AccessRoute.limits({mobility: "walking_aid", maxStepCm: 10});
  const kerb = net("2026-12-19").paths.find(p => p.id === "lane2");
  assert.deepEqual(AccessRoute.assess(kerb, walkingAid).blockers, []);
  assert.ok(AccessRoute.assess(kerb, walkingAid).warnings.some(w => /cobbles/.test(w)));
  assert.match(AccessRoute.assess(kerb, AccessRoute.limits({mobility: "manual_wheelchair"})).blockers[0], /kerb of 6 cm/);
});

test("walking distance and missing facts", () => {
  const far = AccessRoute.leg({maxWalkM: 50}, net("2026-12-19"), "a", "b");
  assert.equal(far.verdict, "partial");
  assert.ok(far.warnings.some(w => /more than the 50 m/.test(w)));
  const sparse = town();
  sparse.paths = [{id: "x", name: "Unknown Way", from: "a", to: "b", lengthM: 50}];
  const unknown = AccessRoute.leg({mobility: "manual_wheelchair"}, AccessRoute.forDate(sparse, "2026-12-19", {today: TODAY}), "a", "b");
  assert.equal(unknown.verdict, "unknown");
  assert.match(unknown.ask, /whether Unknown Way has steps/);
  assert.equal(AccessRoute.leg({}, net("2026-12-19"), "a", "nowhere").verdict, "unknown");
});

test("a gentler way is offered when the route has a steep or rough stretch", () => {
  const t = town();
  t.paths.push({id: "flat1", name: "Flat Path", from: "a", to: "far", lengthM: 260, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0});
  t.paths.push({id: "flat2", name: "Flat Path", from: "far", to: "b", lengthM: 400, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0});
  const leg = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, AccessRoute.forDate(t, "2026-12-19", {today: TODAY}), "a", "b");
  assert.equal(leg.verdict, "partial");
  assert.ok(leg.gentler);
  assert.ok(leg.gentler.pathIds.includes("flat2"));
  assert.match(leg.gentler.text, /nothing steep or rough/);
});

test("sanitize keeps a clean network and drops paths to unknown places", () => {
  const raw = net("2026-12-21");
  raw.paths.push({id: "ghost", name: "Ghost", from: "a", to: "nowhere", lengthM: 5});
  raw.evil = "<script>";
  const clean = AccessRoute.sanitize(raw);
  assert.equal(clean.evil, undefined);
  assert.equal(clean.paths.find(p => p.id === "ghost"), undefined);
  assert.equal(clean.paths.find(p => p.id === "road1").widthCm, 60);
  assert.deepEqual(AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, clean, "a", "b").verdict, "no");
  assert.throws(() => AccessRoute.sanitize({kit: "x"}));
});

test("whole survey: the network for any date matches the per-date read", async () => {
  const { AccessActions } = await import("../access-actions.js");
  const action = AccessActions.streetSurveyAction({loadNetwork: async () => town(), shared: true});
  assert.equal(action.availability, "bridge");
  const payload = await action.execute({});
  for (const date of ["2026-12-19", "2026-12-21", "2026-12-24"]) {
    assert.deepEqual(AccessRoute.fromSurvey(payload, date, {today: TODAY}), AccessRoute.sanitize(net(date)), date);
  }
  assert.throws(() => AccessRoute.fromSurvey({kit: "street-network/1"}, "2026-12-19"));
});

test("directions follow the route in order, one step per street, with what each is like", () => {
  const day = net("2026-12-19");
  const walker = AccessRoute.leg({mobility: "walking_aid"}, day, "a", "b");
  assert.ok(walker.steps.length >= 1);
  assert.equal(walker.steps.map(s => s.lengthM).reduce((a, b) => a + b, 0), walker.distanceM);
  assert.equal(walker.steps[walker.steps.length - 1].toName, "B");
  assert.match(walker.steps[walker.steps.length - 1].text, /where you arrive/);
  // The Steps run from A to B, due east on the map.
  assert.match(walker.steps[0].text, /^Go east along The Steps /);
  assert.equal(walker.steps[0].heading, "east");
  // The long way round for a wheelchair: Long Road is one step, with its seats and slope.
  const chair = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, day, "a", "b");
  const road = chair.steps.find(s => s.name === "Long Road");
  assert.ok(road, JSON.stringify(chair.steps));
  assert.equal(road.lengthM, 400);
  assert.match(road.text, /smooth/);
  assert.match(road.text, /with seats/);
  assert.match(road.text, /a slope of 6%/);
  assert.ok(road.care.some(c => /6%/.test(c)), "the slope is something to take care with for this visitor");
  // On a day with works, the step says so.
  const works = AccessRoute.leg({mobility: "walking_aid"}, net("2026-12-20"), "a", "b");
  const withWorks = AccessRoute.directions(net("2026-12-20"), ["road1", "road2"].map(id => net("2026-12-20").paths.find(p => p.id === id)), "a");
  assert.match(withWorks[0].text, /Works that day: Scaffolding/);
  assert.ok(works.steps.length >= 1);
});

test("slopes are described in words", () => {
  assert.equal(AccessRoute.slopeText(1), "level");
  assert.equal(AccessRoute.slopeText(4), "a gentle slope (4%)");
  assert.equal(AccessRoute.slopeText(7), "a slope of 7%");
  assert.equal(AccessRoute.slopeText(10), "steep (10%)");
  assert.equal(AccessRoute.slopeText(null), "slope not measured");
});

// A hill: Steep Street climbs 9% from Low to High; the Ring Road goes round, level.
function hill(extra = {}) {
  return AccessRoute.forDate({
    kit: "street-network/1", area: {name: "Hill"}, verified: {date: "2026-12-01"},
    places: [{id: "low", name: "Low", x: 0, y: 100}, {id: "high", name: "High", x: 0, y: 0}, {id: "ring", name: "Ring corner", x: 100, y: 50}],
    paths: [
      {id: "steep", name: "Steep Street", from: "low", to: "high", uphillTo: "high", lengthM: 150, gradientPct: 9, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring1", name: "Ring Road", from: "low", to: "ring", lengthM: 200, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring2", name: "Ring Road", from: "ring", to: "high", lengthM: 200, gradientPct: 2, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
    ],
    works: [],
    ...extra,
  }, "2026-12-19", {today: TODAY});
}

test("a slope is judged for the way it is walked: too steep to climb, usable going down", () => {
  const manual = AccessRoute.limits({mobility: "manual_wheelchair", chairWidthCm: 60});
  const steep = hill().paths.find(p => p.id === "steep");
  assert.match(AccessRoute.assess(steep, manual, "high").blockers[0], /climbs at 9%/);
  assert.deepEqual(AccessRoute.assess(steep, manual, "low").blockers, []);
  assert.match(AccessRoute.assess(steep, manual, "low").warnings[0], /goes down at 9%.*take it slowly/);
  // Without a direction, a slope is judged as a climb.
  assert.equal(AccessRoute.assess(steep, manual).blockers.length, 1);
  // Even going down, a slope can be too steep to keep control: 1.5 times the climbing limit.
  assert.match(AccessRoute.assess({...steep, gradientPct: 13}, manual, "low").blockers[0], /too steep to keep control/);
});

test("the way there and the way back can differ", () => {
  const up = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, hill(), "low", "high");
  const down = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, hill(), "high", "low");
  assert.deepEqual(up.pathIds, ["ring1", "ring2"]);
  assert.deepEqual(down.pathIds, ["steep"]);
  assert.match(down.steps[0].text, /steeply downhill \(9%\)/);
  assert.match(up.steps[0].text, /Ring Road/);
  assert.equal(AccessRoute.slopeText(4, true), "gently uphill (4%)");
  assert.equal(AccessRoute.slopeText(7, false), "downhill (7%)");
  // A path without a direction keeps the neutral words.
  assert.equal(AccessRoute.slopeText(7, null), "a slope of 7%");
});

test("a visitor who must rest gets a route with somewhere to sit often enough, and is told where", () => {
  // The way round: 100 m to Ring corner, which has a bench, then 200 m of Ring Road with seats.
  const net = hill({
    places: [{id: "low", name: "Low", x: 0, y: 100}, {id: "high", name: "High", x: 0, y: 0}, {id: "ring", name: "Ring corner", x: 100, y: 50, seats: true}],
    paths: [
      {id: "steep", name: "Steep Street", from: "low", to: "high", uphillTo: "high", lengthM: 150, gradientPct: 9, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring1", name: "Ring Road", from: "low", to: "ring", lengthM: 100, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring2", name: "Ring Road", from: "ring", to: "high", lengthM: 200, gradientPct: 2, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
    ],
  });
  // 150 m without a seat is within reach: the short steep street, no rest needed.
  const able = AccessRoute.leg({maxWalkM: 200}, net, "low", "high");
  assert.deepEqual(able.pathIds, ["steep"]);
  assert.deepEqual(able.rests, []);
  // 120 m is the most: round by Ring Road, resting at Ring corner and halfway along.
  const tired = AccessRoute.leg({maxWalkM: 120}, net, "low", "high");
  assert.deepEqual(tired.pathIds, ["ring1", "ring2"]);
  assert.deepEqual(tired.rests, ["at Ring corner", "along Ring Road"]);
  assert.equal(tired.verdict, "fits");
  assert.match(tired.detail, /with 2 rests: at Ring corner and along Ring Road/);
  assert.equal(tired.minutes, Math.ceil(300 / AccessRoute.SPEED.none) + 2 * AccessRoute.REST_MINUTES, "each rest adds its minutes");
  assert.match(tired.steps[0].text, /Rest at the seats at Ring corner/);
  assert.match(tired.steps[0].text, /Rest on the seats along it/);
  // 90 m is too little for any route: the best one is given, with the reason.
  const far = AccessRoute.leg({maxWalkM: 90}, net, "low", "high");
  assert.ok(far.pathIds.length > 0);
  assert.equal(far.verdict, "partial");
  assert.match(far.warnings.join(" "), /No route has somewhere to sit at least every 90 m/);
});

test("a flight of steps that was not counted still keeps out anyone who can manage none", () => {
  const net = hill({
    paths: [
      {id: "flight", name: "Chapel Steps", from: "low", to: "high", lengthM: 60, flight: true, widthCm: 200, surface: "paved", kerbCm: 0},
      {id: "ring1", name: "Ring Road", from: "low", to: "ring", lengthM: 200, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring2", name: "Ring Road", from: "ring", to: "high", lengthM: 200, gradientPct: 2, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
    ],
  });
  const flight = net.paths.find(p => p.id === "flight");
  assert.equal(flight.flight, true);
  assert.equal(flight.steps, null);
  const chair = AccessRoute.limits({mobility: "manual_wheelchair", chairWidthCm: 60});
  assert.match(AccessRoute.assess(flight, chair).blockers[0], /Chapel Steps is a flight of steps/);
  assert.deepEqual(AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, net, "low", "high").pathIds, ["ring1", "ring2"]);
  // Someone who can manage a few steps is asked how many there are, not routed blind.
  const few = AccessRoute.limits({mobility: "walking_aid", stairs: "few"});
  assert.deepEqual(AccessRoute.assess(flight, few).blockers, []);
  assert.deepEqual(AccessRoute.assess(flight, few).unknown, ["how many steps Chapel Steps has"]);
  // Someone for whom steps are no matter just goes, and the directions say what is there.
  const walker = AccessRoute.leg({}, net, "low", "high");
  assert.deepEqual(walker.pathIds, ["flight"]);
  assert.match(walker.steps[0].text, /a flight of steps, not counted/);
  // One step is a step.
  const one = AccessRoute.directions(net, [{...flight, flight: false, steps: 1}], "low");
  assert.match(one[0].text, /, 1 step[.,]/);
});

test("a path's shape is kept when it is in range, and a real town's size is allowed", () => {
  const net = hill({
    paths: [
      {id: "steep", name: "Steep Street", from: "low", to: "high", lengthM: 150, gradientPct: 2, steps: 0,
        shape: [[10, 80], [5, 40], ["x", 1], [20000, 5], [3]]},
    ],
  });
  assert.deepEqual(net.paths[0].shape, [[10, 80], [5, 40]]);
  assert.deepEqual(net.paths.find(p => p.id === "steep").flight, false);
  const clean = AccessRoute.sanitize(net);
  assert.deepEqual(clean.paths[0].shape, [[10, 80], [5, 40]]);
  // Thousands of places and paths come through, up to the kit's bound.
  const places = Array.from({length: 3000}, (_, i) => ({id: `p${i}`, name: `P${i}`, x: i % 100, y: Math.floor(i / 100)}));
  const paths = Array.from({length: 2999}, (_, i) => ({id: `e${i}`, name: "Way", from: `p${i}`, to: `p${i + 1}`, lengthM: 10}));
  const big = AccessRoute.sanitize({...net, places, paths});
  assert.equal(big.places.length, 3000);
  assert.equal(big.paths.length, 2999);
  const huge = AccessRoute.sanitize({...net, places: Array.from({length: AccessRoute.MAX.places + 5}, (_, i) => ({id: `p${i}`, x: 0, y: 0})), paths: []});
  assert.equal(huge.places.length, AccessRoute.MAX.places);
});

test("which way to set off and which way to turn come from the map, north up", () => {
  assert.equal(AccessRoute.compass([0, -1]), "north");
  assert.equal(AccessRoute.compass([1, 0]), "east");
  assert.equal(AccessRoute.compass([1, 1]), "south-east");
  assert.equal(AccessRoute.compass([-3, -2]), "north-west");
  assert.equal(AccessRoute.compass(null), null);
  // Heading east, then south, is a right turn when larger y is further south.
  assert.equal(AccessRoute.turn([1, 0], [0, 1]).turn, "right");
  assert.equal(AccessRoute.turn([0, 1], [1, 0]).turn, "left");
  assert.equal(AccessRoute.turn([1, 0], [1, 0.1]).words, "carry straight on");
  assert.equal(AccessRoute.turn([1, 0], [1, -1]).words, "bear left");
  assert.equal(AccessRoute.turn([1, 0], [-1, 0.5]).words, "turn sharply right");
  assert.equal(AccessRoute.turn([1, 0], [-1, 0.01]).words, "turn back");
  assert.equal(AccessRoute.turn(null, [1, 0]), null);
  // A path's shape decides how it sets off and arrives: this one leaves north, bends, and
  // arrives heading east.
  const net = {places: [{id: "a", x: 0, y: 100}, {id: "b", x: 100, y: 0}], paths: []};
  const bend = {from: "a", to: "b", shape: [[0, 0]]};
  assert.deepEqual(AccessRoute.heading(AccessRoute.trace(net, bend, "b")), [0, -100]);
  assert.deepEqual(AccessRoute.heading(AccessRoute.trace(net, bend, "b"), true), [100, 0]);
  // Walked the other way, it sets off west and arrives heading south.
  assert.equal(AccessRoute.compass(AccessRoute.heading(AccessRoute.trace(net, bend, "a"))), "west");
  assert.equal(AccessRoute.compass(AccessRoute.heading(AccessRoute.trace(net, bend, "a"), true)), "south");
});

test("directions name the way to set off, then each turn", () => {
  // Low is south of High; Ring corner is east of both. Going round: north-east to the
  // corner, then a sharp left back north-west to High.
  const leg = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 60}, hill(), "low", "high");
  assert.equal(leg.steps.length, 1, "Ring Road is one street");
  assert.match(leg.steps[0].text, /^Go north-east along Ring Road/);
  const net = hill({
    paths: [
      {id: "ring1", name: "East Road", from: "low", to: "ring", lengthM: 200, gradientPct: 1, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
      {id: "ring2", name: "North Road", from: "ring", to: "high", lengthM: 200, gradientPct: 2, widthCm: 200, surface: "smooth", kerbCm: 0, steps: 0},
    ],
  });
  const round = AccessRoute.leg({}, net, "low", "high");
  assert.deepEqual(round.steps.map(s => s.turn), [null, "left"]);
  assert.match(round.steps[1].text, /^Then turn left along North Road for 200 m to High, where you arrive/);
});
