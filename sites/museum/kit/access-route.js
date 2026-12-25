// Access Statement kit: access-route.js
//
// The journey between venues, checked on the visitor's device. A town (or any area)
// publishes its street network as public data: places, and the paths between them with
// their measured length, gradient, width, surface, highest kerb and steps, plus dated works,
// such as a pavement narrowed for cable work. A planning page fetches the network for a
// date and finds, in code, the best route each visitor can actually use. Their needs never
// go to the town: the town publishes facts, the route is worked out here.

import { AccessFacts } from "./access-facts.js";
import { AccessMatch } from "./access-match.js";

/**
 * A binary min-heap of search labels, ordered by cost and then by the order they were
 * added, so labels of equal cost come out first in, first out. Each push and pop takes
 * O(log n), where a scan of every open label took O(n).
 */
class LabelQueue {
  constructor() {
    this.items = [];
    this.added = 0;
  }

  get size() {
    return this.items.length;
  }

  static before(a, b) {
    return a.cost < b.cost || (a.cost === b.cost && a.seq < b.seq);
  }

  push(label) {
    const items = this.items;
    label.seq = this.added++;
    items.push(label);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!LabelQueue.before(items[i], items[parent])) {
        break;
      }
      [items[i], items[parent]] = [items[parent], items[i]];
      i = parent;
    }
  }

  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let least = i;
        if (left < items.length && LabelQueue.before(items[left], items[least])) {
          least = left;
        }
        if (right < items.length && LabelQueue.before(items[right], items[least])) {
          least = right;
        }
        if (least === i) {
          break;
        }
        [items[i], items[least]] = [items[least], items[i]];
        i = least;
      }
    }
    return top;
  }
}

export class AccessRoute {
  /**
   * The format name every street network carries.
   */
  static KIT = "street-network/1";

  /**
   * Path surfaces, from smooth to rough.
   */
  static SURFACES = ["smooth", "paved", "cobbles", "gravel", "grass"];

  /**
   * What a dated work can change on a path.
   */
  static WORK_FIELDS = ["closed", "widthCm", "kerbCm", "surface", "steps"];

  /**
   * Typical speeds in metres per minute, for journey times.
   */
  static SPEED = {none: 75, walking_aid: 45, manual_wheelchair: 50, powered_wheelchair: 70, scooter: 90};

  /**
   * A route this much longer than the direct way counts as a detour worth naming.
   */
  static DETOUR_RATIO = 1.15;

  /**
   * Going down, a slope is usable up to this many times the steepest the visitor can climb:
   * it takes less effort, but brakes and control still have a limit.
   */
  static DOWNHILL_FACTOR = 1.5;

  /**
   * Minutes a rest on a route adds to its journey time.
   */
  static REST_MINUTES = 5;

  /**
   * Work out the street network for one date: works active that day change their paths.
   *
   * :param network: The published network.
   * :param date: The ISO date.
   * :param options: today, the visitor's ISO date.
   * :return: The network for the date, or {ok: false, reason}.
   */
  static forDate(network, date, options = {}) {
    const today = options.today || AccessFacts.todayIso();
    if (!AccessFacts.parseDate(date)) {
      return {ok: false, reason: `"${date}" is not a date. Use the form YYYY-MM-DD, such as ${today}.`};
    }
    const ahead = AccessFacts.daysBetween(today, date);
    if (ahead < 0 || ahead > AccessFacts.MAX_DAYS_AHEAD) {
      return {ok: false, reason: `Street facts are given from today to ${AccessFacts.MAX_DAYS_AHEAD} days ahead.`};
    }
    const n = network || {};
    const works = (n.works || []).filter(w => AccessFacts.parseDate(w.from) && AccessFacts.parseDate(w.to) && w.from <= date && date <= w.to);
    const paths = (n.paths || []).map(p => {
      const path = {
        id: String(p.id), name: String(p.name || p.id), from: String(p.from), to: String(p.to),
        lengthM: AccessFacts.known(p.lengthM), gradientPct: AccessFacts.known(p.gradientPct),
        widthCm: AccessFacts.known(p.widthCm), surface: AccessFacts.known(p.surface),
        kerbCm: AccessFacts.known(p.kerbCm), steps: AccessFacts.known(p.steps),
        seats: p.seats === true, note: AccessFacts.known(p.note), closed: false, works: [],
        // A flight of steps whose steps were not counted: steps stays null, but it has some.
        flight: p.flight === true,
        // The points the path bends through between its two places, for maps and turns.
        shape: AccessRoute.points(p.shape),
        // The end the path climbs towards, when the survey says; null when it does not.
        uphillTo: typeof p.uphillTo === "string" && (p.uphillTo === p.from || p.uphillTo === p.to) ? p.uphillTo : null,
        // Optional label position for maps.
        lx: Number.isFinite(p.lx) ? p.lx : null, ly: Number.isFinite(p.ly) ? p.ly : null,
      };
      for (const w of works.filter(x => x.path === p.id)) {
        for (const field of AccessRoute.WORK_FIELDS) {
          if (w.change && Object.hasOwn(w.change, field)) {
            path[field] = w.change[field];
          }
        }
        path.works.push(`${w.text} (until ${AccessFacts.dateText(w.to)})`);
      }
      return path;
    });
    return {
      kit: AccessRoute.KIT,
      area: {name: AccessFacts.known(n.area?.name), page: AccessFacts.known(n.area?.page), fictional: n.area?.fictional === true},
      date: date,
      dateText: AccessFacts.dateText(date),
      today: today,
      verified: {date: AccessFacts.known(n.verified?.date), by: AccessFacts.known(n.verified?.by)},
      places: (n.places || []).map(p => ({
        id: String(p.id), name: String(p.name || p.id), x: Number(p.x) || 0, y: Number(p.y) || 0,
        venue: AccessFacts.known(p.venue), stop: p.stop === true, seats: p.seats === true,
        lx: Number.isFinite(p.lx) ? p.lx : null, ly: Number.isFinite(p.ly) ? p.ly : null,
      })),
      paths: paths,
      works: works.map(w => ({path: w.path, text: String(w.text || ""), from: w.from, to: w.to, untilText: AccessFacts.dateText(w.to)})),
    };
  }

