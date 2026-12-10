// Gull Street Playhouse's booking rules for access seats: which performances there are,
// how many wheelchair spaces and companion seats are left, and access requests. The page,
// its actions, its bridge and the request window all use this one class.
//
// A static demo has no box office server: earlier bookings are seeded from each
// performance's id, and the visitor's own requests are kept in this site's localStorage.
import { AccessFacts } from "../kit/access-facts.js";
import { VenueData } from "./venue-data.js";

export class PlayhouseStore {
  /**
   * Wheelchair spaces in row K at each performance, and companion seats beside them.
   */
  static SPACES = 4;
  static COMPANION_SEATS = 4;

  /**
   * How far ahead performances can be requested.
   */
  static DAYS_AHEAD = 60;

  /**
   * Where this browser keeps the visitor's own requests.
   */
  static STORAGE_KEY = "gull-street-access-requests";

  /**
   * Extras a request can ask for, with their words.
   */
  static EXTRAS = {
    aisleSeat: "Aisle seat for an assistance dog",
    headset: "Infrared headset kept at the cloakroom",
    meetAtDoor: "Meet me at the door",
  };

  /**
   * :param options: storage (a Storage, or null for none) and today (ISO date), for tests.
   */
  constructor(options = {}) {
    this.storage = options.storage !== undefined ? options.storage : PlayhouseStore.defaultStorage();
    this.today = options.today || AccessFacts.todayIso();
    this.statement = VenueData.statement();
  }

  /**
   * Give this site's localStorage, or null where there is none (Node, or blocked).
   */
  static defaultStorage() {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  }

