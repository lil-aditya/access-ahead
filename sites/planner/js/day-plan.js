// The day plan: one date, the venues on it with optional times, the access facts each
// venue's own site returned, and any access requests. Verdicts are never stored: they are
// worked out again from the facts and the needs every time, in code.
import { AccessFacts } from "../kit/access-facts.js";
import { AccessMatch } from "../kit/access-match.js";
import { AccessRoute } from "../kit/access-route.js";
import { AccessSchedule } from "../kit/access-schedule.js";
import { VenueDirectory } from "./venue-directory.js";

export class DayPlan {
  /**
   * :param today: Today's ISO date, for tests.
   */
  constructor(today = AccessFacts.todayIso()) {
    this.today = today;
    this.date = DayPlan.nextSaturday(today);
    // venueId -> {time, facts, source, receivedAt, status, requests}
    this.stops = new Map();
    for (const venue of VenueDirectory.all()) {
      this.stops.set(venue.id, {time: null, facts: null, source: null, receivedAt: null, status: "idle", note: "", requests: []});
    }
    // The town's street network for the plan's date, for the journeys between stops.
    this.streets = {net: null, source: null, receivedAt: null, status: "idle", note: ""};
  }

  /**
   * Add an empty stop for a venue the visitor added.
   *
   * :param venueId: The venue.
   */
  addStop(venueId) {
    if (!this.stops.has(venueId)) {
      this.stops.set(venueId, {time: null, facts: null, source: null, receivedAt: null, status: "idle", note: "", requests: []});
    }
  }

  /**
   * Take a venue's stop out of the plan.
   *
   * :param venueId: The venue.
   * :return: True when it was there.
   */
  removeStop(venueId) {
    return this.stops.delete(venueId);
  }

  /**
   * Give the next Saturday, or today when today is a Saturday.
   */
  static nextSaturday(today) {
    const day = AccessFacts.parseDate(today).getUTCDay();
    return AccessFacts.addDays(today, (6 - day + 7) % 7);
  }

  /**
   * Change the date. Facts for another date stay, marked as for that date, until asked again.
   *
   * :param date: The ISO date.
   * :return: A reason when the date is refused, or "".
   */
  setDate(date) {
    if (!AccessFacts.parseDate(date)) {
      return `"${date}" is not a date: use YYYY-MM-DD.`;
    }
    const ahead = AccessFacts.daysBetween(this.today, date);
    if (ahead < 0) {
      return `${AccessFacts.dateText(date)} has passed.`;
    }
    if (ahead > AccessFacts.MAX_DAYS_AHEAD) {
      return `Venues give facts up to ${AccessFacts.MAX_DAYS_AHEAD} days ahead.`;
    }
    this.date = date;
    return "";
  }

  /**
   * Set or clear a stop's time.
   *
   * :param venueId: The venue.
   * :param time: "HH:MM", or null.
   * :return: A reason when the time is refused, or "".
   */
  setTime(venueId, time) {
    if (!this.stops.has(venueId)) {
      return `No venue "${venueId}".`;
    }
    if (time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return `"${time}" is not a time: use HH:MM, such as 14:30.`;
    }
    this.stops.get(venueId).time = time;
    return "";
  }

  /**
   * Note that a venue is being asked, or what happened.
   */
  setStatus(venueId, status, note = "") {
    const stop = this.stops.get(venueId);
    if (stop) {
      stop.status = status;
      stop.note = note;
    }
  }

  /**
   * Keep facts a venue's own site returned.
   *
   * :param venueId: The venue.
   * :param facts: Sanitized access facts.
   * :param source: "assistant" or "by hand".
   */
  recordFacts(venueId, facts, source) {
    const stop = this.stops.get(venueId);
    stop.facts = facts;
    stop.source = source;
    stop.receivedAt = new Date().toISOString();
    stop.status = "received";
    stop.note = "";
  }

  /**
   * Keep an access request a venue confirmed it received.
   */
  recordRequest(venueId, request) {
    this.stops.get(venueId).requests.push(request);
  }

