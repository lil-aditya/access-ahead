// Access Statement kit: access-facts.js
//
// Turns a venue's access statement into the access facts for one date: opening hours,
// step-free routes, lift status, toilets, hearing and sensory support, sessions on that
// day (such as a captioned performance) and temporary notices (such as a lift out of
// service). Pure data in, pure data out: it runs in a page, in a bridge frame and in Node.
//
// A statement is plain JSON. See access-statement.schema.json and README.md.

/**
 * Builds and checks access facts for a date from a venue's access statement.
 */
export class AccessFacts {
  /**
   * The format name every statement and every facts object carries.
   */
  static KIT = "access-statement/1";

  /**
   * Day names, in the order of Date.getUTCDay().
   */
  static DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  /**
   * Month names for readable dates.
   */
  static MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /**
   * Session features a statement may name, with readable labels.
   */
  static FEATURES = {
    captioned: "Captioned",
    sign_language: "Sign language interpreted",
    audio_described: "Audio described",
    relaxed: "Relaxed performance",
    quiet: "Quiet session",
    touch_tour: "Touch tour",
  };

  /**
   * What a temporary notice can take out of service on its dates.
   */
  static AFFECTS = ["lift", "entrance", "toilet", "changing_places", "hearing_loop", "parking", "other"];

  /**
   * How many days ahead facts can be asked for, and how far "next session" looks.
   */
  static MAX_DAYS_AHEAD = 180;
  static NEXT_HORIZON_DAYS = 60;

