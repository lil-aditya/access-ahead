// Unit tests for the OpenStreetMap importer. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AccessOsm } from "../access-osm.js";
import { AccessRoute } from "../access-route.js";
import { validate } from "./schema-lite.mjs";

const SAMPLE = readFileSync(new URL("../examples/harbour-sample.osm", import.meta.url), "utf8");
const SCHEMA = JSON.parse(readFileSync(new URL("../street-network.schema.json", import.meta.url), "utf8"));
const TODAY = "2026-12-14";
const OPTIONS = {name: "Harbour sample", date: "2026-12-01", fictional: true, venues: {101: "sample_cafe", 102: "sample_gallery"}};

const imported = () => AccessOsm.toNetwork(SAMPLE, OPTIONS);
const path = (net, name) => net.paths.filter(p => p.name === name);
const place = (net, id) => net.places.find(p => p.id === id);

test("tags are read as people write them: lengths in any unit, slopes with a direction", () => {
  assert.equal(AccessOsm.metres("1.5"), 1.5);
  assert.equal(AccessOsm.metres("1,2 m"), 1.2);
  assert.equal(AccessOsm.metres("150 cm"), 1.5);
  assert.equal(Math.round(AccessOsm.metres("5'6\"") * 100), 168);
  assert.equal(Math.round(AccessOsm.metres("4 ft") * 100), 122);
  assert.equal(AccessOsm.metres("wide"), null);
  assert.deepEqual(AccessOsm.incline("5%"), {pct: 5, sign: 1});
  assert.deepEqual(AccessOsm.incline("-7.5%"), {pct: 7.5, sign: -1});
  assert.deepEqual(AccessOsm.incline("up"), {pct: null, sign: 1});
  assert.deepEqual(AccessOsm.incline("down"), {pct: null, sign: -1});
  assert.deepEqual(AccessOsm.incline("0"), {pct: 0, sign: 0});
  assert.equal(AccessOsm.incline("5°").pct, 8.7);
  assert.equal(AccessOsm.incline("steep"), null);
  assert.deepEqual(AccessOsm.kerb({barrier: "kerb", kerb: "lowered"}), {cm: 2, estimated: true});
  assert.deepEqual(AccessOsm.kerb({barrier: "kerb", "kerb:height": "3 cm"}), {cm: 3, estimated: false});
  assert.deepEqual(AccessOsm.kerb({barrier: "kerb", kerb: "rolled"}), {cm: null, estimated: false});
  assert.equal(AccessOsm.kerb({highway: "crossing"}), null);
});

test("an .osm file is read: nodes, ways, tags and entities, not relations", () => {
  const elements = AccessOsm.parse(SAMPLE);
  assert.equal(elements.filter(e => e.type === "way").length, 10);
  assert.equal(elements.find(e => e.id === 101).tags.name, "Saltwater Café");
  assert.deepEqual(elements.find(e => e.type === "way" && e.id === 1005).nodes, [5, 11, 4]);
  const tricky = AccessOsm.parse(`<osm><node id='1' lat='1' lon='2'><tag k='name' v='Fish &amp; Chips &#233;'/></node><relation id="5"><member type="way" ref="1"/></relation></osm>`);
  assert.equal(tricky.length, 1);
  assert.equal(tricky[0].tags.name, "Fish & Chips é");
});

