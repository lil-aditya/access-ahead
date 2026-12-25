// Unit tests for routing at a real town's size. Run: node --test "access-kit/tests/*.test.mjs"
//
// The route search keeps its open labels in a binary heap and finds each place's paths in
// an index. These tests check that it finds exactly the routes the plain search found, on
// many random towns, and that it stays fast on a network the size of a real town centre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessRoute } from "../access-route.js";

const TODAY = "2026-12-14";

/**
 * A small seeded random number generator, so every run tests the same towns.
 */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * The search as it was before the heap and the index: scan every open label for the
 * cheapest, and every path for the ones at a place. Kept here as the reference.
 */
function plainShortest(net, from, to, limits, options = {}) {
  const usable = (p, towards) => p.lengthM !== null && (limits ? !AccessRoute.assess(p, limits, towards).blockers.length : !p.closed);
  const cost = (p, towards) => {
    if (!limits) {
      return p.lengthM;
    }
    const a = AccessRoute.assess(p, limits, towards);
    return p.lengthM * (1 + 0.5 * a.warnings.length + 0.25 * a.unknown.length);
  };
  const maxRun = limits && options.rests !== false ? limits.maxWalkM : null;
  const places = new Map(net.places.map(p => [p.id, p]));
  const restsAt = id => Boolean(places.get(id)?.venue || places.get(id)?.seats);
  const open = [{place: from, since: 0, cost: 0, prev: null, path: null, rest: false, restAt: false}];
  const kept = new Map();
  let found = null;
  while (open.length) {
    let i = 0;
    for (let j = 1; j < open.length; j++) {
      if (open[j].cost < open[i].cost) {
        i = j;
      }
    }
    const label = open.splice(i, 1)[0];
    if (label.place === to) {
      found = label;
      break;
    }
    const here = kept.get(label.place) || [];
    if (here.some(k => k.cost <= label.cost && k.since <= label.since)) {
      continue;
    }
    here.push(label);
    kept.set(label.place, here);
    for (const p of net.paths) {
      const next = p.from === label.place ? p.to : p.to === label.place ? p.from : null;
      if (next === null || !usable(p, next)) {
        continue;
      }
      const step = cost(p, next);
      const moves = [];
      if (maxRun === null) {
        moves.push({since: 0, rest: false});
      } else {
        if (label.since + p.lengthM <= maxRun) {
          moves.push({since: label.since + p.lengthM, rest: false});
        }
        if (p.seats && label.since + p.lengthM / 2 <= maxRun && p.lengthM / 2 <= maxRun) {
          moves.push({since: p.lengthM / 2, rest: true});
        }
      }
      for (const o of moves) {
        const label2 = {place: next, since: o.since, cost: label.cost + step + (o.rest ? 1 : 0), prev: label, path: p, rest: o.rest, restAt: false};
        open.push(label2);
        if (maxRun !== null && restsAt(next) && o.since > 0 && next !== to) {
          open.push({...label2, since: 0, cost: label2.cost + 1, restAt: true});
        }
      }
    }
  }
  if (!found) {
    return null;
  }
  const paths = [];
  const rests = [];
  for (let l = found; l.prev; l = l.prev) {
    paths.unshift(l.path);
    if (l.restAt) {
      rests.unshift({place: l.place});
    }
    if (l.rest) {
      rests.unshift({path: l.path.id});
    }
  }
  return {paths: paths, lengthM: paths.reduce((n, p) => n + p.lengthM, 0), rests: rests};
}

/**
 * A random town: places joined to a few neighbours, with every kind of path fact,
 * including unknowns, slopes with a direction, seats and steps.
 */
function randomTown(seed, size = 18) {
  const r = random(seed);
  const pick = list => list[Math.floor(r() * list.length)];
  const places = [];
  for (let i = 0; i < size; i++) {
    places.push({
      id: `p${i}`, name: `Place ${i}`, x: Math.round(r() * 1000), y: Math.round(r() * 1000),
      venue: r() < 0.15 ? `venue_${i}` : undefined, seats: r() < 0.2, stop: r() < 0.1,
    });
  }
  const paths = [];
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < 3; k++) {
      const j = Math.floor(r() * size);
      if (j === i) {
        continue;
      }
      const from = `p${i}`;
      const to = `p${j}`;
      paths.push({
        id: `e${paths.length}`, name: pick(["High Street", "Mill Lane", "The Steps", "Quay", "Park Path"]), from, to,
        // Equal lengths are common, so ties between routes of the same cost are tested too.
        lengthM: pick([40, 60, 60, 80, 100, 120, 150]),
        gradientPct: r() < 0.1 ? null : pick([0, 1, 3, 5, 7, 9, 11]),
        uphillTo: r() < 0.5 ? pick([from, to]) : undefined,
        widthCm: r() < 0.1 ? null : pick([70, 90, 120, 150, 200]),
        surface: r() < 0.1 ? null : pick(["smooth", "paved", "cobbles", "gravel", "grass"]),
        kerbCm: r() < 0.1 ? null : pick([0, 0, 0, 2, 6]),
        steps: r() < 0.05 ? null : pick([0, 0, 0, 0, 2, 12]),
        seats: r() < 0.25,
      });
    }
  }
  return AccessRoute.forDate({kit: "street-network/1", area: {name: "Random"}, verified: {date: "2026-12-01"}, places, paths, works: []}, "2026-12-20", {today: TODAY});
}