  /**
   * Keep the street network the town's own site returned.
   *
   * :param net: A sanitized street network for a date.
   * :param source: "assistant" or "by hand".
   */
  recordStreets(net, source) {
    Object.assign(this.streets, {net: net, source: source, receivedAt: new Date().toISOString(), status: "received", note: ""});
  }

  /**
   * Note that the streets service is being asked, or what happened.
   */
  setStreetsStatus(status, note = "") {
    this.streets.status = status;
    this.streets.note = note;
  }

  /**
   * Forget every stop's facts, times and statuses, and the street network. Requests
   * already sent stay.
   */
  clear() {
    for (const stop of this.stops.values()) {
      Object.assign(stop, {time: null, facts: null, source: null, receivedAt: null, status: "idle", note: ""});
    }
    Object.assign(this.streets, {net: null, source: null, receivedAt: null, status: "idle", note: ""});
  }

  /**
   * Work out the journey between each pair of stops, in the order of the day, from the
   * street network for the plan's date and the visitor's needs. In code, on this device.
   *
   * :param needs: The visitor's needs.
   * :return: {state, legs}: state "none" (no network yet), "other-date" or "checked".
   */
  legs(needs) {
    const net = this.streets.net;
    if (!net) {
      return {state: "none", legs: []};
    }
    if (net.date !== this.date) {
      return {state: "other-date", legs: []};
    }
    const order = this.order();
    const placeOf = id => {
      const network = VenueDirectory.byId(id)?.network;
      return network ? net.places.find(p => p.venue === network)?.id || null : null;
    };
    const legs = [];
    for (let i = 0; i + 1 < order.length; i++) {
      const from = placeOf(order[i]);
      const to = placeOf(order[i + 1]);
      const leg = from && to
        ? AccessRoute.leg(needs, net, from, to)
        : {verdict: "unknown", verdictText: AccessMatch.VERDICTS.unknown, detail: "The street network does not include one of these venues.", warnings: [], pathIds: []};
      legs.push({...leg, fromVenue: order[i], toVenue: order[i + 1]});
    }
    return {state: "checked", legs: legs};
  }

  /**
   * Work out the times of the day: the order of the stops and when to arrive at each, from
   * each venue's facts for the plan's date and, once it has arrived, the journeys between
   * them at the visitor's pace. In code, on this device; nothing is asked or sent.
   *
   * :param needs: The visitor's needs.
   * :param options: The scheduler's options (kit/access-schedule.js), and keepTimes: false
   *   to plan every time afresh instead of keeping the times already set.
   * :return: {missing: [venue ids without facts for the date], streets: true when the
   *   street network for the date is in, day: AccessSchedule.plan's result or null}.
   */
  schedule(needs, options = {}) {
    const keep = options.keepTimes !== false;
    const missing = [];
    const stops = [];
    for (const venue of VenueDirectory.all()) {
      const stop = this.stops.get(venue.id);
      if (!stop) {
        continue;
      }
      if (!stop.facts || stop.facts.date !== this.date) {
        missing.push(venue.id);
      } else {
        stops.push({id: venue.id, name: venue.name, facts: stop.facts, fixed: keep ? stop.time : null});
      }
    }
    const net = this.streets.net && this.streets.net.date === this.date ? this.streets.net : null;
    const placeOf = id => {
      const network = VenueDirectory.byId(id)?.network;
      return network ? net?.places.find(p => p.venue === network)?.id || null : null;
    };
    // The search asks for the same journeys many times: work each one out once.
    const legs = new Map();
    const travel = (from, to) => {
      const key = `${from}>${to}`;
      if (!legs.has(key)) {
        const a = placeOf(from);
        const b = placeOf(to);
        let found = null;
        if (net && a && b) {
          const leg = AccessRoute.leg(needs, net, a, b);
          found = {minutes: leg.verdict === "no" ? null : leg.minutes, verdict: leg.verdict, verdictText: leg.verdictText};
        }
        legs.set(key, found);
      }
      return legs.get(key);
    };
    return {
      missing: missing,
      streets: net !== null,
      day: stops.length ? AccessSchedule.plan(needs, stops, travel, options) : null,
    };
  }