test("the sample becomes a network in the kit's format, with every tag it has", () => {
  const {network: net} = imported();
  assert.deepEqual(validate(SCHEMA, net), [], "it fits the street network schema");
  assert.equal(net.kit, "street-network/1");
  assert.match(net.verified.by, /© OpenStreetMap contributors, Open Database Licence/);
  assert.equal(net.area.fictional, true);
  // Venues and the bus stop belong to the nearest point of a path, and name it.
  assert.deepEqual(place(net, "n1"), {...place(net, "n1"), name: "Saltwater Café", venue: "sample_cafe"});
  assert.equal(place(net, "n6").venue, "sample_gallery");
  assert.deepEqual([place(net, "n3").name, place(net, "n3").stop, place(net, "n3").seats], ["Harbour Street stop", true, true]);
  // Where streets meet, the place is named after them; a street's end is its foot or top
  // when the map says which way it climbs; part way along, after what joins it.
  assert.equal(place(net, "n4").name, "Chapel Lane and Upper Walk");
  assert.equal(place(net, "n8").name, "Foot of Chapel Lane");
  assert.equal(place(net, "n9").name, "Foot of Hill Road");
  assert.equal(place(net, "n13").name, "Foot of Slipway Steps");
  assert.equal(place(net, "n2").name, "Harbour Street, at the crossing");
  // A private path is left out.
  assert.equal(path(net, "Vicarage Path").length, 0);
  assert.equal(place(net, "n12"), undefined);
  // Harbour Street is split where the crossing meets it.
  assert.deepEqual(path(net, "Harbour Street").map(p => [p.from, p.to, p.widthCm, p.surface]), [["n1", "n2", 180, "smooth"], ["n2", "n3", 180, "smooth"]]);
  const [chapel] = path(net, "Chapel Lane");
  assert.deepEqual([chapel.gradientPct, chapel.uphillTo, chapel.widthCm, chapel.surface, chapel.seats], [4, "n4", 120, "paved", true]);
  // Steps: uncounted ones are a flight, counted ones have their number; both know which way is up.
  const [church] = path(net, "Church Steps");
  assert.deepEqual([church.steps, church.flight, church.uphillTo, church.gradientPct], [null, true, "n5", null]);
  const [slipway] = path(net, "Slipway Steps");
  assert.deepEqual([slipway.steps, slipway.flight, slipway.uphillTo], [3, undefined, "n3"]);
  // Kerbs belong to the crossings they are on, not to the pavements beyond.
  const [toChapel] = path(net, "Crossing of Harbour Street").filter(p => p.to === "n8");
  assert.equal(toChapel.kerbCm, 2);
  assert.match(toChapel.note, /Kerb height estimated from its type \(2 cm\)/);
  assert.equal(path(net, "Crossing of Harbour Street").find(p => p.to === "n9").kerbCm, 12);
  const [hill] = path(net, "Hill Road");
  assert.deepEqual([hill.kerbCm, hill.gradientPct, hill.uphillTo], [0, 10, "n6"]);
  // A bend in a path is kept as its shape, in metres on a map with north up.
  const [upper] = path(net, "Upper Walk");
  assert.equal(upper.shape.length, 1);
  assert.ok(upper.shape[0][0] > place(net, "n5").x && upper.shape[0][1] < place(net, "n5").y, "the bend is north-east of the steps' top");
  // Lengths are measured on the Earth: Harbour Street's first stretch is about 100 m.
  assert.ok(Math.abs(path(net, "Harbour Street")[0].lengthM - 100) <= 1, String(path(net, "Harbour Street")[0].lengthM));
});

test("the report says what the map gives and what to survey next", () => {
  const {report} = imported();
  assert.equal(report.paths, 10);
  assert.equal(report.crossings, 2);
  assert.equal(report.flights, 1);
  assert.deepEqual(report.known, {gradientPct: 80, widthCm: 90, surface: 100, kerbCm: 100});
  assert.deepEqual(report.next, [
    "Measure the slope of 2 paths, and which way each climbs",
    "Measure the width of 1 path",
    "Count the steps on 1 flight",
  ]);
});

test("the kit routes on an imported town as on its own", () => {
  const net = AccessRoute.forDate(imported().network, "2026-12-20", {today: TODAY});
  const names = leg => leg.steps.map(s => s.name);
  // A manual wheelchair keeps off the steps and the raised kerb at Hill Road: up Chapel Lane.
  const chair = AccessRoute.leg({mobility: "manual_wheelchair", chairWidthCm: 64}, net, "n1", "n6");
  assert.deepEqual(names(chair), ["Harbour Street", "Crossing of Harbour Street", "Chapel Lane", "Gallery Lane"]);
  assert.equal(chair.verdict, "partial", "Gallery Lane is cobbled");
  assert.deepEqual(chair.steps.map(s => s.heading || s.turn), ["east", "left", "straight", "right"]);
  assert.match(chair.steps[0].text, /^Go east along Harbour Street for 100 m to Harbour Street, at the crossing:/);
  assert.match(chair.steps[1].text, /^Then turn left along Crossing of Harbour Street for 3 m to Foot of Chapel Lane: .*a kerb of 2 cm/);
  // A powered wheelchair could climb Hill Road, but not its 12 cm kerb.
  const powered = AccessRoute.leg({mobility: "powered_wheelchair", chairWidthCm: 68}, net, "n1", "n6");
  assert.ok(!names(powered).includes("Hill Road"));
  // Someone for whom steps are no matter takes Church Steps, the shortest way.
  const walker = AccessRoute.leg({}, net, "n1", "n6");
  assert.equal(names(walker)[0], "Church Steps");
  // Someone who manages a few steps is told the steps were not counted.
  const few = AccessRoute.leg({mobility: "walking_aid", stairs: "few"}, net, "n1", "n6");
  assert.equal(few.verdict, "unknown");
  assert.match(few.ask, /how many steps Church Steps has/);
});