  /**
   * The most places, paths and dated works a network may have: enough for a real town
   * centre, and a bound on what another site can make a page work through.
   */
  static MAX = {places: 10000, paths: 20000, works: 200, shapePoints: 200};

  /**
   * Read a path's shape: the [x, y] points it bends through, in order from its from end.
   *
   * :param raw: The shape as given.
   * :return: A list of [x, y] pairs inside the map's range; empty when there is none.
   */
  static points(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    const inRange = v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10000;
    return raw.slice(0, AccessRoute.MAX.shapePoints)
      .filter(pt => Array.isArray(pt) && inRange(pt[0]) && inRange(pt[1]))
      .map(pt => [pt[0], pt[1]]);
  }

  /**
   * Work out the clean street network for a date from a town's whole survey, as
   * get_street_survey returns it.
   *
   * :param payload: {kit, survey}.
   * :param date: The ISO date.
   * :param options: today, the visitor's ISO date.
   * :return: A sanitized network, or {ok: false, reason}.
   * :raises Error: When the payload is not a street survey of this kit.
   */
  static fromSurvey(payload, date, options = {}) {
    if (!payload || payload.kit !== AccessRoute.KIT || !payload.survey || typeof payload.survey !== "object") {
      throw new Error("Not a street survey from the Access Statement kit.");
    }
    const net = AccessRoute.forDate(payload.survey, date, options);
    return net.ok === false ? net : AccessRoute.sanitize(net);
  }