  /**
   * Set every stop's time from a worked-out day: a stop it leaves out loses its time.
   *
   * :param day: AccessSchedule.plan's result.
   */
  applySchedule(day) {
    const times = new Map(day.visits.map(v => [v.id, v.start]));
    for (const id of this.stops.keys()) {
      this.setTime(id, times.get(id) || null);
    }
  }

  /**
   * Check a stop's time against the venue's hours, sessions and quiet times.
   *
   * :param needs: Normalized needs.
   * :param stop: The stop, with facts for the plan's date.
   * :return: A check, or null when no time is set.
   */
  static timeCheck(needs, stop) {
    const time = stop.time;
    const facts = stop.facts;
    if (!time) {
      return null;
    }
    const make = (verdict, detail) => ({id: "time", label: `At ${time}`, verdict: verdict, detail: detail, ask: null, verdictText: AccessMatch.VERDICTS[verdict]});
    if (facts.sessionsRequired) {
      const session = facts.sessions.find(s => s.time === time);
      if (!session) {
        const times = facts.sessions.map(s => s.time).join(" and ");
        return make("no", times ? `No performance at ${time}. Performances that day: ${times}.` : "No performance that day.");
      }
      return make("fits", `${session.title} starts at ${time}${session.featureText.length ? ` (${session.featureText.join(", ")})` : ""}.`);
    }
    // A session the venue publishes, such as a quiet morning before the doors open to
    // everyone, is a time to visit too.
    const session = (facts.sessions || []).find(s => s.time && s.end && s.time <= time && time < s.end);
    if (session) {
      const features = session.featureText.length ? ` (${session.featureText.join(", ").toLowerCase()})` : "";
      return make("fits", `${time} is in the ${session.title}, ${session.time}–${session.end}${features}.`);
    }
    const hours = facts.open?.hours;
    if (hours) {
      const inside = hours.split(", ").some(range => {
        const [from, to] = range.split("–");
        return from <= time && time < to;
      });
      if (!inside) {
        return make("no", `You plan ${time}, but it is open ${hours}.`);
      }
    }
    if (needs.quiet) {
      const quiet = (facts.sensory?.quietTimes || []).find(t => t.from <= time && time < t.to);
      if (quiet) {
        return make("fits", `${time} is in the quiet time, ${quiet.from}–${quiet.to}: ${quiet.what}.`);
      }
      if ((facts.sensory?.quietTimes || []).length && facts.sensory?.quietSpace !== true) {
        const t = facts.sensory.quietTimes[0];
        return make("partial", `You plan ${time}; the quiet time is ${t.from}–${t.to}.${facts.sensory.noise ? ` ${facts.sensory.noise}.` : ""}`);
      }
    }
    return make("fits", hours ? `Open ${hours}.` : "Within the day's times.");
  }

  /**
   * Work out the verdicts for one stop, or why there are none yet.
   *
   * :param needs: The visitor's needs.
   * :param venueId: The venue.
   * :return: {state, result} where state is "none", "other-date" or "checked".
   */
  evaluate(needs, venueId) {
    const stop = this.stops.get(venueId);
    if (!stop.facts) {
      return {state: "none", result: null};
    }
    if (stop.facts.date !== this.date) {
      return {state: "other-date", result: null};
    }
    const normalized = AccessMatch.normalize(needs);
    const result = AccessMatch.evaluate(normalized, stop.facts);
    const time = DayPlan.timeCheck(normalized, stop);
    if (time) {
      result.checks.splice(1, 0, time);
      result.overall = AccessMatch.overallOf(result.checks);
      result.overallText = AccessMatch.OVERALL[result.overall];
    }
    return {state: "checked", result: result};
  }

  /**
   * Give the venues in the order of the day: timed stops first, by time.
   *
   * :return: Venue ids.
   */
  order() {
    return [...this.stops.entries()]
      .sort(([, a], [, b]) => (a.time || "99:99").localeCompare(b.time || "99:99"))
      .map(([id]) => id);
  }
}