test("Overpass JSON gives the same network as the .osm file, and ways with their geometry work alone", () => {
  const elements = AccessOsm.parse(SAMPLE);
  assert.deepEqual(AccessOsm.toNetwork(JSON.stringify({elements}), OPTIONS), imported());
  // Overpass "out geom" can give ways with their points and no nodes: paths, but no venues.
  const geom = elements.filter(e => e.type === "way").map(w => ({
    ...w, geometry: w.nodes.map(id => elements.find(e => e.type === "node" && e.id === id)).map(n => ({lat: n.lat, lon: n.lon})),
  }));
  const bare = AccessOsm.toNetwork(JSON.stringify({elements: geom}), OPTIONS);
  assert.equal(bare.network.paths.length, 10);
  assert.ok(bare.report.skipped.some(s => /venue sample_cafe: node 101 is not in the export/.test(s)));
});

test("stiles and narrow gates are what a wheelchair user needs to know about", () => {
  const xml = width => `<osm>
    <node id="1" lat="0" lon="0"/><node id="2" lat="0" lon="0.001"/><node id="3" lat="0" lon="0.002"/>
    <node id="10" lat="0" lon="0.0005"><tag k="barrier" v="stile"/></node>
    <node id="20" lat="0" lon="0.0015"><tag k="barrier" v="kissing_gate"/>${width}</node>
    <way id="1"><nd ref="1"/><nd ref="10"/><nd ref="2"/><tag k="highway" v="path"/><tag k="name" v="Field Path"/><tag k="width" v="2"/></way>
    <way id="2"><nd ref="2"/><nd ref="20"/><nd ref="3"/><tag k="highway" v="path"/><tag k="name" v="Park Path"/><tag k="width" v="2"/></way>
  </osm>`;
  const narrow = AccessOsm.toNetwork(xml(`<tag k="maxwidth" v="0.9"/>`)).network;
  const [field] = path(narrow, "Field Path");
  assert.deepEqual([field.flight, field.steps, field.note], [true, null, "A stile"]);
  assert.equal(path(narrow, "Park Path")[0].widthCm, 90);
  const unknown = AccessOsm.toNetwork(xml("")).network;
  assert.deepEqual([path(unknown, "Park Path")[0].widthCm, path(unknown, "Park Path")[0].note], [null, "A kissing gate"]);
});

test("an export that cannot be used is refused with the reason", () => {
  assert.throws(() => AccessOsm.toNetwork(""), /The file is empty/);
  assert.throws(() => AccessOsm.toNetwork("hello"), /not an OpenStreetMap export/);
  assert.throws(() => AccessOsm.toNetwork("<html></html>"), /no <osm> element/);
  assert.throws(() => AccessOsm.toNetwork("{\"version\": 0.6}"), /no elements/);
  assert.throws(() => AccessOsm.toNetwork("<osm><node id='1' lat='0' lon='0'/></osm>"), /no paths or streets/);
  const far = `<osm><node id="1" lat="50" lon="0"/><node id="2" lat="50.2" lon="0"/>
    <way id="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="footway"/></way></osm>`;
  assert.throws(() => AccessOsm.toNetwork(far), /km across; export one under 10 km across/);
});

test("the command-line tool reads its options and reports in plain words", async () => {
  const {readArgs, describe} = await import("../tools/osm-import.mjs");
  const args = readArgs(["town.osm", "--name", "Town centre", "--venue", "123=saltgrass_cafe", "--out", "net.json"]);
  assert.deepEqual(args, {file: "town.osm", out: "net.json", options: {name: "Town centre", venues: {123: "saltgrass_cafe"}}});
  assert.throws(() => readArgs(["town.osm", "--venue", "cafe"]), /NODEID=network_name/);
  assert.throws(() => readArgs([]), /Usage:/);
  const text = describe(imported().report);
  assert.match(text, /Read 9 ways: 9 places and 10 paths, 0\.7 km in all\./);
  assert.match(text, /To survey next:\n  - Measure the slope of 2 paths/);
});