  /**
   * Rebuild a street network received from another origin, keeping only known fields with
   * the right types.
   *
   * :param raw: The network for a date, as received.
   * :return: A clean network.
   * :raises Error: When it is not a street network of this kit.
   */
  static sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.kit !== AccessRoute.KIT || !AccessFacts.parseDate(raw.date)) {
      throw new Error("Not a street network from the Access Statement kit.");
    }
    const text = (v, max = 200) => (typeof v === "string" ? v.slice(0, max) : null);
    const num = (v, max) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
    const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
    const places = list(raw.places, AccessRoute.MAX.places).filter(p => p && typeof p.id === "string").map(p => ({
      id: p.id.slice(0, 60), name: text(p.name, 120) || p.id.slice(0, 60),
      x: num(p.x, 10000) ?? 0, y: num(p.y, 10000) ?? 0, venue: text(p.venue, 80), stop: p.stop === true, seats: p.seats === true,
      lx: num(p.lx, 10000), ly: num(p.ly, 10000),
    }));
    const ids = new Set(places.map(p => p.id));
    return {
      kit: AccessRoute.KIT,
      area: {name: text(raw.area?.name, 120), page: text(raw.area?.page, 300), fictional: raw.area?.fictional === true},
      date: raw.date,
      dateText: AccessFacts.dateText(raw.date),
      today: AccessFacts.parseDate(raw.today) ? raw.today : null,
      verified: {date: AccessFacts.parseDate(raw.verified?.date) ? raw.verified.date : null, by: text(raw.verified?.by)},
      places: places,
      paths: list(raw.paths, AccessRoute.MAX.paths).filter(p => p && ids.has(p.from) && ids.has(p.to) && typeof p.id === "string").map(p => ({
        id: p.id.slice(0, 60), name: text(p.name, 120) || p.id.slice(0, 60), from: p.from, to: p.to,
        lengthM: num(p.lengthM, 100000), gradientPct: num(p.gradientPct, 100), widthCm: num(p.widthCm, 10000),
        surface: AccessRoute.SURFACES.includes(p.surface) ? p.surface : null, kerbCm: num(p.kerbCm, 200),
        steps: num(p.steps, 1000), seats: p.seats === true, note: text(p.note), closed: p.closed === true,
        flight: p.flight === true, shape: AccessRoute.points(p.shape),
        uphillTo: (p.uphillTo === p.from || p.uphillTo === p.to) ? p.uphillTo : null,
        works: list(p.works, 5).map(w => text(w)).filter(Boolean), lx: num(p.lx, 10000), ly: num(p.ly, 10000),
      })),
      works: list(raw.works, AccessRoute.MAX.works).map(w => ({
        path: text(w?.path, 60), text: text(w?.text), from: AccessFacts.parseDate(w?.from) ? w.from : null,
        to: AccessFacts.parseDate(w?.to) ? w.to : null, untilText: AccessFacts.parseDate(w?.to) ? AccessFacts.dateText(w.to) : null,
      })),
    };
  }

  /**
   * Turn a visitor's needs into limits for paths.
   *
   * :param rawNeeds: The needs, as the kit's AccessMatch takes them.
   * :return: The limits: hard ones that rule a path out, and soft ones that only warn.
   */
  static limits(rawNeeds) {
    if (Array.isArray(rawNeeds?.group) && rawNeeds.group.length > 1) {
      return AccessRoute.groupLimits(rawNeeds);
    }
    const needs = AccessMatch.normalize(rawNeeds);
    const wheels = AccessMatch.usesWheels(needs);
    const chair = needs.chairWidthCm || (wheels ? AccessMatch.TYPICAL_CHAIR_CM : null);
    return {
      needs: needs,
      wheels: wheels,
      chairWidthCm: chair,
      chairAssumed: wheels && !needs.chairWidthCm,
      maxKerbCm: AccessMatch.stepTolerance(needs),
      maxSteps: wheels || needs.stairs === "no" ? 0 : needs.stairs === "few" ? 3 : Infinity,
      // Running slopes: 1:12 (8%) is the steepest most people push a manual wheelchair up.
      maxGradientPct: {manual_wheelchair: 8, powered_wheelchair: 12, scooter: 10, walking_aid: 10}[needs.mobility] ?? null,
      comfortGradientPct: {manual_wheelchair: 5, walking_aid: 6, scooter: 8, powered_wheelchair: 10}[needs.mobility] ?? null,
      // A chair needs about 10 cm of room beyond its own width.
      minWidthCm: chair ? chair + 10 : null,
      avoidSurfaces: wheels ? ["gravel", "grass"] : [],
      roughSurfaces: wheels || needs.mobility === "walking_aid" ? ["cobbles", "gravel", "grass"] : [],
      maxWalkM: needs.maxWalkM,
      speed: AccessRoute.SPEED[needs.mobility] || AccessRoute.SPEED.none,
    };
  }

  /**
   * The limits of a group going together: a path must suit every member, so each limit is
   * the strictest of theirs, and the group goes at the slowest member's pace.
   *
   * :param combined: AccessMatch.combine's result, with its group.
   * :return: The limits, as limits() gives them.
   */
  static groupLimits(combined) {
    const each = combined.group.map(member => AccessRoute.limits(member));
    const least = key => {
      const known = each.map(l => l[key]).filter(v => v !== null && v !== undefined);
      return known.length ? Math.min(...known) : null;
    };
    const most = key => {
      const known = each.map(l => l[key]).filter(v => v !== null && v !== undefined);
      return known.length ? Math.max(...known) : null;
    };
    const union = key => [...new Set(each.flatMap(l => l[key]))];
    return {
      needs: AccessMatch.normalize(combined),
      wheels: each.some(l => l.wheels),
      chairWidthCm: most("chairWidthCm"),
      chairAssumed: each.some(l => l.chairAssumed),
      maxKerbCm: least("maxKerbCm"),
      maxSteps: least("maxSteps"),
      maxGradientPct: least("maxGradientPct"),
      comfortGradientPct: least("comfortGradientPct"),
      minWidthCm: most("minWidthCm"),
      avoidSurfaces: union("avoidSurfaces"),
      roughSurfaces: union("roughSurfaces"),
      maxWalkM: least("maxWalkM"),
      speed: least("speed"),
      groupSize: each.length,
    };
  }

  /**
   * Judge one path against the limits.
   *
   * :param path: A path of the network for a date.
   * :param limits: From limits().
   * :return: {blockers, warnings, unknown}: reasons it cannot be used, reasons for care,
   *   and the facts it lacks that the limits need.
   */
  static assess(path, limits, towards = null) {
    // Climbing unless the survey says the path falls towards where the visitor is going.
    // Without a direction, every slope is judged as a climb, which is the careful choice.
    const climbing = towards === null || !path.uphillTo || path.uphillTo === towards;
    const blockers = [];
    const warnings = [];
    const unknown = [];
    if (path.closed) {
      blockers.push(`${path.name} is closed${path.works.length ? `: ${path.works.join("; ")}` : ""}`);
    }
    if (limits.maxSteps !== Infinity) {
      if (path.steps === null && path.flight && limits.maxSteps === 0) {
        // Steps not counted are still steps: no route for someone who can manage none.
        blockers.push(`${path.name} is a flight of steps`);
      } else if (path.steps === null) {
        unknown.push(path.flight ? `how many steps ${path.name} has` : `whether ${path.name} has steps`);
      } else if (path.steps > limits.maxSteps) {
        blockers.push(`${path.name} has ${path.steps} steps`);
      }
    }
    if (limits.maxKerbCm !== null) {
      if (path.kerbCm === null) {
        unknown.push(`the kerb heights on ${path.name}`);
      } else if (path.kerbCm > limits.maxKerbCm) {
        blockers.push(`${path.name} has a kerb of ${path.kerbCm} cm, with no dropped kerb`);
      }
    }
    if (limits.minWidthCm !== null) {
      if (path.widthCm === null) {
        unknown.push(`the width of ${path.name}`);
      } else if (path.widthCm < limits.minWidthCm) {
        blockers.push(`${path.name} is only ${path.widthCm} cm wide${path.works.length ? `: ${path.works.join("; ")}` : ""}`);
      }
    }
    if (limits.maxGradientPct !== null && path.steps === 0) {
      if (path.gradientPct === null) {
        unknown.push(`how steep ${path.name} is`);
      } else if (climbing) {
        if (path.gradientPct > limits.maxGradientPct) {
          blockers.push(`${path.name} climbs at ${path.gradientPct}%`);
        } else if (path.gradientPct > limits.comfortGradientPct) {
          warnings.push(`${path.name} climbs at ${path.gradientPct}% for ${path.lengthM} m`);
        }
      } else if (path.gradientPct > limits.maxGradientPct * AccessRoute.DOWNHILL_FACTOR) {
        // Going down takes less effort than going up, but a slope can be too steep to control.
        blockers.push(`${path.name} goes down at ${path.gradientPct}%, too steep to keep control`);
      } else if (path.gradientPct > limits.comfortGradientPct) {
        warnings.push(`${path.name} goes down at ${path.gradientPct}% for ${path.lengthM} m: take it slowly`);
      }
    }
    if (path.surface && limits.avoidSurfaces.includes(path.surface)) {
      blockers.push(`${path.name} is ${path.surface}`);
    } else if (path.surface && limits.roughSurfaces.includes(path.surface)) {
      warnings.push(`${path.lengthM} m of ${path.surface} on ${path.name}`);
    }
    return {blockers, warnings, unknown};
  }

  /**
   * The paths at each place, in the network's order, built once per network and kept while
   * its list of paths stays the same.
   *
   * :param net: The network for a date.
   * :return: A Map of place id to the paths that start or end there.
   */
  static adjacency(net) {
    const cached = AccessRoute.ADJACENCY.get(net);
    if (cached && cached.paths === net.paths && cached.count === net.paths.length) {
      return cached.byPlace;
    }
    const byPlace = new Map();
    const add = (id, path) => {
      const list = byPlace.get(id);
      if (list) {
        list.push(path);
      } else {
        byPlace.set(id, [path]);
      }
    };
    for (const p of net.paths) {
      add(p.from, p);
      if (p.to !== p.from) {
        add(p.to, p);
      }
    }
    AccessRoute.ADJACENCY.set(net, {paths: net.paths, count: net.paths.length, byPlace: byPlace});
    return byPlace;
  }

  static ADJACENCY = new WeakMap();

  /**
   * Find the route between two places that suits the visitor best: the shortest usable one,
   * with stretches to take care on counted as longer, so a smooth route of about the same
   * length wins.
   *
   * Each path is judged for the way it is walked, so a slope too steep to climb may still
   * be usable going down, and the way back can differ from the way there.
   *
   * When the visitor can go only so far without a rest (limits.maxWalkM), the route must
   * reach somewhere to sit at least that often: a venue, a place with seats, or the middle
   * of a path with seats. The search then runs over (place, distance since the last rest)
   * and keeps only labels no other label beats on both cost and distance since a rest, a
   * resource-constrained shortest path. A rest costs a little, so the route rests only where
   * it must, and it returns where: on the seats along a path, or at a place.
   *
   * :param net: The network for a date.
   * :param from: The start place id.
   * :param to: The end place id.
   * :param limits: The visitor's limits, or null for the plain shortest open route.
   * :param options: rests: false to leave the distance between rests out.
   * :return: {paths, lengthM, rests: [{path} or {place} ids where the visitor rests]}, or null.
   */
  static shortest(net, from, to, limits, options = {}) {
    const judged = new Map();
    const judge = (p, towards) => {
      const key = `${p.id}>${towards}`;
      if (!judged.has(key)) {
        judged.set(key, AccessRoute.assess(p, limits, towards));
      }
      return judged.get(key);
    };
    const usable = (p, towards) => p.lengthM !== null && (limits ? !judge(p, towards).blockers.length : !p.closed);
    const cost = (p, towards) => {
      if (!limits) {
        return p.lengthM;
      }
      const a = judge(p, towards);
      return p.lengthM * (1 + 0.5 * a.warnings.length + 0.25 * a.unknown.length);
    };
    const maxRun = limits && options.rests !== false ? limits.maxWalkM : null;
    const places = new Map(net.places.map(p => [p.id, p]));
    // A venue has somewhere to sit; so does a place the survey marks with seats.
    const restsAt = id => Boolean(places.get(id)?.venue || places.get(id)?.seats);
    const atPlace = AccessRoute.adjacency(net);
    const open = new LabelQueue();
    open.push({place: from, since: 0, cost: 0, prev: null, path: null, rest: false, restAt: false});
    const kept = new Map();
    let found = null;
    while (open.size) {
      const label = open.pop();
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
      for (const p of atPlace.get(label.place) || []) {
        const next = p.from === label.place ? p.to : p.from;
        if (!usable(p, next)) {
          continue;
        }
        const step = cost(p, next);
        const options2 = [];
        if (maxRun === null) {
          options2.push({since: 0, rest: false});
        } else {
          if (label.since + p.lengthM <= maxRun) {
            options2.push({since: label.since + p.lengthM, rest: false});
          }
          // Sit down on the seats halfway along.
          if (p.seats && label.since + p.lengthM / 2 <= maxRun && p.lengthM / 2 <= maxRun) {
            options2.push({since: p.lengthM / 2, rest: true});
          }
        }
        for (const o of options2) {
          const label2 = {place: next, since: o.since, cost: label.cost + step + (o.rest ? 1 : 0), prev: label, path: p, rest: o.rest, restAt: false};
          open.push(label2);
          // Somewhere to sit at this place: resting here is a choice too, with its own small cost.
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
   * Pair each path of a route with the place it is walked towards.
   *
   * :param paths: The route's paths, in order.
   * :param from: The start place id.
   * :return: [{path, towards}].
   */
  static walk(paths, from) {
    let at = from;
    return paths.map(p => {
      const towards = p.from === at ? p.to : p.from;
      at = towards;
      return {path: p, towards: towards};
    });
  }

  /**
   * Join consecutive paths with the same street name, for a readable "via" list.
   */
  static via(paths) {
    const names = [];
    for (const p of paths) {
      const name = p.name.replace(/ \((lower|upper|east|west)\)$/, "");
      if (names[names.length - 1] !== name) {
        names.push(name);
      }
    }
    return names;
  }

  /**
   * Describe a slope in words: "level", "a gentle slope (3%)", "a slope of 6%", "steep (9%)",
   * or, when the way it is walked is known, "gently uphill (3%)", "downhill (6%)".
   *
   * :param pct: The gradient in percent, or null.
   * :param climbing: true going up, false going down, null when the survey does not say.
   */
  static slopeText(pct, climbing = null) {
    if (pct === null || pct === undefined) {
      return "slope not measured";
    }
    if (pct <= 2) {
      return "level";
    }
    if (climbing === null) {
      return pct <= 5 ? `a gentle slope (${pct}%)` : pct <= 8 ? `a slope of ${pct}%` : `steep (${pct}%)`;
    }
    const way = climbing ? "uphill" : "downhill";
    return pct <= 5 ? `gently ${way} (${pct}%)` : pct <= 8 ? `${way} (${pct}%)` : `steeply ${way} (${pct}%)`;
  }

  /**
   * The eight compass points, clockwise from north. On a network's map larger y is further
   * south, so north is up.
   */
  static COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

  /**
   * The points a path is walked through, in the direction walked: the place it leaves, the
   * bends of its shape, the place it reaches.
   *
   * :param net: The network for a date.
   * :param path: The path.
   * :param towards: The place it is walked towards.
   * :return: A list of [x, y], or null when a place is missing.
   */
  static trace(net, path, towards) {
    const place = id => net.places.find(p => p.id === id);
    const a = place(path.from);
    const b = place(path.to);
    if (!a || !b) {
      return null;
    }
    const points = [[a.x, a.y], ...(path.shape || []), [b.x, b.y]];
    return towards === path.from ? points.reverse() : points;
  }

  /**
   * The direction a walked path sets off in, or arrives from, as a vector on the map.
   *
   * :param points: From trace().
   * :param end: True for the way it arrives, false for the way it sets off.
   * :return: [dx, dy], or null when the points do not give one.
   */
  static heading(points, end = false) {
    if (!points) {
      return null;
    }
    // The first (or last) bend that is not on top of the place gives the direction.
    const list = end ? [...points].reverse() : points;
    const [x0, y0] = list[0];
    for (const [x, y] of list.slice(1)) {
      if (x !== x0 || y !== y0) {
        return end ? [x0 - x, y0 - y] : [x - x0, y - y0];
      }
    }
    return null;
  }

  /**
   * The compass point a direction heads towards.
   *
   * :param vector: [dx, dy], with y growing southwards.
   * :return: Such as "north-east", or null.
   */
  static compass(vector) {
    if (!vector) {
      return null;
    }
    const bearing = (Math.atan2(vector[0], -vector[1]) * 180 / Math.PI + 360) % 360;
    return AccessRoute.COMPASS[Math.round(bearing / 45) % 8];
  }

  /**
   * The turn from one direction into the next, as a person walking would say it.
   *
   * :param arrive: The direction the last path arrives from, [dx, dy].
   * :param leave: The direction the next path sets off in, [dx, dy].
   * :return: {turn, words, degrees}: turn is "straight", "bear left", "left", "sharp left",
   *   "back", and the same to the right; words read "carry straight on", "bear left", "turn
   *   left", "turn sharply left" or "turn back"; degrees, positive to the right. Null when a
   *   direction is not known.
   */
  static turn(arrive, leave) {
    if (!arrive || !leave) {
      return null;
    }
    // With y growing southwards, a positive cross product turns clockwise: to the right.
    const cross = arrive[0] * leave[1] - arrive[1] * leave[0];
    const dot = arrive[0] * leave[0] + arrive[1] * leave[1];
    const degrees = Math.atan2(cross, dot) * 180 / Math.PI;
    const side = degrees > 0 ? "right" : "left";
    const size = Math.abs(degrees);
    if (size < 25) {
      return {turn: "straight", words: "carry straight on", degrees: Math.round(degrees)};
    }
    if (size < 60) {
      return {turn: `bear ${side}`, words: `bear ${side}`, degrees: Math.round(degrees)};
    }
    if (size < 135) {
      return {turn: side, words: `turn ${side}`, degrees: Math.round(degrees)};
    }
    if (size < 170) {
      return {turn: `sharp ${side}`, words: `turn sharply ${side}`, degrees: Math.round(degrees)};
    }
    return {turn: "back", words: "turn back", degrees: Math.round(degrees)};
  }

  /**
   * Turn a route into steps a person can follow, or have read to them: each street walked
   * in order, joined while the name stays the same, with its length, surface, slope, any
   * narrow width, kerb or steps, seats, notes and that day's works, and the place it ends at.
   *
   * :param net: The network for a date.
   * :param paths: The route's paths, in order, from shortest() or by id.
   * :param from: The start place id.
   * :param limits: The visitor's limits, for what to take care with; optional.
   * :param rests: Where the visitor rests, from shortest(): [{path} or {place}].
   * :return: [{name, lengthM, toName, text, care, rest, heading, turn}], in order. The first
   *   step says which way to set off (heading, a compass point); each later one says which
   *   way to turn into it (turn, from turn()), both worked out from the map's coordinates.
   */
  static directions(net, paths, from, limits = null, rests = []) {
    const placeName = id => net.places.find(p => p.id === id)?.name || id;
    const base = name => name.replace(/ \((lower|upper|east|west)\)$/, "");
    const steps = [];
    for (const {path: p, towards: next} of AccessRoute.walk(paths, from)) {
      const last = steps[steps.length - 1];
      if (last && last.name === base(p.name)) {
        last.paths.push(p);
        last.towards.push(next);
        last.to = next;
      } else {
        steps.push({name: base(p.name), paths: [p], towards: [next], to: next});
      }
    }
    return steps.map((step, i) => {
      const ps = step.paths;
      const lengthM = ps.reduce((n, p) => n + (p.lengthM || 0), 0);
      const known = key => ps.map(p => p[key]).filter(v => v !== null && v !== undefined);
      const parts = [];
      const surfaces = [...new Set(known("surface"))];
      if (surfaces.length) {
        parts.push(surfaces.map(x => ({smooth: "smooth", paved: "paved", cobbles: "cobbled", gravel: "gravel", grass: "grass"}[x] || x)).join(" then "));
      }
      // The steepest stretch decides the words, and whether it goes up or down this way.
      const steepest = ps.map((p, j) => ({p, towards: step.towards[j]})).filter(x => x.p.gradientPct !== null)
        .sort((a, b) => b.p.gradientPct - a.p.gradientPct)[0];
      parts.push(AccessRoute.slopeText(steepest ? steepest.p.gradientPct : null,
        steepest?.p.uphillTo ? steepest.p.uphillTo === steepest.towards : null));
      const widths = known("widthCm");
      if (widths.length && Math.min(...widths) < 120) {
        parts.push(`${Math.min(...widths)} cm wide at the narrowest`);
      }
      const kerbs = known("kerbCm");
      if (kerbs.length && Math.max(...kerbs) > 0) {
        parts.push(`a kerb of ${Math.max(...kerbs)} cm`);
      }
      const stepsCount = known("steps").reduce((n, v) => n + v, 0);
      if (stepsCount > 0) {
        parts.push(`${stepsCount} step${stepsCount === 1 ? "" : "s"}`);
      }
      if (ps.some(p => p.steps === null && p.flight)) {
        parts.push("a flight of steps, not counted");
      }
      if (ps.some(p => p.seats)) {
        parts.push("with seats");
      }
      const notes = [...new Set(ps.map(p => p.note).filter(Boolean))];
      const works = [...new Set(ps.flatMap(p => p.works || []))];
      const care = limits ? [...new Set(ps.flatMap((p, j) => AccessRoute.assess(p, limits, step.towards[j]).warnings))] : [];
      const restOn = ps.some(p => rests.some(r => r.path === p.id));
      // Places along the stretch, and its end unless the journey ends there.
      const restPlaces = step.towards.filter((id, j) => (j < step.towards.length - 1 || i < steps.length - 1) && rests.some(r => r.place === id));
      const rest = restOn || restPlaces.length > 0;
      const toName = placeName(step.to);
      // Which way to set off, or which way to turn from the street before.
      const setOff = AccessRoute.heading(AccessRoute.trace(net, ps[0], step.towards[0]));
      const heading = i === 0 ? AccessRoute.compass(setOff) : null;
      const before = steps[i - 1];
      const turned = before
        ? AccessRoute.turn(AccessRoute.heading(AccessRoute.trace(net, before.paths[before.paths.length - 1], before.towards[before.towards.length - 1]), true), setOff)
        : null;
      const lead = i === 0 ? (heading ? `Go ${heading}` : "Go") : (turned ? `Then ${turned.words}` : "Then go");
      const arrive = i === steps.length - 1 ? ", where you arrive" : "";
      // A square or a park is crossed, and the place at its far side may share its name.
      const how = toName === step.name
        ? `across ${step.name} for ${lengthM} m${arrive}`
        : `along ${step.name} for ${lengthM} m to ${toName}${arrive}`;
      const extra = [...notes, ...works.map(w => `works that day: ${w}`),
        ...restPlaces.map(id => `rest at the seats at ${placeName(id)}`), ...(restOn ? ["rest on the seats along it"] : [])];
      return {
        name: step.name,
        lengthM: lengthM,
        toName: toName,
        text: `${lead} ${how}: ${parts.join(", ")}.${extra.length ? ` ${extra.map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(". ")}.` : ""}`,
        care: care,
        rest: rest,
        heading: heading,
        turn: turned ? turned.turn : null,
      };
    });
  }

  /**
   * Check the journey between two places for a visitor.
   *
   * :param rawNeeds: The visitor's needs.
   * :param net: The network for a date, from forDate or sanitize.
   * :param from: A place id.
   * :param to: A place id.
   * :return: A leg: verdict ("fits", "partial", "no" or "unknown") with verdictText,
   *   distance, minutes, the streets it goes by, the path ids (for a map), step-by-step
   *   directions, warnings, a detail sentence, an ask for anything not known and, when there is no route, a bus
   *   suggestion.
   */
  static leg(rawNeeds, net, from, to) {
    const limits = AccessRoute.limits(rawNeeds);
    const place = id => net.places.find(p => p.id === id);
    const fromName = place(from)?.name || from;
    const toName = place(to)?.name || to;
    const make = (verdict, extra) => ({
      from: from, to: to, fromName: fromName, toName: toName, verdict: verdict,
      verdictText: AccessMatch.VERDICTS[verdict], date: net.date, ...extra,
    });
    if (!place(from) || !place(to)) {
      return make("unknown", {detail: `The street network does not include ${place(from) ? toName : fromName}.`, ask: "Is this place on the street network?", pathIds: [], warnings: []});
    }
    const direct = AccessRoute.shortest(net, from, to, null);
    const judgeWalk = (r, kind) => AccessRoute.walk(r.paths, from).flatMap(({path, towards}) => AccessRoute.assess(path, limits, towards)[kind]);
    let route = AccessRoute.shortest(net, from, to, limits);
    // No route with somewhere to sit often enough: fall back to the best one without, and say so.
    let restsShort = false;
    if (!route && limits.maxWalkM !== null) {
      route = AccessRoute.shortest(net, from, to, limits, {rests: false});
      restsShort = route !== null;
    }
    if (!route) {
      const blockers = direct ? [...new Set(judgeWalk(direct, "blockers"))] : ["no open path joins them"];
      // Works that block this visitor that day, such as a closed street, are usually the
      // reason the way they would normally take is gone.
      const works = net.paths.filter(p => p.works.length && AccessRoute.assess(p, limits).blockers.length)
        .map(p => `${p.name}: ${p.works.join("; ")}`);
      return make("no", {
        detail: `No route you can use on ${net.dateText}.${works.length ? ` Works that day: ${works.join("; ")}.` : ""} The other ways: ${blockers.join("; ")}.`,
        pathIds: [], warnings: [], blockers: blockers,
        bus: AccessRoute.busOption(net, from, to, limits),
      });
    }
    const warnings = judgeWalk(route, "warnings");
    const unknown = judgeWalk(route, "unknown");
    const placeOf = id => net.places.find(p => p.id === id);
    const rests = route.rests.map(r => (r.path ? `along ${AccessRoute.via([route.paths.find(p => p.id === r.path)])[0]}` : `at ${placeOf(r.place)?.name || r.place}`));
    const restList = rests.length > 1 ? `${rests.slice(0, -1).join(", ")} and ${rests[rests.length - 1]}` : rests[0];
    const minutes = Math.max(1, Math.ceil(route.lengthM / limits.speed)) + rests.length * AccessRoute.REST_MINUTES;
    const via = AccessRoute.via(route.paths);
    if (direct && route.lengthM > direct.lengthM * AccessRoute.DETOUR_RATIO) {
      const avoided = [...new Set(judgeWalk(direct, "blockers"))];
      if (avoided.length) {
        warnings.unshift(`A detour of ${Math.round(route.lengthM - direct.lengthM)} m, because ${avoided.join("; ")}`);
      }
    }
    // A steep or rough stretch is the visitor's call: offer the gentlest way too, if there is one.
    let gentler = null;
    if (warnings.length) {
      const gentle = AccessRoute.shortest(net, from, to, {
        ...limits,
        maxGradientPct: limits.comfortGradientPct ?? limits.maxGradientPct,
        avoidSurfaces: [...new Set([...limits.avoidSurfaces, ...limits.roughSurfaces])],
      });
      if (gentle && gentle.paths.map(p => p.id).join() !== route.paths.map(p => p.id).join()) {
        const gentleVia = AccessRoute.via(gentle.paths);
        gentler = {
          distanceM: gentle.lengthM,
          minutes: Math.max(1, Math.ceil(gentle.lengthM / limits.speed)) + gentle.rests.length * AccessRoute.REST_MINUTES,
          via: gentleVia,
          pathIds: gentle.paths.map(p => p.id),
          text: `A gentler way, with nothing steep or rough: ${gentle.lengthM} m by ${gentleVia.join(", ")}${gentle.lengthM > route.lengthM ? ` (${gentle.lengthM - route.lengthM} m longer)` : ""}.`,
        };
      }
    }
    if (restsShort) {
      const seats = AccessRoute.via(route.paths.filter(p => p.seats));
      warnings.push(`No route has somewhere to sit at least every ${limits.maxWalkM} m: ${route.lengthM} m is more than the ${limits.maxWalkM} m you can go without a rest${seats.length ? `; there are seats on ${seats.join(", ")}` : ""}`);
    }
    for (const p of route.paths.filter(x => x.works.length)) {
      warnings.push(`Works on ${p.name}: ${p.works.join("; ")}`);
    }
    const verdict = unknown.length ? "unknown" : warnings.length ? "partial" : "fits";
    const assumed = limits.chairAssumed ? ` (Assuming a ${limits.chairWidthCm - 10} cm wide chair.)` : "";
    return make(verdict, {
      distanceM: route.lengthM,
      minutes: minutes,
      via: via,
      pathIds: route.paths.map(p => p.id),
      steps: AccessRoute.directions(net, route.paths, from, limits, route.rests),
      rests: rests,
      warnings: [...new Set(warnings)],
      gentler: gentler,
      detail: `${route.lengthM} m, about ${minutes} min${rests.length ? ` with ${rests.length === 1 ? "a rest" : `${rests.length} rests`}: ${restList}` : ""}, by ${via.join(", ")}.${assumed}`,
      ask: unknown.length ? `What are ${[...new Set(unknown)].join(", ")}?` : null,
    });
  }

  /**
   * When there is no route, suggest a bus: the nearest stop the visitor can reach from
   * the start, and the nearest from which they can reach the end.
   *
   * :return: {fromStop, toStop, text}, or null when no stop works at both ends.
   */
  static busOption(net, from, to, limits) {
    const best = (start, forward) => {
      let found = null;
      for (const stop of net.places.filter(p => p.stop)) {
        const r = forward ? AccessRoute.shortest(net, start, stop.id, limits) : AccessRoute.shortest(net, stop.id, start, limits);
        if (r && (!found || r.lengthM < found.lengthM)) {
          found = {stop: stop, lengthM: r.lengthM};
        }
      }
      return found;
    };
    const a = best(from, true);
    const b = best(to, false);
    if (!a || !b || a.stop.id === b.stop.id) {
      return null;
    }
    return {
      fromStop: a.stop.name, fromM: a.lengthM, toStop: b.stop.name, toM: b.lengthM,
      text: `Take the bus: ${a.stop.name} is ${a.lengthM} m from the start, and ${b.stop.name} is ${b.lengthM} m from the end, both on routes you can use.`,
    };
  }
}
