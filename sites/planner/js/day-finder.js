// Find days that work: reads each venue's whole published access statement and the town's
// whole street survey once, through their action bridges, sending nothing at all, not even
// a date. Then it works out the next weeks on this device: every venue and every journey
// between them, for each day, with the visitor's needs and the plan's times.
import { AccessFacts } from "../kit/access-facts.js";
import { AccessMatch } from "../kit/access-match.js";
import { AccessRoute } from "../kit/access-route.js";
import { VenueDirectory } from "./venue-directory.js";
import { StreetsSource } from "./streets-source.js";
import { BridgeCheck } from "./bridge-check.js";
import { DayPlan } from "./day-plan.js";

export class DayFinder {
  /**
   * How many days ahead to look.
   */
  static DAYS = 28;

  /**
   * Overall results, best first. A closed venue counts as not working.
   */
  static RANK = {works: 0, care: 1, check: 2, no: 3, closed: 3};

  /**
   * A route verdict as a day result.
   */
  static LEG_TO_OVERALL = {fits: "works", partial: "care", unknown: "check", no: "no"};

  /**
   * Read every venue's whole statement and the street survey.
   *
   * :return: {venues: {id: payload}, survey, errors: [text]}.
   */
  static async load() {
    const venues = VenueDirectory.all();
    const streets = StreetsSource.get();
    const settled = await Promise.allSettled([
      ...venues.map(v => BridgeCheck.call(v, "get_access_statement", {}, "Find days that work")),
      BridgeCheck.call(streets, "get_street_survey", {}, "Find days that work"),
    ]);
    const data = {venues: {}, survey: null, errors: []};
    venues.forEach((v, i) => {
      if (settled[i].status === "fulfilled") {
        data.venues[v.id] = settled[i].value;
      } else {
        data.errors.push(BridgeCheck.reason(settled[i].reason, v.host));
      }
    });
    const last = settled[settled.length - 1];
    if (last.status === "fulfilled") {
      data.survey = last.value;
    } else {
      data.errors.push(BridgeCheck.reason(last.reason, streets.host));
    }
    return data;
  }

  /**
   * Work out one day: a trial plan with that day's facts and streets, the plan's times,
   * and the visitor's needs.
   *
   * :param data: From load().
   * :param needs: The visitor's needs.
   * :param plan: The current day plan, for today's date and the times.
   * :param date: The ISO date.
   * :return: The day's row.
   */
  static day(data, needs, plan, date) {
    const trial = new DayPlan(plan.today);
    trial.setDate(date);
    const row = {date: date, dateText: AccessFacts.dateText(date), venues: {}, legs: [], issues: []};
    for (const venue of VenueDirectory.all()) {
      trial.setTime(venue.id, plan.stops.get(venue.id).time);
      const payload = data.venues[venue.id];
      let facts = null;
      try {
        facts = payload ? AccessFacts.fromStatement(payload, date, {today: plan.today}) : null;
      } catch {
        facts = null;
      }
      if (!facts || facts.ok === false) {
        row.venues[venue.id] = {overall: "check", overallText: "No facts"};
        row.issues.push(`${venue.name}: no facts`);
        continue;
      }
      trial.recordFacts(venue.id, facts, "worked out from its statement");
      const {result} = trial.evaluate(needs, venue.id);
      const worst = result.checks.filter(c => c.verdict !== "fits").sort((a, b) => ["no", "unknown", "partial"].indexOf(a.verdict) - ["no", "unknown", "partial"].indexOf(b.verdict));
      row.venues[venue.id] = {overall: result.overall, overallText: result.overallText, why: worst.slice(0, 2).map(c => c.label)};
      // One issue per check, so problems every day shares can be found and shown once.
      if (result.overall === "closed") {
        row.issues.push(`${venue.name}: not open that day`);
      } else {
        for (const check of worst) {
          row.issues.push(`${venue.name}: ${check.label.toLowerCase()} (${check.verdictText.toLowerCase()})`);
        }
      }
    }
    if (data.survey) {
      try {
        const net = AccessRoute.fromSurvey(data.survey, date, {today: plan.today});
        if (net.ok !== false) {
          trial.recordStreets(net, "worked out from its survey");
          row.legs = trial.legs(needs).legs.map(l => ({
            from: l.fromVenue, to: l.toVenue, verdict: l.verdict, verdictText: l.verdictText, overall: DayFinder.LEG_TO_OVERALL[l.verdict],
          }));
          for (const leg of row.legs.filter(l => l.verdict !== "fits")) {
            row.issues.push(`Getting from ${VenueDirectory.byId(leg.from).name} to ${VenueDirectory.byId(leg.to).name} (${leg.verdictText.toLowerCase()})`);
          }
        }
      } catch {
        // No streets that day: the route column says so.
      }
    }
    const results = [...Object.values(row.venues).map(v => v.overall), ...row.legs.map(l => l.overall)];
    row.overall = results.reduce((worst, r) => (DayFinder.RANK[r] > DayFinder.RANK[worst] ? r : worst), "works");
    if (row.overall === "closed") {
      row.overall = "no";
    }
    row.overallText = AccessMatch.OVERALL[row.overall];
    row.routes = row.legs.length
      ? row.legs.reduce((worst, l) => (DayFinder.RANK[l.overall] > DayFinder.RANK[worst] ? l.overall : worst), "works")
      : null;
    return row;
  }

  /**
   * Work out the coming days.
   *
   * :param data: From load().
   * :param needs: The visitor's needs.
   * :param plan: The current day plan.
   * :param options: weekendsOnly, to keep Saturdays and Sundays only.
   * :return: The rows, in date order.
   */
  static days(data, needs, plan, options = {}) {
    const rows = [];
    for (let i = 0; i < DayFinder.DAYS; i++) {
      const date = AccessFacts.addDays(plan.today, i);
      if (options.weekendsOnly && !["Sat", "Sun"].includes(AccessFacts.dayName(date))) {
        continue;
      }
      rows.push(DayFinder.day(data, needs, plan, date));
    }
    return rows;
  }

  /**
   * How much goes wrong on a day: each venue or journey that does not work counts most,
   * then each one not known, then each one to take care with. A need no venue meets on
   * any day, such as a Changing Places toilet a café never has, adds the same to every day,
   * so the days still sort by what does change: lifts, works, performances.
   *
   * :param row: A day from day().
   * :return: The score; 0 when everything works.
   */
  static score(row) {
    // A venue that is closed that day cannot be visited at all: that counts most of all.
    const weight = {works: 0, care: 1, check: 10, no: 100, closed: 1000};
    return [...Object.values(row.venues).map(v => v.overall), ...row.legs.map(l => l.overall)]
      .reduce((sum, overall) => sum + (weight[overall] ?? 10), 0);
  }

  /**
   * The problems every day shares, such as a facility a venue never has. Shown once, so
   * each day lists only what is different about it.
   *
   * :param rows: From days().
   * :return: The shared problems.
   */
  static common(rows) {
    if (!rows.length) {
      return [];
    }
    return rows[0].issues.filter(issue => rows.every(r => r.issues.includes(issue)));
  }

  /**
   * The best days: fewest problems first, then soonest. When no day works for everything,
   * these are the days that come closest, each marked closest: true.
   *
   * :param rows: From days().
   * :param count: How many to keep.
   * :return: The rows.
   */
  static best(rows, count = 5) {
    return rows.slice()
      .sort((a, b) => DayFinder.score(a) - DayFinder.score(b) || a.date.localeCompare(b.date))
      .slice(0, count)
      .map(r => ({...r, closest: !(r.overall === "works" || r.overall === "care")}));
  }
}