  /**
   * Give a small whole number from a text, the same every time.
   *
   * :param text: Any text.
   * :return: A number from 0 to 2^31.
   */
  static hash(text) {
    let h = 2166136261;
    for (const char of text) {
      h ^= char.codePointAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h & 0x7fffffff;
  }

  /**
   * Wheelchair spaces already booked by other people, seeded from the performance's id.
   * Most performances have some left; about one in nine is full.
   *
   * :param id: The performance id.
   * :return: A number from 0 to SPACES.
   */
  seededSpaces(id) {
    const h = PlayhouseStore.hash(id);
    return h % 9 === 0 ? PlayhouseStore.SPACES : h % 4;
  }

  /**
   * Companion seats already booked by other people.
   */
  seededCompanions(id) {
    return Math.min(PlayhouseStore.COMPANION_SEATS, this.seededSpaces(id));
  }

  /**
   * Give the visitor's own requests kept in this browser.
   *
   * :return: The requests, newest last.
   */
  requests() {
    if (!this.storage) {
      return this.memory || [];
    }
    try {
      const list = JSON.parse(this.storage.getItem(PlayhouseStore.STORAGE_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  /**
   * Keep the requests.
   */
  saveRequests(list) {
    if (!this.storage) {
      this.memory = list;
      return;
    }
    this.storage.setItem(PlayhouseStore.STORAGE_KEY, JSON.stringify(list));
  }

  /**
   * Wheelchair spaces left at a performance.
   */
  spacesLeft(id) {
    const mine = this.requests().filter(r => r.performanceId === id).reduce((n, r) => n + r.wheelchairSpaces, 0);
    return Math.max(0, PlayhouseStore.SPACES - this.seededSpaces(id) - mine);
  }

  /**
   * Companion seats left at a performance.
   */
  companionsLeft(id) {
    const mine = this.requests().filter(r => r.performanceId === id).reduce((n, r) => n + r.companionSeats, 0);
    return Math.max(0, PlayhouseStore.COMPANION_SEATS - this.seededCompanions(id) - mine);
  }

  /**
   * The live details the access facts carry for each performance.
   *
   * :param session: A session from AccessFacts.sessionsOn.
   * :return: The wheelchair spaces and companion seats left.
   */
  enrich(session) {
    return {
      wheelchairSpaces: PlayhouseStore.SPACES,
      wheelchairSpacesLeft: this.spacesLeft(session.id),
      companionSeatsLeft: this.companionsLeft(session.id),
    };
  }

  /**
   * Give the performances on one date.
   *
   * :param date: The ISO date.
   * :return: Performances with their access features and seats left.
   */
  performancesOn(date) {
    return AccessFacts.sessionsOn(this.statement, date).map(session => this.performanceOf(session, date));
  }

  /**
   * Describe one performance.
   */
  performanceOf(session, date) {
    return {
      id: session.id,
      date: date,
      dateText: AccessFacts.dateText(date),
      time: session.time,
      end: session.end,
      title: session.title,
      features: session.features,
      featureText: session.featureText,
      wheelchairSpaces: PlayhouseStore.SPACES,
      wheelchairSpacesLeft: this.spacesLeft(session.id),
      companionSeatsLeft: this.companionsLeft(session.id),
    };
  }

  /**
   * Give the performances in a range of dates, optionally with one access feature.
   *
   * :param from: The first ISO date (today when earlier or missing).
   * :param days: How many days to cover.
   * :param feature: An access feature, such as "captioned", or null for all.
   * :return: The performances, in date and time order.
   */
  performances(from = this.today, days = 14, feature = null) {
    const start = from && from > this.today ? from : this.today;
    const found = [];
    for (let i = 0; i < days; i++) {
      const date = AccessFacts.addDays(start, i);
      if (AccessFacts.daysBetween(this.today, date) > PlayhouseStore.DAYS_AHEAD) {
        break;
      }
      for (const performance of this.performancesOn(date)) {
        if (!feature || performance.features.includes(feature)) {
          found.push(performance);
        }
      }
    }
    return found;
  }

  /**
   * Every performance id that can be requested now, for an action's enum.
   */
  requestableIds() {
    return this.performances(this.today, PlayhouseStore.DAYS_AHEAD + 1).map(p => p.id);
  }

  /**
   * Find a performance by its id, such as "evening@2026-12-19".
   *
   * :return: The performance, or null.
   */
  find(id) {
    const date = String(id || "").split("@")[1];
    if (!AccessFacts.parseDate(date)) {
      return null;
    }
    return this.performancesOn(date).find(p => p.id === id) || null;
  }

  /**
   * Check a request with the box office's rules, before any details are typed.
   *
   * :param request: performanceId, wheelchairSpaces, companionSeats and optional extras.
   * :return: The reason it is refused, or "" when it can go ahead.
   */
  problem(request) {
    const performance = this.find(request.performanceId);
    if (!performance) {
      return "There is no such performance. Use an id from find_performances.";
    }
    const ahead = AccessFacts.daysBetween(this.today, performance.date);
    if (ahead < 0) {
      return "That performance has already happened.";
    }
    if (ahead > PlayhouseStore.DAYS_AHEAD) {
      return `Requests open ${PlayhouseStore.DAYS_AHEAD} days ahead.`;
    }
    const spaces = request.wheelchairSpaces ?? 0;
    const companions = request.companionSeats ?? 0;
    if (!Number.isInteger(spaces) || spaces < 0 || spaces > 2 || !Number.isInteger(companions) || companions < 0 || companions > 2) {
      return "A request can have up to 2 wheelchair spaces and up to 2 companion seats.";
    }
    if (spaces + companions === 0) {
      return "Ask for at least one wheelchair space or companion seat.";
    }
    if (spaces > performance.wheelchairSpacesLeft) {
      return `Only ${performance.wheelchairSpacesLeft} wheelchair spaces are left at ${performance.time} on ${performance.dateText}.`;
    }
    if (companions > performance.companionSeatsLeft) {
      return `Only ${performance.companionSeatsLeft} companion seats are left at ${performance.time} on ${performance.dateText}.`;
    }
    return "";
  }

  /**
   * Check the visitor's own details.
   *
   * :param details: name and email.
   * :return: Error text by field name, empty when all is fine.
   */
  detailErrors(details) {
    const errors = {};
    const name = String(details.name || "").trim();
    const email = String(details.email || "").trim();
    if (name.length < 2 || name.length > 80) {
      errors.name = "Enter your name, as the box office should greet you.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      errors.email = "Enter an email address, such as you@example.org, so the box office can confirm.";
    }
    return errors;
  }

  /**
   * Describe a request in plain lines, as the form and the window show it.
   *
   * :param request: The request.
   * :return: The lines.
   */
  summaryLines(request) {
    const performance = this.find(request.performanceId);
    const lines = [
      `${performance.title}, ${performance.dateText} at ${performance.time}${performance.featureText.length ? ` (${performance.featureText.join(", ")})` : ""}.`,
      `${request.wheelchairSpaces || 0} wheelchair space${request.wheelchairSpaces === 1 ? "" : "s"} in row K and ${request.companionSeats || 0} companion seat${request.companionSeats === 1 ? "" : "s"} beside ${request.wheelchairSpaces === 1 ? "it" : "them"}.`,
    ];
    const extras = Object.entries(PlayhouseStore.EXTRAS).filter(([key]) => request[key] === true).map(([, text]) => text);
    if (extras.length) {
      lines.push(`Also: ${extras.join("; ")}.`);
    }
    lines.push(`Price: £${18 * (request.wheelchairSpaces || 0)}. Companions are free. Pay at the box office when we confirm.`);
    return lines;
  }

  /**
   * Record a request once its rules and the visitor's details pass.
   *
   * :param request: The request.
   * :param details: name and email.
   * :return: {ok: true, reference, summary} or {ok: false, reason, errors}.
   */
  submit(request, details) {
    const problem = this.problem(request);
    if (problem) {
      return {ok: false, reason: problem};
    }
    const errors = this.detailErrors(details);
    if (Object.keys(errors).length) {
      return {ok: false, reason: Object.values(errors).join(" "), errors: errors};
    }
    const performance = this.find(request.performanceId);
    const reference = `GSP-${(PlayhouseStore.hash(`${request.performanceId}|${Date.now()}|${Math.random()}`) % 46656).toString(36).toUpperCase().padStart(3, "0")}${String(this.requests().length + 1).padStart(2, "0")}`;
    const record = {
      reference: reference,
      performanceId: performance.id,
      when: `${performance.dateText} at ${performance.time}`,
      wheelchairSpaces: request.wheelchairSpaces || 0,
      companionSeats: request.companionSeats || 0,
      extras: Object.keys(PlayhouseStore.EXTRAS).filter(key => request[key] === true),
      name: String(details.name).trim(),
      email: String(details.email).trim(),
      sent: new Date().toISOString(),
    };
    this.saveRequests([...this.requests(), record]);
    return {
      ok: true,
      reference: reference,
      summary: `${record.wheelchairSpaces} wheelchair space(s) and ${record.companionSeats} companion seat(s) for ${performance.title}, ${record.when}. The box office will email to confirm.`,
    };
  }
}
