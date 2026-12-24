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
        venue: AccessFacts.known(p.venue), stop: p.stop === true,
        lx: Number.isFinite(p.lx) ? p.lx : null, ly: Number.isFinite(p.ly) ? p.ly : null,
      })),
      paths: paths,
      works: works.map(w => ({path: w.path, text: String(w.text || ""), from: w.from, to: w.to, untilText: AccessFacts.dateText(w.to)})),
    };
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
    const places = list(raw.places, 200).filter(p => p && typeof p.id === "string").map(p => ({
      id: p.id.slice(0, 60), name: text(p.name, 120) || p.id.slice(0, 60),
      x: num(p.x, 10000) ?? 0, y: num(p.y, 10000) ?? 0, venue: text(p.venue, 80), stop: p.stop === true,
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
      paths: list(raw.paths, 500).filter(p => p && ids.has(p.from) && ids.has(p.to) && typeof p.id === "string").map(p => ({
        id: p.id.slice(0, 60), name: text(p.name, 120) || p.id.slice(0, 60), from: p.from, to: p.to,
        lengthM: num(p.lengthM, 100000), gradientPct: num(p.gradientPct, 100), widthCm: num(p.widthCm, 10000),
        surface: AccessRoute.SURFACES.includes(p.surface) ? p.surface : null, kerbCm: num(p.kerbCm, 200),
        steps: num(p.steps, 1000), seats: p.seats === true, note: text(p.note), closed: p.closed === true,
        works: list(p.works, 5).map(w => text(w)).filter(Boolean), lx: num(p.lx, 10000), ly: num(p.ly, 10000),
      })),
      works: list(raw.works, 50).map(w => ({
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
  static assess(path, limits) {
    const blockers = [];
    const warnings = [];
    const unknown = [];
    if (path.closed) {
      blockers.push(`${path.name} is closed${path.works.length ? `: ${path.works.join("; ")}` : ""}`);
    }
    if (limits.maxSteps !== Infinity) {
      if (path.steps === null) {
        unknown.push(`whether ${path.name} has steps`);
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
      } else if (path.gradientPct > limits.maxGradientPct) {
        blockers.push(`${path.name} climbs at ${path.gradientPct}%`);
      } else if (path.gradientPct > limits.comfortGradientPct) {
        warnings.push(`${path.name} climbs at ${path.gradientPct}% for ${path.lengthM} m`);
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
   * Find the shortest route between two places, using only paths the limits allow
   * (or every open path when limits is null). Rough or steep paths cost a little more, so a
   * smooth route of about the same length wins.
   *
   * :param net: The network for a date.
   * :param from: A place id.
   * :param to: A place id.
   * :param limits: From limits(), or null for the plain shortest open route.
   * :return: {paths, lengthM} with the path objects in order, or null when there is none.
   */
  static shortest(net, from, to, limits) {
    const usable = net.paths.filter(p => p.lengthM !== null && (limits ? !AccessRoute.assess(p, limits).blockers.length : !p.closed));
    const cost = p => {
      if (!limits) {
        return p.lengthM;
      }
      const a = AccessRoute.assess(p, limits);
      return p.lengthM * (1 + 0.5 * a.warnings.length + 0.25 * a.unknown.length);
    };
    const dist = new Map([[from, 0]]);
    const back = new Map();
    const done = new Set();
    while (true) {
      let current = null;
      for (const [id, d] of dist) {
        if (!done.has(id) && (current === null || d < dist.get(current))) {
          current = id;
        }
      }
      if (current === null || current === to) {
        break;
      }
      done.add(current);
      for (const p of usable) {
        const next = p.from === current ? p.to : p.to === current ? p.from : null;
        if (next === null || done.has(next)) {
          continue;
        }
        const d = dist.get(current) + cost(p);
        if (!dist.has(next) || d < dist.get(next)) {
          dist.set(next, d);
          back.set(next, {place: current, path: p});
        }
      }
    }
    if (!dist.has(to)) {
      return null;
    }
    const paths = [];
    for (let at = to; at !== from; at = back.get(at).place) {
      paths.unshift(back.get(at).path);
    }
    return {paths: paths, lengthM: paths.reduce((n, p) => n + p.lengthM, 0)};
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
   * Describe a slope in words: "level", "a gentle slope (3%)", "a slope of 6%", "steep (9%)".
   */
  static slopeText(pct) {
    if (pct === null || pct === undefined) {
      return "slope not measured";
    }
    if (pct <= 2) {
      return "level";
    }
    if (pct <= 5) {
      return `a gentle slope (${pct}%)`;
    }
    if (pct <= 8) {
      return `a slope of ${pct}%`;
    }
    return `steep (${pct}%)`;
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
   * :return: [{name, lengthM, toName, text, care}], in order.
   */
  static directions(net, paths, from, limits = null) {
    const placeName = id => net.places.find(p => p.id === id)?.name || id;
    const base = name => name.replace(/ \((lower|upper|east|west)\)$/, "");
    const steps = [];
    let at = from;
    for (const p of paths) {
      const next = p.from === at ? p.to : p.from;
      const last = steps[steps.length - 1];
      if (last && last.name === base(p.name)) {
        last.paths.push(p);
        last.to = next;
      } else {
        steps.push({name: base(p.name), paths: [p], to: next});
      }
      at = next;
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
      const gradients = known("gradientPct");
      parts.push(AccessRoute.slopeText(gradients.length ? Math.max(...gradients) : null));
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
        parts.push(`${stepsCount} steps`);
      }
      if (ps.some(p => p.seats)) {
        parts.push("with seats");
      }
      const notes = [...new Set(ps.map(p => p.note).filter(Boolean))];
      const works = [...new Set(ps.flatMap(p => p.works || []))];
      const care = limits ? [...new Set(ps.flatMap(p => AccessRoute.assess(p, limits).warnings))] : [];
      const toName = placeName(step.to);
      const arrive = i === steps.length - 1 ? ", where you arrive" : "";
      // A square or a park is crossed, and the place at its far side may share its name.
      const how = toName === step.name
        ? `across ${step.name} for ${lengthM} m${arrive}`
        : `along ${step.name} for ${lengthM} m to ${toName}${arrive}`;
      const extra = [...notes, ...works.map(w => `works that day: ${w}`)];
      return {
        name: step.name,
        lengthM: lengthM,
        toName: toName,
        text: `${i === 0 ? "Go" : "Then go"} ${how}: ${parts.join(", ")}.${extra.length ? ` ${extra.map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(". ")}.` : ""}`,
        care: care,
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
    const route = AccessRoute.shortest(net, from, to, limits);
    if (!route) {
      const blockers = direct ? [...new Set(direct.paths.flatMap(p => AccessRoute.assess(p, limits).blockers))] : ["no open path joins them"];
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
    const warnings = [];
    const unknown = [];
    for (const p of route.paths) {
      const a = AccessRoute.assess(p, limits);
      warnings.push(...a.warnings);
      unknown.push(...a.unknown);
    }
    const minutes = Math.max(1, Math.ceil(route.lengthM / limits.speed));
    const via = AccessRoute.via(route.paths);
    if (direct && route.lengthM > direct.lengthM * AccessRoute.DETOUR_RATIO) {
      const avoided = [...new Set(direct.paths.flatMap(p => AccessRoute.assess(p, limits).blockers))];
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
          minutes: Math.max(1, Math.ceil(gentle.lengthM / limits.speed)),
          via: gentleVia,
          pathIds: gentle.paths.map(p => p.id),
          text: `A gentler way, with nothing steep or rough: ${gentle.lengthM} m by ${gentleVia.join(", ")}${gentle.lengthM > route.lengthM ? ` (${gentle.lengthM - route.lengthM} m longer)` : ""}.`,
        };
      }
    }
    if (limits.maxWalkM !== null && route.lengthM > limits.maxWalkM) {
      const seats = AccessRoute.via(route.paths.filter(p => p.seats));
      warnings.push(`${route.lengthM} m is more than the ${limits.maxWalkM} m you can go without a rest${seats.length ? `; there are seats on ${seats.join(", ")}` : ""}`);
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
      steps: AccessRoute.directions(net, route.paths, from, limits),
      warnings: [...new Set(warnings)],
      gentler: gentler,
      detail: `${route.lengthM} m, about ${minutes} min, by ${via.join(", ")}.${assumed}`,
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