  /**
   * Parse an ISO date such as "2026-12-19" as midnight UTC.
   *
   * :param iso: The date text.
   * :return: The Date, or null when the text is not a real date.
   */
  static parseDate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return null;
    }
    const date = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
      return null;
    }
    return date;
  }

  /**
   * Give the ISO date of a Date, in UTC.
   *
   * :param date: The Date.
   * :return: Text such as "2026-12-19".
   */
  static isoOf(date) {
    return date.toISOString().slice(0, 10);
  }

  /**
   * Give today's date on the visitor's own clock.
   *
   * :param now: The current time, for tests.
   * :return: Text such as "2026-12-19".
   */
  static todayIso(now = new Date()) {
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  }

  /**
   * Add days to an ISO date.
   *
   * :param iso: The date.
   * :param days: How many days to add; negative goes back.
   * :return: The new ISO date.
   */
  static addDays(iso, days) {
    const date = AccessFacts.parseDate(iso);
    date.setUTCDate(date.getUTCDate() + days);
    return AccessFacts.isoOf(date);
  }

  /**
   * Count whole days from one date to another.
   *
   * :param from: The first ISO date.
   * :param to: The second ISO date.
   * :return: The number of days, negative when "to" is earlier.
   */
  static daysBetween(from, to) {
    return Math.round((AccessFacts.parseDate(to) - AccessFacts.parseDate(from)) / 86400000);
  }

  /**
   * Give the short day name of a date.
   *
   * :param iso: The date.
   * :return: "Mon" to "Sun".
   */
  static dayName(iso) {
    return AccessFacts.DAYS[AccessFacts.parseDate(iso).getUTCDay()];
  }

  /**
   * Give a date as people read it.
   *
   * :param iso: The date.
   * :return: Text such as "Sat, Dec 19, 2026".
   */
  static dateText(iso) {
    const date = AccessFacts.parseDate(iso);
    if (!date) {
      return String(iso);
    }
    const day = AccessFacts.DAYS[date.getUTCDay()];
    const month = AccessFacts.MONTHS[date.getUTCMonth()];
    return `${day}, ${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
  }

  /**
   * Tell whether a recurrence rule falls on a date.
   *
   * A rule names weekly days ({days: ["Sat"]}), one weekday of each month
   * ({nth: 1, day: "Fri"}, or nth -1 for the last one), or exact dates
   * ({dates: ["2026-12-24"]}). An empty or missing rule never matches.
   *
   * :param on: The rule.
   * :param iso: The date.
   * :return: True when the rule falls on the date.
   */
  static falls(on, iso) {
    if (!on || typeof on !== "object") {
      return false;
    }
    const date = AccessFacts.parseDate(iso);
    const day = AccessFacts.DAYS[date.getUTCDay()];
    if (Array.isArray(on.dates) && on.dates.includes(iso)) {
      return true;
    }
    if (Array.isArray(on.days) && on.days.includes(day)) {
      return true;
    }
    if (Number.isInteger(on.nth) && on.day === day) {
      const dayOfMonth = date.getUTCDate();
      if (on.nth > 0) {
        return Math.ceil(dayOfMonth / 7) === on.nth;
      }
      if (on.nth === -1) {
        const later = AccessFacts.parseDate(AccessFacts.addDays(iso, 7));
        return later.getUTCMonth() !== date.getUTCMonth();
      }
    }
    return false;
  }

  /**
   * Give the value, or null when it is missing. Facts keep null for "not known", so a
   * check can say it does not know instead of guessing.
   *
   * :param value: Any value.
   * :return: The value, or null for undefined.
   */
  static known(value) {
    return value === undefined ? null : value;
  }

  /**
   * Work out a venue's access facts for one date.
   *
   * :param statement: The venue's access statement.
   * :param date: The ISO date, such as "2026-12-19".
   * :param options: today (ISO, defaults to the visitor's clock), and enrich, an optional
   *   function (session, date) that returns extra live details for a session, such as
   *   wheelchair spaces left.
   * :return: The facts, or {ok: false, reason} when the date cannot be checked.
   */
  static forDate(statement, date, options = {}) {
    const today = options.today || AccessFacts.todayIso();
    if (!AccessFacts.parseDate(date)) {
      return {ok: false, reason: `"${date}" is not a date. Use the form YYYY-MM-DD, such as ${today}.`};
    }
    const ahead = AccessFacts.daysBetween(today, date);
    if (ahead < 0) {
      return {ok: false, reason: `${AccessFacts.dateText(date)} has passed. Today is ${AccessFacts.dateText(today)}.`};
    }
    if (ahead > AccessFacts.MAX_DAYS_AHEAD) {
      return {ok: false, reason: `Facts are given up to ${AccessFacts.MAX_DAYS_AHEAD} days ahead, until ${AccessFacts.dateText(AccessFacts.addDays(today, AccessFacts.MAX_DAYS_AHEAD))}.`};
    }
    const s = statement || {};
    const notices = AccessFacts.noticesOn(s, date);
    const facts = {
      kit: AccessFacts.KIT,
      venue: AccessFacts.venueOf(s),
      date: date,
      dateText: AccessFacts.dateText(date),
      today: today,
      verified: {
        date: AccessFacts.known(s.verified?.date),
        by: AccessFacts.known(s.verified?.by),
      },
      open: AccessFacts.openingOn(s, date),
      entrance: {
        stepFree: AccessFacts.known(s.entrance?.stepFree),
        route: AccessFacts.known(s.entrance?.route),
        maxStepCm: AccessFacts.known(s.entrance?.maxStepCm),
        doorWidthCm: AccessFacts.known(s.entrance?.doorWidthCm),
        automaticDoor: AccessFacts.known(s.entrance?.automaticDoor),
        main: AccessFacts.known(s.entrance?.main),
      },
      lift: s.lift ? {
        doorWidthCm: AccessFacts.known(s.lift.doorWidthCm),
        inService: AccessFacts.known(s.lift.inService ?? true),
        note: AccessFacts.known(s.lift.note),
      } : null,
      floors: [],
      toilets: {
        accessible: AccessFacts.known(s.toilets?.accessible),
        doorWidthCm: AccessFacts.known(s.toilets?.doorWidthCm),
        transfer: AccessFacts.known(s.toilets?.transfer),
        transferSide: ["left", "right", "both"].includes(s.toilets?.transferSide) ? s.toilets.transferSide : null,
        changingPlaces: AccessFacts.known(s.toilets?.changingPlaces),
        nearestChangingPlaces: AccessFacts.known(s.toilets?.nearestChangingPlaces),
      },
      hearing: {
        hearingLoop: AccessFacts.known(s.hearing?.hearingLoop),
        loopWhere: AccessFacts.known(s.hearing?.loopWhere),
        captionedMedia: AccessFacts.known(s.hearing?.captionedMedia),
      },
      sensory: {
        quietSpace: AccessFacts.known(s.sensory?.quietSpace),
        quietWhere: AccessFacts.known(s.sensory?.quietWhere),
        noise: AccessFacts.known(s.sensory?.noise),
        quietTimes: AccessFacts.quietTimesOn(s, date),
      },
      visual: {
        largePrint: AccessFacts.known(s.visual?.largePrint),
        audioGuide: AccessFacts.known(s.visual?.audioGuide),
        braille: AccessFacts.known(s.visual?.braille),
      },
      assistance: {
        assistanceDogs: AccessFacts.known(s.assistance?.assistanceDogs),
        wheelchairLoan: AccessFacts.known(s.assistance?.wheelchairLoan),
        staff: AccessFacts.known(s.assistance?.staff),
      },
      seating: {
        restSeating: AccessFacts.known(s.seating?.restSeating),
        companionFree: AccessFacts.known(s.seating?.companionFree),
      },
      travel: {
        blueBadgeBays: AccessFacts.known(s.travel?.blueBadgeBays),
        bayDistanceM: AccessFacts.known(s.travel?.bayDistanceM),
        stop: s.travel?.stop ? {
          name: AccessFacts.known(s.travel.stop.name),
          distanceM: AccessFacts.known(s.travel.stop.distanceM),
          stepFree: AccessFacts.known(s.travel.stop.stepFree),
        } : null,
      },
      offersSessions: Array.isArray(s.sessions) && s.sessions.length > 0,
      // A venue visited only at its sessions, such as a theatre, is closed on a day without one.
      sessionsRequired: s.sessionsRequired === true,
      sessions: AccessFacts.sessionsOn(s, date, options.enrich),
      next: AccessFacts.nextSessions(s, date),
      notices: notices.map(AccessFacts.noticeOf),
    };
    AccessFacts.applyNotices(facts, notices);
    facts.floors = AccessFacts.floorsOf(s, facts);
    return facts;
  }

  /**
   * Give the venue's public identity.
   *
   * :param s: The statement.
   * :return: The venue part of the facts.
   */
  static venueOf(s) {
    const v = s.venue || {};
    return {
      id: AccessFacts.known(v.id),
      name: AccessFacts.known(v.name),
      kind: AccessFacts.known(v.kind),
      address: AccessFacts.known(v.address),
      page: AccessFacts.known(v.page),
      phone: AccessFacts.known(v.phone),
      visitMinutes: Number.isInteger(v.visitMinutes) && v.visitMinutes >= 5 && v.visitMinutes <= 600 ? v.visitMinutes : null,
      fictional: v.fictional === true,
    };
  }

  /**
   * Tell whether the venue is open on a date, and its hours.
   *
   * :param s: The statement.
   * :param date: The ISO date.
   * :return: {isOpen, hours, note}; isOpen is null when the statement gives no hours.
   */
  static openingOn(s, date) {
    if (Array.isArray(s.closedDates) && s.closedDates.includes(date)) {
      return {isOpen: false, hours: null, note: "Closed on this date."};
    }
    if (!Array.isArray(s.opening) || !s.opening.length) {
      return {isOpen: null, hours: null, note: null};
    }
    const day = AccessFacts.dayName(date);
    const ranges = s.opening.filter(rule => Array.isArray(rule.days) && rule.days.includes(day));
    if (!ranges.length) {
      const full = {Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday"}[day];
      return {isOpen: false, hours: null, note: `Closed on ${full}s.`};
    }
    const hours = ranges.map(rule => `${rule.from}–${rule.to}`).join(", ");
    return {isOpen: true, hours: hours, note: null};
  }

  /**
   * Give the notices that apply on a date.
   *
   * :param s: The statement.
   * :param date: The ISO date.
   * :return: The notices whose from and to dates include the date.
   */
  static noticesOn(s, date) {
    if (!Array.isArray(s.notices)) {
      return [];
    }
    return s.notices.filter(n => AccessFacts.parseDate(n.from) && AccessFacts.parseDate(n.to)
      && n.from <= date && date <= n.to);
  }

  /**
   * Give a notice as the facts carry it.
   *
   * :param n: The statement's notice.
   * :return: Its affects, text, from and to dates, with readable dates.
   */
  static noticeOf(n) {
    return {
      affects: AccessFacts.AFFECTS.includes(n.affects) ? n.affects : "other",
      text: String(n.text || ""),
      from: n.from,
      to: n.to,
      untilText: AccessFacts.dateText(n.to),
    };
  }

  /**
   * Take what a notice puts out of service off the facts for its dates.
   *
   * :param facts: The facts being built.
   * :param notices: The notices that apply on the date.
   */
  static applyNotices(facts, notices) {
    for (const n of notices) {
      const text = `${n.text} (until ${AccessFacts.dateText(n.to)})`;
      if (n.affects === "lift" && facts.lift) {
        facts.lift.inService = false;
        facts.lift.note = text;
      } else if (n.affects === "entrance") {
        facts.entrance.stepFree = false;
        facts.entrance.route = text;
      } else if (n.affects === "toilet") {
        facts.toilets.accessible = false;
        facts.toilets.transfer = text;
      } else if (n.affects === "changing_places") {
        facts.toilets.changingPlaces = false;
        facts.toilets.nearestChangingPlaces = text;
      } else if (n.affects === "hearing_loop") {
        facts.hearing.hearingLoop = false;
        facts.hearing.loopWhere = text;
      } else if (n.affects === "parking") {
        facts.travel.blueBadgeBays = 0;
      }
    }
  }

  /**
   * Give each public floor and whether it can be reached without steps on the date.
   *
   * :param s: The statement.
   * :param facts: The facts, with the lift status for the date already set.
   * :return: The floors, each with reachableStepFree true, false or null.
   */
  static floorsOf(s, facts) {
    if (!Array.isArray(s.floors)) {
      return [];
    }
    return s.floors.map(floor => {
      let reachable = null;
      if (floor.stepFree === true) {
        reachable = true;
      } else if (floor.viaLift === true) {
        reachable = facts.lift ? facts.lift.inService : false;
      } else if (floor.stepFree === false) {
        reachable = false;
      }
      return {
        name: String(floor.name || "Floor"),
        what: AccessFacts.known(floor.what),
        stepFree: AccessFacts.known(floor.stepFree),
        viaLift: floor.viaLift === true,
        steps: AccessFacts.known(floor.steps),
        reachableStepFree: reachable,
        note: AccessFacts.known(floor.note),
      };
    });
  }

  /**
   * Give the quiet times that fall on a date.
   *
   * :param s: The statement.
   * :param date: The ISO date.
   * :return: Each quiet time on the date, with from, to and what happens.
   */
  static quietTimesOn(s, date) {
    const times = Array.isArray(s.sensory?.quietTimes) ? s.sensory.quietTimes : [];
    return times.filter(t => AccessFacts.falls(t.on, date)).map(t => ({
      from: String(t.from || ""),
      to: String(t.to || ""),
      what: String(t.what || "Quiet time"),
    }));
  }

  /**
   * Give the sessions on a date, such as performances, tours or quiet mornings.
   *
   * :param s: The statement.
   * :param date: The ISO date.
   * :param enrich: Optional function (session, date) giving extra live details.
   * :return: The sessions, sorted by time, each with the features it has on that date.
   */
  static sessionsOn(s, date, enrich) {
    if (!Array.isArray(s.sessions)) {
      return [];
    }
    // A date the whole venue is closed, such as a holiday, has no sessions.
    if (Array.isArray(s.closedDates) && s.closedDates.includes(date)) {
      return [];
    }
    const found = [];
    for (const rule of s.sessions) {
      if (!AccessFacts.falls(rule.on, date)) {
        continue;
      }
      if (Array.isArray(rule.exceptDates) && rule.exceptDates.includes(date)) {
        continue;
      }
      const features = [];
      for (const f of rule.features || []) {
        const name = typeof f === "string" ? f : f.feature;
        const applies = typeof f === "string" || AccessFacts.falls(f.on, date);
        if (applies && Object.hasOwn(AccessFacts.FEATURES, name) && !features.includes(name)) {
          features.push(name);
        }
      }
      const session = {
        id: `${rule.id}@${date}`,
        rule: String(rule.id),
        title: String(rule.title || rule.id),
        time: String(rule.time || ""),
        end: AccessFacts.known(rule.end),
        where: AccessFacts.known(rule.where),
        features: features,
        featureText: features.map(f => AccessFacts.FEATURES[f]),
      };
      if (typeof enrich === "function") {
        const extra = enrich(session, date);
        if (extra && typeof extra === "object") {
          session.extra = extra;
        }
      }
      found.push(session);
    }
    return found.sort((a, b) => a.time.localeCompare(b.time));
  }

  /**
   * Find, for each feature the venue offers, the next date after this one that has it.
   *
   * :param s: The statement.
   * :param date: The ISO date.
   * :return: Feature name to {date, dateText, time, title}, for features found within the horizon.
   */
  static nextSessions(s, date) {
    if (!Array.isArray(s.sessions) || !s.sessions.length) {
      return {};
    }
    const next = {};
    for (let i = 1; i <= AccessFacts.NEXT_HORIZON_DAYS; i++) {
      const day = AccessFacts.addDays(date, i);
      for (const session of AccessFacts.sessionsOn(s, day)) {
        for (const feature of session.features) {
          if (!next[feature]) {
            next[feature] = {
              date: day,
              dateText: AccessFacts.dateText(day),
              time: session.time,
              title: session.title,
            };
          }
        }
      }
    }
    return next;
  }

  /**
   * The questions disabled visitors ask most, each with the statement field that answers it.
   * A statement's completeness counts how many of them it answers.
   */
  static QUESTIONS = [
    {path: "opening", question: "When are you open?"},
    {path: "verified.date", question: "When were these facts last measured?"},
    {path: "entrance.stepFree", question: "Is there a step-free way in?"},
    {path: "entrance.maxStepCm", question: "How high is the highest step on the way in?"},
    {path: "entrance.doorWidthCm", question: "How wide is the narrowest door on the way in?"},
    {path: "entrance.automaticDoor", question: "Is the door automatic?"},
    {path: "floors", question: "Which floors can be reached without steps?"},
    {path: "lift.doorWidthCm", question: "How wide is the lift door?"},
    {path: "toilets.accessible", question: "Is there an accessible toilet?"},
    {path: "toilets.doorWidthCm", question: "How wide is the accessible toilet's door?"},
    {path: "toilets.changingPlaces", question: "Is there a Changing Places toilet?"},
    {path: "hearing.hearingLoop", question: "Is there a hearing loop?"},
    {path: "sensory.quietSpace", question: "Is there a quiet space?"},
    {path: "sensory.noise", question: "When is it busy or loud?"},
    {path: "visual.largePrint", question: "Is there large print?"},
    {path: "assistance.assistanceDogs", question: "Are assistance dogs welcome?"},
    {path: "assistance.staff", question: "What help do staff give?"},
    {path: "seating.restSeating", question: "Where can people sit and rest?"},
    {path: "travel.blueBadgeBays", question: "Is there Blue Badge parking?"},
    {path: "travel.stop.distanceM", question: "How far is the nearest bus stop?"},
  ];

  /**
   * Count how many of the questions visitors ask most a statement answers. A fact recorded
   * as false ("no hearing loop") answers the question; only a missing fact does not.
   *
   * :param s: The statement.
   * :return: {answered, total, percent, missing: [{path, question}]}.
   */
  static completeness(s) {
    const st = s && typeof s === "object" ? s : {};
    const known = v => v !== undefined && v !== null && v !== "";
    const usesLift = Array.isArray(st.floors) && st.floors.some(f => f && f.viaLift);
    const questions = AccessFacts.QUESTIONS.filter(q => q.path !== "lift.doorWidthCm" || usesLift);
    const missing = [];
    for (const q of questions) {
      let answered;
      if (q.path === "floors") {
        answered = Array.isArray(st.floors) && st.floors.length > 0;
      } else if (q.path === "opening") {
        answered = Array.isArray(st.opening) && st.opening.length > 0;
      } else {
        answered = known(q.path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), st));
      }
      if (!answered) {
        missing.push({path: q.path, question: q.question});
      }
    }
    return {
      answered: questions.length - missing.length,
      total: questions.length,
      percent: Math.round(((questions.length - missing.length) / questions.length) * 100),
      missing: missing,
    };
  }

  /**
   * Check a statement for mistakes a venue might make when writing one.
   *
   * :param s: The statement.
   * :return: A list of problems, empty when the statement looks right.
   */
  static problems(s) {
    const found = [];
    if (!s || typeof s !== "object") {
      return ["The statement is not an object."];
    }
    if (s.kit !== AccessFacts.KIT) {
      found.push(`kit must be "${AccessFacts.KIT}".`);
    }
    if (!s.venue?.name) {
      found.push("venue.name is missing.");
    }
    if (!AccessFacts.parseDate(s.verified?.date)) {
      found.push("verified.date is missing: say when the facts were last checked, as YYYY-MM-DD.");
    }
    for (const n of s.notices || []) {
      if (!AccessFacts.parseDate(n.from) || !AccessFacts.parseDate(n.to) || n.from > n.to) {
        found.push(`Notice "${n.text}" needs from and to dates, with from on or before to.`);
      }
      if (!AccessFacts.AFFECTS.includes(n.affects)) {
        found.push(`Notice "${n.text}" has affects "${n.affects}"; use one of ${AccessFacts.AFFECTS.join(", ")}.`);
      }
    }
    for (const rule of s.sessions || []) {
      if (!rule.id || !rule.on) {
        found.push(`Each session needs an id and an "on" rule (${rule.title || "unnamed"}).`);
      }
      for (const f of rule.features || []) {
        const name = typeof f === "string" ? f : f.feature;
        if (!Object.hasOwn(AccessFacts.FEATURES, name)) {
          found.push(`Session ${rule.id} names unknown feature "${name}".`);
        }
      }
    }
    for (const floor of s.floors || []) {
      if (floor.viaLift && !s.lift) {
        found.push(`Floor "${floor.name}" is reached by lift, but the statement has no lift.`);
      }
    }
    return found;
  }

  /**
   * Work out clean facts for a date from a venue's whole statement, as get_access_statement
   * returns it. The statement comes from another origin, so the result is sanitized.
   *
   * :param payload: {kit, statement, live}.
   * :param date: The ISO date.
   * :param options: today, the visitor's ISO date.
   * :return: Sanitized facts, or {ok: false, reason}.
   * :raises Error: When the payload is not an access statement of this kit.
   */
  static fromStatement(payload, date, options = {}) {
    if (!payload || payload.kit !== AccessFacts.KIT || !payload.statement || typeof payload.statement !== "object") {
      throw new Error("Not an access statement from the Access Statement kit.");
    }
    const live = payload.live && typeof payload.live === "object" ? payload.live : {};
    const facts = AccessFacts.forDate(payload.statement, date, {
      today: options.today,
      enrich: session => (Object.hasOwn(live, session.id) ? live[session.id] : null),
    });
    return facts.ok === false ? facts : AccessFacts.sanitize(facts);
  }

  /**
   * Rebuild facts received from another site, keeping only known fields with the right
   * types. Facts from another origin are untrusted input: this drops anything else and
   * shortens long text, so they can be shown and checked safely.
   *
   * :param raw: The facts as received.
   * :return: Clean facts.
   * :raises Error: When the object is not access facts of this kit.
   */
  static sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.kit !== AccessFacts.KIT) {
      throw new Error("Not access facts from the Access Statement kit.");
    }
    if (!AccessFacts.parseDate(raw.date)) {
      throw new Error("Access facts without a valid date.");
    }
    const text = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : null);
    const bool = v => (typeof v === "boolean" ? v : null);
    const num = (v, max = 100000) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
    const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
    const list = (v, max = 30) => (Array.isArray(v) ? v.slice(0, max) : []);
    const venue = obj(raw.venue);
    const entrance = obj(raw.entrance);
    const toilets = obj(raw.toilets);
    const hearing = obj(raw.hearing);
    const sensory = obj(raw.sensory);
    const visual = obj(raw.visual);
    const assistance = obj(raw.assistance);
    const seating = obj(raw.seating);
    const travel = obj(raw.travel);
    const open = obj(raw.open);
    const lift = raw.lift && typeof raw.lift === "object" ? raw.lift : null;
    const stop = travel.stop && typeof travel.stop === "object" ? travel.stop : null;
    const next = {};
    for (const [feature, value] of Object.entries(obj(raw.next))) {
      if (Object.hasOwn(AccessFacts.FEATURES, feature) && AccessFacts.parseDate(value?.date)) {
        next[feature] = {date: value.date, dateText: AccessFacts.dateText(value.date), time: text(value.time, 10), title: text(value.title, 120)};
      }
    }
    return {
      kit: AccessFacts.KIT,
      venue: {
        id: text(venue.id, 80), name: text(venue.name, 120), kind: text(venue.kind, 40),
        address: text(venue.address, 200), page: text(venue.page, 300), phone: text(venue.phone, 40),
        visitMinutes: Number.isInteger(venue.visitMinutes) && venue.visitMinutes >= 5 && venue.visitMinutes <= 600 ? venue.visitMinutes : null,
        fictional: venue.fictional === true,
      },
      date: raw.date,
      dateText: AccessFacts.dateText(raw.date),
      today: AccessFacts.parseDate(raw.today) ? raw.today : null,
      verified: {date: AccessFacts.parseDate(obj(raw.verified).date) ? raw.verified.date : null, by: text(obj(raw.verified).by, 200)},
      open: {isOpen: bool(open.isOpen), hours: text(open.hours, 80), note: text(open.note, 200)},
      entrance: {
        stepFree: bool(entrance.stepFree), route: text(entrance.route), maxStepCm: num(entrance.maxStepCm, 200),
        doorWidthCm: num(entrance.doorWidthCm, 500), automaticDoor: bool(entrance.automaticDoor), main: text(entrance.main),
      },
      lift: lift ? {doorWidthCm: num(lift.doorWidthCm, 500), inService: bool(lift.inService), note: text(lift.note)} : null,
      floors: list(raw.floors, 12).map(f => ({
        name: text(obj(f).name, 80) || "Floor", what: text(obj(f).what), stepFree: bool(obj(f).stepFree),
        viaLift: obj(f).viaLift === true, steps: num(obj(f).steps, 500), reachableStepFree: bool(obj(f).reachableStepFree), note: text(obj(f).note),
      })),
      toilets: {
        accessible: bool(toilets.accessible), doorWidthCm: num(toilets.doorWidthCm, 500), transfer: text(toilets.transfer),
        transferSide: ["left", "right", "both"].includes(toilets.transferSide) ? toilets.transferSide : null,
        changingPlaces: bool(toilets.changingPlaces), nearestChangingPlaces: text(toilets.nearestChangingPlaces),
      },
      hearing: {hearingLoop: bool(hearing.hearingLoop), loopWhere: text(hearing.loopWhere), captionedMedia: bool(hearing.captionedMedia)},
      sensory: {
        quietSpace: bool(sensory.quietSpace), quietWhere: text(sensory.quietWhere), noise: text(sensory.noise),
        quietTimes: list(sensory.quietTimes, 10).map(t => ({from: text(obj(t).from, 10), to: text(obj(t).to, 10), what: text(obj(t).what, 200)})),
      },
      visual: {largePrint: bool(visual.largePrint), audioGuide: bool(visual.audioGuide), braille: bool(visual.braille)},
      assistance: {assistanceDogs: bool(assistance.assistanceDogs), wheelchairLoan: bool(assistance.wheelchairLoan), staff: text(assistance.staff)},
      seating: {restSeating: text(seating.restSeating), companionFree: bool(seating.companionFree)},
      travel: {
        blueBadgeBays: num(travel.blueBadgeBays, 1000), bayDistanceM: num(travel.bayDistanceM, 100000),
        stop: stop ? {name: text(stop.name, 120), distanceM: num(stop.distanceM, 100000), stepFree: bool(stop.stepFree)} : null,
      },
      offersSessions: raw.offersSessions === true,
      sessionsRequired: raw.sessionsRequired === true,
      sessions: list(raw.sessions, 20).map(x => {
        const session = obj(x);
        const features = list(session.features, 10).filter(f => Object.hasOwn(AccessFacts.FEATURES, f));
        const extra = obj(session.extra);
        return {
          id: text(session.id, 120), rule: text(session.rule, 80), title: text(session.title, 120),
          time: text(session.time, 10), end: text(session.end, 10), where: text(session.where, 120),
          features: features, featureText: features.map(f => AccessFacts.FEATURES[f]),
          extra: {
            wheelchairSpaces: num(extra.wheelchairSpaces, 100),
            wheelchairSpacesLeft: num(extra.wheelchairSpacesLeft, 100),
            companionSeatsLeft: num(extra.companionSeatsLeft, 100),
          },
        };
      }),
      next: next,
      notices: list(raw.notices, 10).map(n => ({
        affects: AccessFacts.AFFECTS.includes(obj(n).affects) ? n.affects : "other",
        text: text(obj(n).text), from: AccessFacts.parseDate(obj(n).from) ? n.from : null,
        to: AccessFacts.parseDate(obj(n).to) ? n.to : null,
        untilText: AccessFacts.parseDate(obj(n).to) ? AccessFacts.dateText(n.to) : null,
      })),
    };
  }
}
