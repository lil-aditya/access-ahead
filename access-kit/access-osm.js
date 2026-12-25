// Access Statement kit: access-osm.js
//
// Turn an OpenStreetMap export into a street network in the kit's format (street-network/1),
// so any town that is mapped can publish its paths for routing, not only a demo town.
// OpenStreetMap already records much of what a wheelchair user needs: which way a path
// slopes and how steeply (incline), its width, its surface, kerbs where it crosses a road,
// steps and whether they were counted, stiles and narrow gates, benches and bus stops. This
// module reads those tags, splits the paths where they meet, and reports what the map does
// not say yet, so a council knows what to survey next.
//
// It reads the .osm file that openstreetmap.org's Export button gives, or Overpass JSON,
// entirely on the device. It makes no network request. Map data from OpenStreetMap is
// © OpenStreetMap contributors, available under the Open Database Licence: a network made
// from it says so in verified.by.

import { AccessFacts } from "./access-facts.js";
import { AccessRoute } from "./access-route.js";

export class AccessOsm {
  /**
   * The kinds of way people walk or wheel along. Roads count because their pavements do;
   * cycleways and bridleways count only where the map says people on foot may use them.
   */
  static WALKABLE = ["footway", "pedestrian", "path", "steps", "living_street", "residential", "service",
    "unclassified", "tertiary", "tertiary_link", "secondary", "secondary_link", "primary", "primary_link",
    "track", "corridor", "crossing"];

  static FOOT_ONLY_IF_ALLOWED = ["cycleway", "bridleway"];

  /**
   * OpenStreetMap surfaces, in the kit's five words: smooth, paved, cobbles, gravel and grass,
   * where grass stands for any soft natural ground.
   */
  static SURFACES = {
    asphalt: "smooth", concrete: "smooth", "concrete:lanes": "smooth", metal: "smooth", tartan: "smooth", rubber: "smooth",
    paved: "paved", paving_stones: "paved", "concrete:plates": "paved", bricks: "paved", wood: "paved", chipseal: "paved",
    sett: "cobbles", cobblestone: "cobbles", unhewn_cobblestone: "cobbles", "cobblestone:flattened": "cobbles",
    gravel: "gravel", fine_gravel: "gravel", compacted: "gravel", pebblestone: "gravel", unpaved: "gravel", shells: "gravel",
    grass: "grass", grass_paver: "grass", ground: "grass", dirt: "grass", earth: "grass", mud: "grass", sand: "grass", woodchips: "grass",
  };

  /**
   * Kerb types, with the height counted for each when the map gives no height: a lowered
   * kerb as 2 cm, which most wheelchairs roll over, and a raised one as 10 cm. A rolled kerb,
   * or a kerb of no stated type, is not known.
   */
  static KERBS = {flush: 0, no: 0, lowered: 2, raised: 10};

  /**
   * Barriers on a path that a wheelchair may not pass: a stile is a step; the others are as
   * narrow as their maxwidth, or not known.
   */
  static NARROW_BARRIERS = ["kissing_gate", "turnstile", "full-height_turnstile", "cycle_barrier", "motorcycle_barrier"];

  /**
   * How far a bus stop, a venue and a bench may be from a path to belong to it, in metres.
   */
  static SNAP = {stop: 30, venue: 60, bench: 15};

  /**
   * Room left round the paths on the map, in metres.
   */
  static MARGIN_M = 40;

  /**
   * The largest file this module reads, in characters.
   */
  static MAX_TEXT = 30_000_000;

