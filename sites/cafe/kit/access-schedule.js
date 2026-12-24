// Access Statement kit: access-schedule.js
//
// Works out the times of a day out from each venue's own facts for the date and the
// journeys between them: the order of the stops, when to arrive at each, and why. It keeps
// to each venue's hours and sessions, gets the visitor to a performance early enough for
// their space, puts a visit in a quiet time when the visitor needs quiet and in a session
// with a feature they need, leaves a rest between stops, and keeps the whole day within
// the hours the visitor says they can be out. It is code, run on the visitor's device,
// from published facts: it sends nothing and asks nothing.

import { AccessFacts } from "./access-facts.js";
import { AccessMatch } from "./access-match.js";

export class AccessSchedule {
  /**
   * The visitor's choices when they give none.
   */
  static DEFAULTS = {startAfter: "10:00", doneBy: "22:00", restMinutes: 15, maxOutHours: null, arriveEarlyMinutes: 15};

  /**
   * A visit's usual length by kind of venue, for a statement that does not give one.
   */
  static VISIT_MINUTES = {cafe: 60, restaurant: 75, pub: 60, museum: 90, gallery: 75, library: 45, shop: 30, park: 60};

  /**
   * A visit's length when nothing better is known.
   */
  static DEFAULT_VISIT_MINUTES = 60;

  /**
   * Places for a meal, put at lunch time when nothing else decides.
   */
  static MEAL_KINDS = ["cafe", "restaurant", "pub"];

  /**
   * Lunch time.
   */
  static LUNCH = {from: "12:00", to: "13:30"};

  /**
   * A journey's minutes when the street network is not known yet.
   */
  static ASSUMED_TRAVEL_MINUTES = 20;

  /**
   * Times are worked out on this grid, in minutes.
   */
  static STEP = 5;

  /**
   * The most stops worked out at once; beyond this the search would get slow.
   */
  static MAX_STOPS = 6;

  /**
   * The session features each need looks for.
   */
  static WANTED = {captions: ["captioned"], signLanguage: ["sign_language"], audioDescription: ["audio_described"], quiet: ["relaxed", "quiet"]};

  /**
   * Features a quiet time stands for already, so a missed one is not counted twice.
   */
  static QUIET_FEATURES = ["relaxed", "quiet"];

  /**
   * What counts against a plan: a journey that does not work counts most.
   */
  static COST = {legNo: 150, legUnknown: 20, legPartial: 5, notQuiet: 25, missedFeature: 30, waitPerMinute: 0.1, dayPerMinute: 0.02, lunchPerMinute: 0.1, leftOut: 1000, toiletGapPerMinute: 0.05};

  /**
   * A stretch this long without the toilet a visitor needs costs nothing; beyond it, each
   * minute counts, so the search spreads the stops that have one through the day.
   */
  static TOILET_GAP_OK_MINUTES = 120;