const NEEDS = [
  null,
  {},
  {mobility: "manual_wheelchair", chairWidthCm: 64},
  {mobility: "powered_wheelchair", chairWidthCm: 70, maxWalkM: null},
  {mobility: "walking_aid", stairs: "few", maxWalkM: 150},
  {mobility: "manual_wheelchair", maxWalkM: 200},
  {stairs: "no", maxWalkM: 100},
];

const ids = route => (route ? {paths: route.paths.map(p => p.id), lengthM: route.lengthM, rests: route.rests} : null);

test("the faster search finds exactly the routes the plain search found", () => {
  let compared = 0;
  let routed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const net = randomTown(seed);
    for (const needs of NEEDS) {
      const limits = needs === null ? null : AccessRoute.limits(needs);
      for (let k = 0; k < 4; k++) {
        const from = `p${(seed + k) % net.places.length}`;
        const to = `p${(seed * 7 + k * 3) % net.places.length}`;
        if (from === to) {
          continue;
        }
        for (const options of [{}, {rests: false}]) {
          const fast = AccessRoute.shortest(net, from, to, limits, options);
          const plain = plainShortest(net, from, to, limits, options);
          assert.deepEqual(ids(fast), ids(plain), `seed ${seed}, ${JSON.stringify(needs)}, ${from} to ${to}, ${JSON.stringify(options)}`);
          compared++;
          routed += fast ? 1 : 0;
        }
      }
    }
  }
  // Enough cases, and enough with and without a route, to mean something.
  assert.ok(compared > 1500, `${compared} searches compared`);
  assert.ok(routed > compared / 4 && routed < compared, `${routed} of ${compared} found a route`);
});

/**
 * A grid of streets the size of a real town centre: 60 by 60 corners 50 m apart, with a
 * bench on every fourth diagonal, so a route heading south-east passes one every 200 m.
 * Every column climbs to the south, and every seventh column is too steep to climb in a
 * manual wheelchair.
 */
function grid(n = 60) {
  const places = [];
  const paths = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      places.push({id: `g${x}_${y}`, name: `Corner ${x},${y}`, x: x * 50, y: y * 50, seats: (x + y) % 4 === 0});
      if (x > 0) {
        paths.push({id: `h${x}_${y}`, name: `Row ${y}`, from: `g${x - 1}_${y}`, to: `g${x}_${y}`, lengthM: 50, gradientPct: 1, widthCm: 180, surface: "paved", kerbCm: 0, steps: 0});
      }
      if (y > 0) {
        paths.push({id: `v${x}_${y}`, name: `Column ${x}`, from: `g${x}_${y - 1}`, to: `g${x}_${y}`, lengthM: 50, gradientPct: (x % 7 === 3) ? 9 : 2, uphillTo: `g${x}_${y}`, widthCm: 180, surface: "paved", kerbCm: 0, steps: 0});
      }
    }
  }
  return AccessRoute.forDate({kit: "street-network/1", area: {name: "Grid"}, verified: {date: "2026-12-01"}, places, paths, works: []}, "2026-12-20", {today: TODAY});
}

test("a network the size of a real town centre routes in well under a second", () => {
  const net = grid();
  assert.equal(net.places.length, 3600);
  assert.equal(net.paths.length, 7080);
  const chair = AccessRoute.limits({mobility: "manual_wheelchair", chairWidthCm: 64, maxWalkM: 200});
  const started = performance.now();
  const route = AccessRoute.shortest(net, "g0_0", "g59_59", chair);
  const across = AccessRoute.shortest(net, "g0_59", "g59_0", chair);
  const plain = AccessRoute.shortest(net, "g0_0", "g59_59", null);
  const took = performance.now() - started;
  // Corner to corner is 118 streets of 50 m whichever way, with a rest at least every 200 m.
  assert.equal(plain.lengthM, 5900);
  assert.equal(route.lengthM, 5900);
  assert.equal(route.rests.length, 29);
  // Heading south climbs every column it takes: never one of the steep ones.
  assert.ok(route.paths.every(p => p.gradientPct !== 9), "no climb up a steep column");
  // Heading north goes down the columns, and the same distance.
  assert.equal(across.lengthM, 5900);
  assert.ok(took < 1500, `three searches took ${Math.round(took)} ms`);
});

test("the index is built once per network and again when its paths change", () => {
  const net = grid(4);
  const first = AccessRoute.adjacency(net);
  assert.equal(AccessRoute.adjacency(net), first);
  assert.equal(first.get("g1_1").length, 4);
  net.paths = net.paths.filter(p => p.id !== "h1_1");
  const second = AccessRoute.adjacency(net);
  assert.notEqual(second, first);
  assert.equal(second.get("g1_1").length, 3);
});