  /**
   * Read an export: OpenStreetMap XML (an .osm file) or Overpass JSON.
   *
   * :param text: The file's text.
   * :return: The elements: [{type: "node"|"way", id, lat, lon, nodes, tags, geometry}].
   * :raises Error: With a plain reason when it is neither, or too big.
   */
  static parse(text) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("The file is empty.");
    }
    if (text.length > AccessOsm.MAX_TEXT) {
      throw new Error("The file is too big to read here: export a smaller area, such as the town centre.");
    }
    const start = text.trimStart();
    if (start.startsWith("{")) {
      let data;
      try {
        data = JSON.parse(start);
      } catch (error) {
        throw new Error(`The file is not valid JSON: ${error.message}`);
      }
      if (!Array.isArray(data?.elements)) {
        throw new Error("The JSON has no elements: export it from Overpass with [out:json].");
      }
      return data.elements.filter(e => e && (e.type === "node" || e.type === "way"));
    }
    if (start.startsWith("<")) {
      return AccessOsm.parseXml(start);
    }
    throw new Error("This is not an OpenStreetMap export: use the .osm file from openstreetmap.org's Export, or Overpass JSON.");
  }

  /**
   * Read OpenStreetMap XML: nodes with their tags, and ways with their node references and
   * tags. Relations are left out.
   */
  static parseXml(text) {
    if (!/<osm[\s>]/.test(text)) {
      throw new Error("The XML is not an OpenStreetMap export: it has no <osm> element.");
    }
    const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, code) => {
      const named = {amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'"}[code.toLowerCase()];
      if (named) {
        return named;
      }
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    });
    const attrs = source => {
      const out = {};
      for (const m of source.matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        out[m[1]] = decode(m[2] ?? m[3]);
      }
      return out;
    };
    const elements = [];
    for (const m of text.matchAll(/<(node|way)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1\s*>)/g)) {
      const a = attrs(m[2]);
      const body = m[4] || "";
      const tags = {};
      for (const t of body.matchAll(/<tag\b([^>]*?)\/?>/g)) {
        const ta = attrs(t[1]);
        if (typeof ta.k === "string" && typeof ta.v === "string") {
          tags[ta.k] = ta.v;
        }
      }
      if (m[1] === "node") {
        elements.push({type: "node", id: Number(a.id), lat: Number(a.lat), lon: Number(a.lon), tags: tags});
      } else {
        const nodes = [...body.matchAll(/<nd\b([^>]*?)\/?>/g)].map(n => Number(attrs(n[1]).ref)).filter(Number.isFinite);
        elements.push({type: "way", id: Number(a.id), nodes: nodes, tags: tags});
      }
    }
    return elements;
  }

  /**
   * A length from a tag, in metres: "1.5", "1.5 m", "150 cm", "1,5", "5'", "5'6\"" or "4 ft".
   *
   * :return: Metres, or null when it cannot be read.
   */
  static metres(value) {
    if (typeof value !== "string") {
      return null;
    }
    const v = value.trim().toLowerCase().replace(",", ".");
    let m = v.match(/^(\d+(?:\.\d+)?)\s*(m|cm|mm|ft)?$/);
    if (m) {
      const per = {m: 1, cm: 0.01, mm: 0.001, ft: 0.3048};
      return Number(m[1]) * (m[2] ? per[m[2]] : 1);
    }
    m = v.match(/^(\d+)'\s*(?:(\d+(?:\.\d+)?)")?$/);
    if (m) {
      return Number(m[1]) * 0.3048 + Number(m[2] || 0) * 0.0254;
    }
    return null;
  }

  /**
   * A slope from an incline tag: "5%", "-5%", "5", "10°", "up" or "down".
   *
   * :return: {pct, sign}: the gradient in percent (null when not given) and +1 when it climbs
   *   in the way's direction, -1 when it falls, 0 when level or not known. Null for no tag.
   */
  static incline(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }
    const v = value.trim().toLowerCase();
    if (v === "up" || v === "down") {
      return {pct: null, sign: v === "up" ? 1 : -1};
    }
    const m = v.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(%|°|deg)?$/);
    if (!m) {
      return null;
    }
    let n = Number(m[1].replace(",", "."));
    if (m[2] === "°" || m[2] === "deg") {
      n = Math.tan(n * Math.PI / 180) * 100;
    }
    const pct = Math.round(Math.abs(n) * 10) / 10;
    return {pct: Math.min(pct, 100), sign: pct === 0 ? 0 : Math.sign(n)};
  }

  /**
   * The distance between two points on the Earth, in metres.
   */
  static distance(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /**
   * Say whether a way is one people walk or wheel along.
   */
  static walkable(tags) {
    const highway = tags.highway;
    const allowed = ["yes", "designated", "permissive"].includes(tags.foot);
    if (tags.area === "yes" || ["no", "private", "use_sidepath"].includes(tags.foot)) {
      return false;
    }
    if (["no", "private"].includes(tags.access) && !allowed) {
      return false;
    }
    return AccessOsm.WALKABLE.includes(highway) || (AccessOsm.FOOT_ONLY_IF_ALLOWED.includes(highway) && allowed);
  }

  /**
   * A path's name for directions, from its way: its own name, or what kind of path it is.
   */
  static wayName(tags) {
    if (tags.name) {
      return tags.name;
    }
    if (tags.highway === "steps") {
      return "Steps";
    }
    if (tags.footway === "sidewalk") {
      return "Pavement";
    }
    return {
      footway: "Footpath", path: "Path", pedestrian: "Pedestrian street", cycleway: "Cycle path", bridleway: "Bridleway",
      service: "Service road", track: "Track", corridor: "Corridor", living_street: "Shared street",
    }[tags.highway] || "Unnamed street";
  }

  /**
   * Whether a way is a crossing of a road.
   */
  static isCrossing(tags) {
    return tags.footway === "crossing" || tags.highway === "crossing" || tags.path === "crossing" || tags.cycleway === "crossing";
  }

  /**
   * A kerb node's height in centimetres, and whether it was estimated from the kerb type.
   *
   * :return: {cm, estimated}, with cm null when not known; or null when the node is no kerb.
   */
  static kerb(tags) {
    if (tags.barrier !== "kerb" && !tags.kerb && !tags["kerb:height"]) {
      return null;
    }
    const height = AccessOsm.metres(tags["kerb:height"]);
    if (height !== null) {
      return {cm: Math.round(height * 1000) / 10, estimated: false};
    }
    const cm = AccessOsm.KERBS[tags.kerb];
    return {cm: cm === undefined ? null : cm, estimated: cm !== undefined && cm > 0};
  }

  /**
   * The width of a way's walking surface, in centimetres: its own width for a footpath, its
   * pavement's for a road. Null when the map does not say.
   */
  static widthCm(tags) {
    const road = !["footway", "pedestrian", "path", "steps", "cycleway", "bridleway", "corridor", "track", "crossing"].includes(tags.highway);
    const keys = road
      ? ["sidewalk:both:width", "sidewalk:width", "footway:width"]
      : ["width", "est_width", "footway:width"];
    const sides = road ? ["sidewalk:left:width", "sidewalk:right:width"].map(k => AccessOsm.metres(tags[k])).filter(v => v !== null) : [];
    for (const key of keys) {
      const m = AccessOsm.metres(tags[key]);
      if (m !== null) {
        return Math.round(m * 100);
      }
    }
    // A road with its pavements given side by side: the narrower one counts.
    return sides.length ? Math.round(Math.min(...sides) * 100) : null;
  }

  /**
   * The surface of a way's walking surface: its pavement's for a road when given.
   */
  static surface(tags) {
    const value = tags["sidewalk:both:surface"] || tags["sidewalk:surface"] || tags["footway:surface"] || tags.surface;
    return AccessOsm.SURFACES[value] || null;
  }

  /**
   * The distance from a point to a polyline, in metres, on a flat map in metres.
   */
  static toLine(p, line) {
    let best = Infinity;
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const dx = bx - ax;
      const dy = by - ay;
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)));
    }
    return best;
  }

  /**
   * Make a street network from an export.
   *
   * :param text: The export's text: an .osm file or Overpass JSON.
   * :param options: name, the area's name; page, its public page; date, when the map was
   *   checked (default today); venues, {osm node id: venue network name} for the venues on
   *   the map, each the node of the venue or its entrance; by, who checked the map.
   * :return: {network, report}: the network, in the kit's format, and a report of what was
   *   read and what the map does not say yet.
   * :raises Error: With a plain reason, when the export cannot be used.
   */
  static toNetwork(text, options = {}) {
    const elements = AccessOsm.parse(text);
    const nodes = new Map();
    const ways = [];
    for (const e of elements) {
      if (e.type === "node" && Number.isFinite(e.lat) && Number.isFinite(e.lon)) {
        nodes.set(e.id, {id: e.id, lat: e.lat, lon: e.lon, tags: e.tags || {}});
      }
    }
    // Overpass "out geom" gives a way's points with it, for nodes the export left out.
    for (const e of elements) {
      if (e.type === "way" && Array.isArray(e.geometry) && Array.isArray(e.nodes)) {
        e.nodes.forEach((id, i) => {
          const g = e.geometry[i];
          if (!nodes.has(id) && g && Number.isFinite(g.lat) && Number.isFinite(g.lon)) {
            nodes.set(id, {id: id, lat: g.lat, lon: g.lon, tags: {}});
          }
        });
      }
    }
    const report = {places: 0, paths: 0, lengthM: 0, ways: 0, skipped: [], known: {}, next: []};
    for (const e of elements) {
      if (e.type !== "way" || !Array.isArray(e.nodes)) {
        continue;
      }
      const tags = e.tags || {};
      if (!tags.highway || !AccessOsm.walkable(tags)) {
        continue;
      }
      const refs = e.nodes.filter(id => nodes.has(id));
      if (refs.length < 2) {
        report.skipped.push(`way ${e.id}: its points are not in the export`);
        continue;
      }
      ways.push({id: e.id, nodes: refs, tags: tags});
    }
    if (!ways.length) {
      throw new Error("The export has no paths or streets people can walk or wheel along.");
    }
    report.ways = ways.length;

    // A flat map in metres, north up, with room round the paths.
    const used = [...new Set(ways.flatMap(w => w.nodes))].map(id => nodes.get(id));
    // Loops, not Math.max(...list): a town has more points than a call can take as arguments.
    let north = -Infinity;
    let south = Infinity;
    let west = Infinity;
    let east = -Infinity;
    for (const n of used) {
      north = Math.max(north, n.lat);
      south = Math.min(south, n.lat);
      west = Math.min(west, n.lon);
      east = Math.max(east, n.lon);
    }
    const mid = (north + south) / 2;
    const perLat = AccessOsm.distance({lat: mid - 0.5, lon: west}, {lat: mid + 0.5, lon: west});
    const perLon = AccessOsm.distance({lat: mid, lon: west - 0.5}, {lat: mid, lon: west + 0.5});
    const project = n => [
      Math.round(((n.lon - west) * perLon + AccessOsm.MARGIN_M) * 10) / 10,
      Math.round(((north - n.lat) * perLat + AccessOsm.MARGIN_M) * 10) / 10,
    ];
    const extent = Math.max((east - west) * perLon, (north - south) * perLat) + 2 * AccessOsm.MARGIN_M;
    if (extent > 10000) {
      throw new Error(`The area is ${Math.round(extent / 100) / 10} km across; export one under 10 km across, such as the town centre.`);
    }
    const xy = new Map(used.map(n => [n.id, project(n)]));

    // Points of interest that belong to the nearest point of a path: bus stops and venues.
    const onPaths = new Set(used.map(n => n.id));
    const nearest = (node, within) => {
      if (onPaths.has(node.id)) {
        return node.id;
      }
      const p = project(node);
      let best = null;
      for (const id of onPaths) {
        const q = xy.get(id);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d <= within && (!best || d < best.d)) {
          best = {id, d};
        }
      }
      return best ? best.id : null;
    };
    const poi = new Map();
    const venues = options.venues || {};
    for (const [osmId, venue] of Object.entries(venues)) {
      const node = nodes.get(Number(osmId));
      if (!node || typeof venue !== "string") {
        report.skipped.push(`venue ${venue}: node ${osmId} is not in the export`);
        continue;
      }
      const at = nearest(node, AccessOsm.SNAP.venue);
      if (at === null) {
        report.skipped.push(`venue ${venue}: node ${osmId} is more than ${AccessOsm.SNAP.venue} m from any path`);
        continue;
      }
      poi.set(at, {...poi.get(at), venue: venue, name: node.tags.name || poi.get(at)?.name || venue});
    }
    for (const node of nodes.values()) {
      const t = node.tags;
      const stop = t.highway === "bus_stop" || (t.public_transport === "platform" && t.bus === "yes");
      if (!stop) {
        continue;
      }
      const at = nearest(node, AccessOsm.SNAP.stop);
      if (at === null) {
        report.skipped.push(`bus stop ${t.name || node.id}: more than ${AccessOsm.SNAP.stop} m from any path`);
        continue;
      }
      const before = poi.get(at) || {};
      poi.set(at, {...before, stop: true, seats: before.seats || t.bench === "yes", name: before.name || t.name || "Bus stop"});
    }

    // Where the paths meet, end, or reach a stop or a venue, a place; in between, bends.
    const uses = new Map();
    const waysAt = new Map();
    for (const w of ways) {
      for (const id of w.nodes) {
        uses.set(id, (uses.get(id) || 0) + 1);
        const list = waysAt.get(id) || [];
        if (!list.includes(w)) {
          list.push(w);
        }
        waysAt.set(id, list);
      }
    }
    const isPlace = (w, i) => i === 0 || i === w.nodes.length - 1 || uses.get(w.nodes[i]) > 1 || poi.has(w.nodes[i]);
    const segments = [];
    for (const w of ways) {
      let start = 0;
      let index = 0;
      for (let i = 1; i < w.nodes.length; i++) {
        if (isPlace(w, i)) {
          const part = w.nodes.slice(start, i + 1);
          // A loop back to where it started joins nothing new, so it is no path to route on.
          if (part[0] !== part[part.length - 1]) {
            segments.push({way: w, nodes: part, index: index++});
          }
          start = i;
        }
      }
    }
    const placeIds = new Set(segments.flatMap(s => [s.nodes[0], s.nodes[s.nodes.length - 1]]));
    const crossingAt = new Map();
    for (const s of segments) {
      if (AccessOsm.isCrossing(s.way.tags)) {
        for (const id of [s.nodes[0], s.nodes[s.nodes.length - 1]]) {
          crossingAt.set(id, true);
        }
      }
    }

    // Benches near a path give it seats.
    const benches = [...nodes.values()].filter(n => n.tags.amenity === "bench" || n.tags.leisure === "picnic_table").map(project);

    const paths = [];
    for (const s of segments) {
      const t = s.way.tags;
      const line = s.nodes.map(id => xy.get(id));
      let lengthM = 0;
      for (let i = 1; i < s.nodes.length; i++) {
        lengthM += AccessOsm.distance(nodes.get(s.nodes[i - 1]), nodes.get(s.nodes[i]));
      }
      const from = `n${s.nodes[0]}`;
      const to = `n${s.nodes[s.nodes.length - 1]}`;
      const notes = [];
      const crossing = AccessOsm.isCrossing(t);
      // Kerbs: those inside the stretch, and those at its ends when it is a crossing or no
      // crossing meets there (a kerb where a crossing meets a pavement is on the crossing).
      const kerbs = [];
      s.nodes.forEach((id, i) => {
        const k = AccessOsm.kerb(nodes.get(id).tags);
        const end = i === 0 || i === s.nodes.length - 1;
        if (k && (!end || crossing || !crossingAt.get(id))) {
          kerbs.push(k);
        }
      });
      let kerbCm = 0;
      if (kerbs.some(k => k.cm === null)) {
        kerbCm = null;
      } else if (kerbs.length) {
        kerbCm = Math.max(...kerbs.map(k => k.cm));
        if (kerbs.some(k => k.estimated && k.cm === kerbCm)) {
          notes.push(`kerb height estimated from its type (${kerbCm} cm)`);
        }
      } else if (crossing) {
        kerbCm = null;
      }
      // Steps, stiles and narrow gates.
      let steps = 0;
      let flight = false;
      if (t.highway === "steps") {
        const count = Number.parseInt(t.step_count, 10);
        if (Number.isFinite(count) && count >= 0) {
          steps = count;
        } else {
          steps = null;
          flight = true;
        }
      }
      let widthCm = AccessOsm.widthCm(t);
      for (const id of s.nodes) {
        const n = nodes.get(id).tags;
        if (n.barrier === "stile") {
          steps = null;
          flight = true;
          notes.push("a stile");
        } else if (AccessOsm.NARROW_BARRIERS.includes(n.barrier)) {
          const gap = AccessOsm.metres(n.maxwidth) ?? AccessOsm.metres(n.width);
          widthCm = gap === null ? null : Math.min(widthCm ?? Infinity, Math.round(gap * 100));
          notes.push(`a ${n.barrier.replace(/_/g, " ")}`);
        }
      }
      if (t.wheelchair === "no") {
        notes.push("marked on the map as not usable in a wheelchair");
      } else if (t.wheelchair === "limited") {
        notes.push("marked on the map as partly usable in a wheelchair");
      }
      const slope = AccessOsm.incline(t.incline);
      // A crossing of a named road says which road.
      let name = AccessOsm.wayName(t);
      if (crossing && !t.name) {
        const road = s.nodes.flatMap(id => waysAt.get(id) || []).find(w => w !== s.way && !AccessOsm.isCrossing(w.tags) && w.tags.name);
        name = road ? `Crossing of ${road.tags.name}` : "Crossing";
      }
      // Only benches inside the stretch's box, widened by the reach, need measuring.
      const reach = AccessOsm.SNAP.bench;
      const box = [Math.min(...line.map(p => p[0])) - reach, Math.min(...line.map(p => p[1])) - reach,
        Math.max(...line.map(p => p[0])) + reach, Math.max(...line.map(p => p[1])) + reach];
      const seated = benches.some(b => b[0] >= box[0] && b[1] >= box[1] && b[0] <= box[2] && b[1] <= box[3] && AccessOsm.toLine(b, line) <= reach);
      const path = {
        id: `w${s.way.id}-${s.index}`,
        name: name,
        from: from,
        to: to,
        lengthM: Math.max(1, Math.round(lengthM)),
        gradientPct: slope ? slope.pct : null,
        widthCm: widthCm,
        surface: AccessOsm.surface(t),
        kerbCm: kerbCm,
        steps: steps,
      };
      if (slope && slope.sign !== 0) {
        // The way's own direction runs from its first point to its last, as this stretch does.
        path.uphillTo = slope.sign > 0 ? to : from;
      }
      if (flight) {
        path.flight = true;
      }
      if (seated) {
        path.seats = true;
      }
      if (line.length > 2) {
        path.shape = line.slice(1, -1);
      }
      if (notes.length) {
        path.note = [...new Set(notes)].join("; ").replace(/^./, c => c.toUpperCase());
      }
      paths.push(path);
    }

    // Each place is named after what is there, or the streets that meet there.
    const names = new Map();
    for (const w of ways) {
      if (!w.tags.name) {
        continue;
      }
      for (const id of w.nodes) {
        const list = names.get(id) || [];
        if (!list.includes(w.tags.name)) {
          list.push(w.tags.name);
        }
        names.set(id, list);
      }
    }
    // A street's end is its foot or its top when the map says which way it climbs.
    const kindOf = w => (AccessOsm.isCrossing(w.tags) ? "the crossing" : w.tags.highway === "steps" ? "the steps"
      : w.tags.footway === "sidewalk" ? "the pavement" : ["footway", "path"].includes(w.tags.highway) ? "the footpath" : "a junction");
    const label = id => {
      const streets = names.get(id) || [];
      if (streets.length > 1) {
        return `${streets[0]} and ${streets[1]}`;
      }
      if (!streets.length) {
        return "Path junction";
      }
      const street = streets[0];
      const here = waysAt.get(id) || [];
      const named = here.filter(w => w.tags.name === street);
      const endOf = named.filter(w => w.nodes[0] === id || w.nodes[w.nodes.length - 1] === id);
      const through = named.some(w => w.nodes.indexOf(id) > 0 && w.nodes.indexOf(id) < w.nodes.length - 1);
      if (!through && endOf.length === 1) {
        const w = endOf[0];
        const slope = AccessOsm.incline(w.tags.incline);
        if (slope && slope.sign !== 0) {
          // Climbing along the way's direction, its last point is the top.
          const atFirst = w.nodes[0] === id;
          return (slope.sign > 0) !== atFirst ? `Top of ${street}` : `Foot of ${street}`;
        }
        return `End of ${street}`;
      }
      // Part way along: name it after what joins it there, so it never reads as the street.
      const other = here.find(w => !w.tags.name);
      return other ? `${street}, at ${kindOf(other)}` : `${street}, part way along`;
    };
    const places = [...placeIds].map(id => {
      const n = nodes.get(id);
      const [x, y] = xy.get(id);
      const here = poi.get(id) || {};
      const place = {
        id: `n${id}`,
        name: here.name || n.tags.name || label(id),
        x: x,
        y: y,
      };
      if (here.venue) {
        place.venue = here.venue;
      }
      if (here.stop) {
        place.stop = true;
      }
      if (here.seats || n.tags.amenity === "bench") {
        place.seats = true;
      }
      return place;
    });
    if (places.length > AccessRoute.MAX.places || paths.length > AccessRoute.MAX.paths) {
      throw new Error(`The area has ${places.length} places and ${paths.length} paths; the kit takes up to ${AccessRoute.MAX.places} and ${AccessRoute.MAX.paths}. Export a smaller area.`);
    }

    const date = AccessFacts.parseDate(options.date) ? options.date : AccessFacts.todayIso();
    const network = {
      kit: AccessRoute.KIT,
      area: {name: String(options.name || "Imported area"), ...(options.page ? {page: String(options.page)} : {}), fictional: options.fictional === true},
      verified: {
        date: date,
        by: `${options.by ? `${options.by}, from ` : ""}OpenStreetMap: © OpenStreetMap contributors, Open Database Licence. Imported with the Access Statement kit.`,
      },
      places: places,
      paths: paths,
      works: [],
    };

    // What the map says, and what to survey next.
    const share = (n, of) => (of ? Math.round(n * 100 / of) : 100);
    const crossings = paths.filter(p => /^Crossing/.test(p.name));
    const flights = paths.filter(p => p.flight);
    const counts = {
      gradientPct: paths.filter(p => p.gradientPct !== null).length,
      widthCm: paths.filter(p => p.widthCm !== null).length,
      surface: paths.filter(p => p.surface !== null).length,
      kerbCm: crossings.filter(p => p.kerbCm !== null).length,
    };
    report.places = places.length;
    report.paths = paths.length;
    report.lengthM = paths.reduce((n, p) => n + p.lengthM, 0);
    report.crossings = crossings.length;
    report.flights = flights.length;
    report.known = {
      gradientPct: share(counts.gradientPct, paths.length),
      widthCm: share(counts.widthCm, paths.length),
      surface: share(counts.surface, paths.length),
      kerbCm: share(counts.kerbCm, crossings.length),
    };
    const todo = [
      {missing: paths.length - counts.widthCm, text: n => `Measure the width of ${n} path${n === 1 ? "" : "s"}`},
      {missing: paths.length - counts.gradientPct, text: n => `Measure the slope of ${n} path${n === 1 ? "" : "s"}, and which way each climbs`},
      {missing: crossings.length - counts.kerbCm, text: n => `Check the kerbs at ${n} crossing${n === 1 ? "" : "s"}`},
      {missing: paths.length - counts.surface, text: n => `Note the surface of ${n} path${n === 1 ? "" : "s"}`},
      {missing: flights.length, text: n => `Count the steps on ${n} flight${n === 1 ? "" : "s"}`},
    ];
    report.next = todo.filter(x => x.missing > 0).sort((a, b) => b.missing - a.missing).map(x => x.text(x.missing));
    return {network, report};
  }
}