  /**
   * Give minutes after midnight for "HH:MM", or null.
   */
  static toMinutes(time) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  /**
   * Give "HH:MM" for minutes after midnight.
   */
  static toTime(minutes) {
    const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  /**
   * Round minutes up to the grid.
   */
  static up(minutes) {
    return Math.ceil(minutes / AccessSchedule.STEP) * AccessSchedule.STEP;
  }

  /**
   * Give the visitor's choices, checked, with defaults for anything left out.
   *
   * :param raw: {startAfter, doneBy, restMinutes, maxOutHours, arriveEarlyMinutes}.
   * :return: The options, with times as minutes too.
   */
  static options(raw = {}) {
    const d = AccessSchedule.DEFAULTS;
    const time = (v, fallback) => (AccessSchedule.toMinutes(v) === null ? fallback : v);
    const number = (v, min, max, fallback) => {
      const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
      return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
    };
    const o = {
      startAfter: time(raw.startAfter, d.startAfter),
      doneBy: time(raw.doneBy, d.doneBy),
      restMinutes: number(raw.restMinutes, 0, 120, d.restMinutes),
      maxOutHours: number(raw.maxOutHours, 1, 16, d.maxOutHours),
      arriveEarlyMinutes: number(raw.arriveEarlyMinutes, 0, 60, d.arriveEarlyMinutes),
    };
    o.from = AccessSchedule.toMinutes(o.startAfter);
    o.to = AccessSchedule.toMinutes(o.doneBy);
    return o;
  }

  /**
   * Give the times a venue can be visited on the facts' date, as merged [from, to] ranges
   * in minutes: its opening hours, and the sessions this visitor would go to, such as a
   * quiet morning before the doors open to everyone. A venue visited only at its sessions,
   * such as a theatre, has all of them.
   *
   * :param facts: The venue's facts for the date.
   * :param wanted: The session features this visitor looks for.
   * :return: {ranges, hoursKnown}.
   */
  static windows(facts, wanted = []) {
    const ranges = [];
    for (const part of (facts.open?.hours || "").split(",")) {
      const [a, b] = part.trim().split(/[–-]/);
      const from = AccessSchedule.toMinutes(a?.trim());
      const to = AccessSchedule.toMinutes(b?.trim());
      if (from !== null && to !== null && to > from) {
        ranges.push([from, to]);
      }
    }
    const hoursKnown = ranges.length > 0;
    const sessions = (facts.sessions || [])
      .filter(s => facts.sessionsRequired === true || (s.features || []).some(f => wanted.includes(f)));
    for (const s of sessions) {
      const from = AccessSchedule.toMinutes(s.time);
      const to = AccessSchedule.toMinutes(s.end);
      if (from !== null && to !== null && to > from) {
        ranges.push([from, to]);
      }
    }
    if (!hoursKnown && !ranges.length && facts.open?.isOpen !== false) {
      // Open, but the statement gives no hours: any time, marked not known.
      ranges.push([0, 24 * 60 - 1]);
    }
    ranges.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) {
        last[1] = Math.max(last[1], r[1]);
      } else {
        merged.push([...r]);
      }
    }
    return {ranges: merged, hoursKnown: hoursKnown};
  }

  /**
   * Describe one stop for the search: its windows, its visit length, its sessions and what
   * the visitor wants from them.
   *
   * :param needs: Normalized needs.
   * :param stop: {id, name, facts, fixed}.
   * :param options: From options().
   * :return: The stop, ready to place, or {left: reason} when it cannot be visited that day.
   */
  static prepare(needs, stop, options) {
    const facts = stop.facts;
    const name = stop.name || facts.venue?.name || stop.id;
    if (facts.open?.isOpen === false) {
      return {id: stop.id, name: name, left: facts.open.note || "It is not open that day."};
    }
    const kind = (facts.venue?.kind || "").toLowerCase();
    const wanted = Object.entries(AccessSchedule.WANTED).filter(([need]) => needs[need]).flatMap(([, features]) => features);
    const sessions = (facts.sessions || [])
      .map(s => ({...s, from: AccessSchedule.toMinutes(s.time), to: AccessSchedule.toMinutes(s.end)}))
      .filter(s => s.from !== null);
    const prepared = {
      id: stop.id, name: name, kind: kind, facts: facts,
      fixed: AccessSchedule.toMinutes(stop.fixed),
      sessionsRequired: facts.sessionsRequired === true,
      sessions: sessions,
      wanted: wanted,
      quietTimes: needs.quiet ? (facts.sensory?.quietTimes || [])
        .map(t => ({...t, a: AccessSchedule.toMinutes(t.from), b: AccessSchedule.toMinutes(t.to)}))
        .filter(t => t.a !== null && t.b !== null) : [],
      ...AccessSchedule.windows(facts, wanted),
    };
    // The toilet this visitor needs, and whether this venue has it: true, false, or null
    // when it does not say. Undefined when they need none.
    if (needs.changingPlaces) {
      prepared.toilet = facts.toilets?.changingPlaces ?? null;
      prepared.nearestToilet = facts.toilets?.nearestChangingPlaces || null;
    } else if (needs.accessibleToilet) {
      prepared.toilet = facts.toilets?.accessible ?? null;
    }
    const published = facts.venue?.visitMinutes;
    prepared.visitMinutes = Number.isInteger(published) ? published
      : AccessSchedule.VISIT_MINUTES[kind] || AccessSchedule.DEFAULT_VISIT_MINUTES;
    prepared.visitAssumed = !Number.isInteger(published);
    if (prepared.sessionsRequired && !sessions.length) {
      return {id: stop.id, name: name, left: "There is no session that day."};
    }
    return prepared;
  }

  /**
   * The window a visit from start to end fits in, or null.
   */
  static inside(stop, start, end) {
    return stop.ranges.find(([a, b]) => a <= start && end <= b) || null;
  }

  /**
   * Give the times a stop could start at, given the earliest the visitor can be there,
   * with what each costs and why. A performance has its own times; any other venue can be
   * visited as soon as the visitor arrives, when it opens, at a quiet time, at a session
   * with a feature they need, or at lunch.
   *
   * :param stop: From prepare().
   * :param earliest: The earliest arrival, in minutes.
   * :param options: From options().
   * :param first: True for the day's first stop.
   * :return: [{arrive, start, end, session, cost, why}], cheapest first.
   */
  static candidates(stop, earliest, options, first = false) {
    const out = [];
    const early = options.arriveEarlyMinutes;
    if (stop.sessionsRequired) {
      for (const s of stop.sessions) {
        if (stop.fixed !== null && s.from !== stop.fixed) {
          continue;
        }
        const end = s.to !== null && s.to > s.from ? s.to : s.from + stop.visitMinutes;
        const arrive = s.from - early;
        if (arrive < earliest || end > options.to) {
          continue;
        }
        const missing = stop.wanted.filter(f => !(s.features || []).includes(f)
          && stop.sessions.some(o => (o.features || []).includes(f)));
        const why = [`${s.title || "The session"} at ${s.time}${s.featureText?.length ? ` (${s.featureText.join(", ").toLowerCase()})` : ""}, until ${AccessSchedule.toTime(end)}.`];
        if (early) {
          why.push(`Arrive ${early} minutes early to settle in.`);
        }
        for (const f of missing) {
          const other = stop.sessions.find(o => (o.features || []).includes(f));
          why.push(`The ${other.time} one is ${AccessFacts.FEATURES[f].toLowerCase()}, but it does not fit the day.`);
        }
        out.push({arrive: arrive, start: s.from, end: end, session: s, cost: missing.length * AccessSchedule.COST.missedFeature, why: why});
      }
      return out.sort((a, b) => a.cost - b.cost || a.start - b.start);
    }
    const length = stop.visitMinutes;
    const starts = new Map();
    const offer = (start, why) => {
      const t = AccessSchedule.up(start);
      if (t >= earliest && t >= options.from && t + length <= options.to && !starts.has(t)) {
        starts.set(t, why);
      }
    };
    if (stop.fixed !== null) {
      // The visitor's own time is kept, even outside the hours they gave for the day.
      if (stop.fixed >= earliest) {
        starts.set(stop.fixed, "The time you set.");
      }
    } else {
      offer(earliest, first ? "At the start of your day." : "As soon as you can be there.");
      for (const [a] of stop.ranges) {
        offer(a, `When it opens, at ${AccessSchedule.toTime(a)}.`);
      }
      for (const q of stop.quietTimes) {
        offer(q.a, `In the quiet time, ${q.from}–${q.to}: ${q.what || "quieter"}.`);
        if (earliest > q.a && earliest < q.b) {
          offer(earliest, `In the quiet time, ${q.from}–${q.to}: ${q.what || "quieter"}.`);
        }
      }
      for (const s of stop.sessions.filter(x => stop.wanted.some(f => (x.features || []).includes(f)))) {
        offer(s.from, `For ${s.title || "the session"} at ${s.time} (${(s.featureText || []).join(", ").toLowerCase()}).`);
      }
      if (AccessSchedule.MEAL_KINDS.includes(stop.kind)) {
        offer(AccessSchedule.toMinutes(AccessSchedule.LUNCH.from), "At lunch time.");
      }
    }
    for (const [start, reason] of starts) {
      const end = start + length;
      if (!AccessSchedule.inside(stop, start, end) && stop.fixed === null) {
        continue;
      }
      let cost = 0;
      const why = [reason];
      const quiet = stop.quietTimes.find(q => q.a <= start && start < q.b);
      if (quiet && !reason.includes("quiet time")) {
        why.push(`In the quiet time, ${quiet.from}–${quiet.to}: ${quiet.what || "quieter"}.`);
      }
      if (stop.quietTimes.length && !quiet) {
        cost += AccessSchedule.COST.notQuiet;
        why.push(`Not in the quiet time (${stop.quietTimes.map(q => `${q.from}–${q.to}`).join(", ")}).`);
      }
      for (const f of stop.wanted.filter(w => !AccessSchedule.QUIET_FEATURES.includes(w))) {
        const s = stop.sessions.find(x => (x.features || []).includes(f));
        if (s && s.from !== start) {
          cost += AccessSchedule.COST.missedFeature / 2;
          why.push(`Misses ${s.title || "the session"} at ${s.time}.`);
        }
      }
      if (AccessSchedule.MEAL_KINDS.includes(stop.kind) && stop.fixed === null) {
        const a = AccessSchedule.toMinutes(AccessSchedule.LUNCH.from);
        const b = AccessSchedule.toMinutes(AccessSchedule.LUNCH.to);
        cost += Math.min(20, Math.max(0, a - start, start - b) * AccessSchedule.COST.lunchPerMinute);
      }
      if (!stop.hoursKnown) {
        why.push("Its hours are not published: check before you go.");
      }
      if (stop.visitAssumed) {
        why.push(`About ${length} minutes, a usual visit to a ${stop.kind || "venue"}.`);
      }
      out.push({arrive: start, start: start, end: end, session: null, cost: cost, why: why});
    }
    return out.sort((a, b) => a.cost - b.cost || a.start - b.start).slice(0, 4);
  }

  /**
   * The cost of a journey's verdict.
   */
  static legCost(leg) {
    const c = AccessSchedule.COST;
    return {no: c.legNo, unknown: c.legUnknown, partial: c.legPartial}[leg.verdict] || 0;
  }

  /**
   * Find the cheapest order and times for a set of prepared stops.
   *
   * :return: The best {cost, visits, legs}, or null when they cannot all fit.
   */
  static search(stops, travel, options) {
    let best = null;
    const legOf = (from, to) => {
      const t = travel(from, to);
      return t && Number.isFinite(t.minutes)
        ? {from: from, to: to, minutes: t.minutes, verdict: t.verdict || "fits", verdictText: t.verdictText || AccessMatch.VERDICTS[t.verdict || "fits"], assumed: false}
        : {from: from, to: to, minutes: AccessSchedule.ASSUMED_TRAVEL_MINUTES, verdict: t?.verdict || "unknown", verdictText: t?.verdictText || AccessMatch.VERDICTS[t?.verdict || "unknown"], assumed: true};
    };
    const walk = (left, visits, legs, cost) => {
      if (best && cost >= best.cost) {
        return;
      }
      if (!left.length) {
        const out = visits[visits.length - 1].end - visits[0].arrive;
        if (options.maxOutHours && out > options.maxOutHours * 60) {
          return;
        }
        const gap = visits[0].toilet === undefined ? null : AccessSchedule.toiletGaps(visits).longest;
        const toiletCost = gap ? Math.max(0, gap.minutes - AccessSchedule.TOILET_GAP_OK_MINUTES) * AccessSchedule.COST.toiletGapPerMinute : 0;
        const total = cost + out * AccessSchedule.COST.dayPerMinute + toiletCost;
        if (!best || total < best.cost) {
          best = {cost: total, visits: visits.slice(), legs: legs.slice()};
        }
        return;
      }
      const prev = visits[visits.length - 1];
      for (const stop of left) {
        const leg = prev ? legOf(prev.id, stop.id) : null;
        const ready = prev ? prev.end + leg.minutes + options.restMinutes : options.from;
        for (const c of AccessSchedule.candidates(stop, ready, options, !prev)) {
          const wait = prev ? c.arrive - ready : 0;
          if (options.maxOutHours && visits.length && c.end - visits[0].arrive > options.maxOutHours * 60) {
            continue;
          }
          const add = c.cost + wait * AccessSchedule.COST.waitPerMinute + (leg ? AccessSchedule.legCost(leg) : 0);
          visits.push({id: stop.id, name: stop.name, arrive: c.arrive, start: c.start, end: c.end, session: c.session, why: c.why, waitBefore: wait, toilet: stop.toilet, nearestToilet: stop.nearestToilet || null});
          if (leg) {
            legs.push(leg);
          }
          walk(left.filter(s => s !== stop), visits, legs, cost + add);
          visits.pop();
          if (leg) {
            legs.pop();
          }
        }
      }
    };
    walk(stops, [], [], 0);
    return best;
  }

  /**
   * Work out the day.
   *
   * :param rawNeeds: The visitor's needs.
   * :param stops: [{id, name, facts, fixed}]: each venue's facts for the date, and the time
   *   the visitor set for it, which is kept, or null.
   * :param travel: (fromId, toId) => {minutes, verdict, verdictText} for the journey between
   *   two stops at the visitor's pace, or null when it is not known.
   * :param rawOptions: See options().
   * :return: {ok, visits, legs, left, notes, dayStart, dayEnd, outMinutes}. Visits are in
   *   order, with times as "HH:MM" and the reasons for each. Legs[i] goes from visits[i] to
   *   visits[i + 1]; a leg with verdict "no" has no way the visitor can use, and is given
   *   ASSUMED_TRAVEL_MINUTES for another, such as the bus.
   */
  static plan(rawNeeds, stops, travel, rawOptions = {}) {
    const needs = AccessMatch.normalize(rawNeeds);
    const options = AccessSchedule.options(rawOptions);
    const notes = [];
    const left = [];
    if (options.to <= options.from) {
      return {ok: false, visits: [], legs: [], left: [], notes: [`${options.doneBy} is not after ${options.startAfter}.`], options: options};
    }
    let ready = [];
    for (const stop of stops.slice(0, AccessSchedule.MAX_STOPS)) {
      const p = AccessSchedule.prepare(needs, stop, options);
      if (p.left) {
        left.push({id: p.id, name: p.name, why: p.left});
      } else {
        ready.push(p);
        for (const q of p.quietTimes.filter(t => t.a < options.from && p.fixed === null)) {
          notes.push(`${p.name}'s quiet time is ${q.from}–${q.to}: start before ${options.startAfter} to catch it.`);
        }
      }
    }
    for (const stop of stops.slice(AccessSchedule.MAX_STOPS)) {
      left.push({id: stop.id, name: stop.name || stop.id, why: `Only ${AccessSchedule.MAX_STOPS} stops are worked out at once.`});
    }
    if (!ready.length) {
      return {ok: false, visits: [], legs: [], left: left, notes: notes, options: options};
    }
    let best = AccessSchedule.search(ready, travel, options);
    // When they cannot all fit, leave out as few as possible: the stops that cost most.
    for (let drop = 1; !best && drop < ready.length; drop++) {
      let found = null;
      for (const subset of AccessSchedule.subsets(ready, ready.length - drop)) {
        const trial = AccessSchedule.search(subset, travel, options);
        if (trial && (!found || trial.cost < found.best.cost)) {
          found = {best: trial, subset: subset};
        }
      }
      if (found) {
        for (const stop of ready.filter(s => !found.subset.includes(s))) {
          const alone = AccessSchedule.candidates(stop, options.from, options).length;
          left.push({id: stop.id, name: stop.name, why: alone
            ? "It does not fit with the other stops in the time you have."
            : `There is no time between ${options.startAfter} and ${options.doneBy} for a ${stop.visitMinutes}-minute visit${stop.fixed !== null ? " at the time you set" : ""}.`});
        }
        best = found.best;
        ready = found.subset;
      }
    }
    if (!best) {
      for (const stop of ready) {
        left.push({id: stop.id, name: stop.name, why: `There is no time between ${options.startAfter} and ${options.doneBy} for it${stop.fixed !== null ? " at the time you set" : ""}.`});
      }
      return {ok: false, visits: [], legs: [], left: left, notes: notes, options: options};
    }
    const time = AccessSchedule.toTime;
    const visits = best.visits.map(v => ({
      ...v, arrive: time(v.arrive), start: time(v.start), end: time(v.end),
      session: v.session ? {title: v.session.title, time: v.session.time, end: v.session.end} : null,
    }));
    if (best.legs.some(l => l.assumed && l.verdict !== "no")) {
      notes.push(`Journeys not known yet are counted as ${AccessSchedule.ASSUMED_TRAVEL_MINUTES} minutes: check the routes for the real times.`);
    }
    const dayStart = best.visits[0].arrive;
    const dayEnd = best.visits[best.visits.length - 1].end;
    let toilets = null;
    if (best.visits[0].toilet !== undefined) {
      const gaps = AccessSchedule.toiletGaps(best.visits);
      toilets = {
        need: needs.changingPlaces ? "Changing Places toilet" : "accessible toilet",
        at: best.visits.filter(v => v.toilet === true).map(v => ({id: v.id, name: v.name, from: time(v.arrive), to: time(v.end)})),
        notKnown: best.visits.filter(v => v.toilet === null).map(v => v.name),
        longestGap: gaps.longest ? {...gaps.longest, from: time(gaps.longest.from), to: time(gaps.longest.to)} : null,
        nearest: best.visits.filter(v => v.toilet !== true && v.nearestToilet).map(v => ({name: v.name, nearest: v.nearestToilet})),
      };
    }
    return {
      ok: true, visits: visits, legs: best.legs, left: left, notes: notes, options: options,
      dayStart: time(dayStart), dayEnd: time(dayEnd), outMinutes: dayEnd - dayStart, toilets: toilets,
    };
  }

  /**
   * Find the stretches of a day away from the toilet the visitor needs: from the first
   * arrival to the last end, everything outside a visit to a venue that has one, journeys
   * included. A venue that does not say counts as not having one.
   *
   * :param visits: The day's visits in order, times in minutes, each with toilet.
   * :return: {gaps: [{from, to, minutes, during}], longest}: during names the stops in it.
   */
  static toiletGaps(visits) {
    const gaps = [];
    const add = (from, to) => {
      if (to > from) {
        const during = visits.filter(v => v.toilet !== true && v.arrive < to && v.end > from).map(v => v.name);
        gaps.push({from: from, to: to, minutes: to - from, during: during});
      }
    };
    let last = visits[0].arrive;
    for (const v of visits.filter(x => x.toilet === true)) {
      add(last, v.arrive);
      last = Math.max(last, v.end);
    }
    add(last, visits[visits.length - 1].end);
    const longest = gaps.reduce((a, g) => (!a || g.minutes > a.minutes ? g : a), null);
    return {gaps: gaps, longest: longest};
  }

  /**
   * Every subset of a list with a given size.
   */
  static *subsets(list, size, start = 0, chosen = []) {
    if (chosen.length === size) {
      yield chosen.slice();
      return;
    }
    for (let i = start; i < list.length; i++) {
      chosen.push(list[i]);
      yield* AccessSchedule.subsets(list, size, i + 1, chosen);
      chosen.pop();
    }
  }
}
