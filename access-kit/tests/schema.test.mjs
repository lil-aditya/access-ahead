// The kit's two published formats: their schemas parse, and the checker the tests use
// catches what it should. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "./schema-lite.mjs";

const load = name => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));
const STATEMENT = load("access-statement.schema.json");
const STREETS = load("street-network.schema.json");

test("both schemas name their format and describe it", () => {
  assert.equal(STATEMENT.properties.kit.const, "access-statement/1");
  assert.equal(STREETS.properties.kit.const, "street-network/1");
  for (const schema of [STATEMENT, STREETS]) {
    assert.match(schema.$id, /^urn:access-statement-kit:/);
    assert.ok(schema.title && schema.description);
  }
});

test("a small statement and a small network fit; broken ones are caught with where and why", () => {
  const statement = {kit: "access-statement/1", venue: {name: "Café"}, verified: {date: "2026-12-01"},
    opening: [{days: ["Sat"], from: "09:00", to: "17:00"}], entrance: {stepFree: true, doorWidthCm: 85}};
  assert.deepEqual(validate(STATEMENT, statement), []);
  const broken = validate(STATEMENT, {...statement, kit: "other", venue: {}, opening: [{days: ["Someday"], from: "9am", to: "17:00"}]});
  assert.ok(broken.some(e => e.startsWith("$.kit")));
  assert.ok(broken.some(e => e.includes("$.venue: name is required")));
  assert.ok(broken.some(e => e.startsWith("$.opening[0].days[0]")));
  assert.ok(broken.some(e => e.startsWith("$.opening[0].from")));
  const net = {kit: "street-network/1", area: {name: "Town"}, verified: {date: "2026-12-01"},
    places: [{id: "a", name: "A", x: 0, y: 0}, {id: "b", name: "B", x: 10, y: 0}],
    paths: [{id: "ab", name: "Road", from: "a", to: "b", lengthM: 100, gradientPct: 2, widthCm: 150, surface: "smooth", kerbCm: 0, steps: 0}],
    works: [{path: "ab", from: "2026-12-20", to: "2026-12-21", change: {closed: true}, text: "Parade"}]};
  assert.deepEqual(validate(STREETS, net), []);
  const bad = validate(STREETS, {...net, paths: [{...net.paths[0], surface: "lava", steps: 1.5}], works: [{...net.works[0], change: {colour: "red"}}]});
  assert.ok(bad.some(e => e.startsWith("$.paths[0].surface")));
  assert.ok(bad.some(e => e.startsWith("$.paths[0].steps")));
  assert.ok(bad.some(e => e.includes("colour is not allowed")));
});

test("a network with a flight of steps and a curved path fits; a bad shape is caught", () => {
  const net = {kit: "street-network/1", area: {name: "Town"}, verified: {date: "2026-12-01"},
    places: [{id: "a", name: "A", x: 0, y: 0}, {id: "b", name: "B", x: 10, y: 0}],
    paths: [
      {id: "ab", name: "Crescent", from: "a", to: "b", lengthM: 40, shape: [[3, 4], [7, 4]]},
      {id: "ba", name: "Steps", from: "b", to: "a", lengthM: 12, flight: true},
    ]};
  assert.deepEqual(validate(STREETS, net), []);
  const bad = validate(STREETS, {...net, paths: [{...net.paths[0], shape: [[3], [7, 4, 1], [-1, 2]]}, {...net.paths[1], flight: "yes"}]});
  assert.ok(bad.some(e => e.startsWith("$.paths[0].shape[0]: fewer than 2")), bad.join("\n"));
  assert.ok(bad.some(e => e.startsWith("$.paths[0].shape[1]: more than 2")), bad.join("\n"));
  assert.ok(bad.some(e => e.startsWith("$.paths[0].shape[2][0]: below 0")), bad.join("\n"));
  assert.ok(bad.some(e => e.startsWith("$.paths[1].flight")), bad.join("\n"));
});
