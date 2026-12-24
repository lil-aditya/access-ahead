// Find days that work, the example day, and planning a found day.
// Its methods join the planner page's (see planner-page.js), so `this` is the page.
import { AccessFacts } from "../../kit/access-facts.js";
import { AccessMatch } from "../../kit/access-match.js";
import { AccessRoute } from "../../kit/access-route.js";
import { VenueDirectory } from "../venue-directory.js";
import { DayFinder } from "../day-finder.js";
import { el, busy, counted } from "../page-helpers.js";

export class Days {
  // ----- Find days that work -----

  /**
   * Read every site's whole published data once, with no AI, and work out the coming days.
   */
  async findDays() {
    if (this.finder.status === "asking") {
      return;
    }
    this.finder.status = "asking";
    this.finder.note = "Reading each site's published facts…";
    this.renderAll();
    const data = await DayFinder.load();
    this.finder.data = data;
    this.finder.status = data.errors.length ? "error" : "received";
    this.finder.note = data.errors.length ? `Some sites could not be read: ${data.errors.join("; ")}` : "";
    this.renderAll();
    const best = DayFinder.best(this.finder.rows || []);
    this.announce(!best.length ? "No days to show." : best[0].closest
      ? `No day works for everything. The closest is ${best[0].dateText}.`
      : `The best day is ${best[0].dateText}: ${best[0].overallText.toLowerCase()}.`);
  }

  /**
   * The example a first-time visitor, or a judge, can try in one press.
   */
  static EXAMPLE_NEEDS = {mobility: "powered_wheelchair", chairWidthCm: 68, accessibleToilet: true, changingPlaces: true, quiet: true, companion: true};

  /**
   * Show the whole planner working in one press, with no key: example needs, every site's
   * published facts read once, the best day of the next four weeks, its verdicts and routes,
   * and its times planned. A visitor's own needs are never replaced: with needs on the form,
   * the button asks them to forget them first.
   */
  async showExample() {
    const note = this.doc.querySelector("#try-example-note");
    if (this.doc.querySelector("#try-example").getAttribute("aria-disabled") === "true") {
      return;
    }
    if (!AccessMatch.isEmpty(this.store.needs)) {
      note.textContent = "Your own needs are on the form, so the example would replace them. Press Forget my needs first, or press Find days that work below to see your own best days.";
      this.announce(note.textContent);
      return;
    }
    const button = this.doc.querySelector("#try-example");
    busy(button, true);
    try {
      this.store.set(Days.EXAMPLE_NEEDS);
      this.writeNeedsForm();
      note.textContent = "Reading each site's published facts…";
      await this.findDays();
      const best = DayFinder.best(this.finder.rows || []);
      if (!best.length) {
        note.textContent = this.finder.note || "The sites could not be read. Try again in a moment.";
        return;
      }
      this.planDay(best[0].date);
      const found = this.plan.schedule(this.store.needs, {keepTimes: false, startAfter: "09:00"});
      this.keepSchedule(found, false);
      if (found.day?.ok) {
        this.useSchedule();
      }
      this.renderAll();
      note.textContent = `The example is filled in for ${AccessFacts.dateText(best[0].date)}: each venue's verdict, the routes and the times are below. Press Forget my needs to start your own.`;
      this.announce(note.textContent);
      this.doc.querySelector("#day-heading").scrollIntoView({block: "start"});
    } finally {
      busy(button, false);
    }
  }

  /**
   * Make one of the found days the plan's day, with every venue's facts and the streets for
   * it, worked out from the data already read: no site is asked again.
   *
   * :param date: The ISO date.
   */
  planDay(date) {
    const data = this.finder.data;
    if (!data || this.plan.setDate(date)) {
      return;
    }
    for (const venue of VenueDirectory.all()) {
      try {
        const facts = data.venues[venue.id] ? AccessFacts.fromStatement(data.venues[venue.id], date, {today: this.plan.today}) : null;
        if (facts && facts.ok !== false) {
          this.plan.recordFacts(venue.id, facts, "worked out from its published statement");
        }
      } catch {
        this.plan.setStatus(venue.id, "error", `${venue.name}'s statement could not be read.`);
      }
    }
    try {
      const net = data.survey ? AccessRoute.fromSurvey(data.survey, date, {today: this.plan.today}) : null;
      if (net && net.ok !== false) {
        this.plan.recordStreets(net, "worked out from its published survey");
      }
    } catch {
      this.plan.setStreetsStatus("error", "The street survey could not be read.");
    }
    this.renderAll();
    this.announce(`Your day is now ${AccessFacts.dateText(date)}.`);
    // The button pressed is rebuilt with the list of days: keep keyboard focus on the day.
    const heading = this.doc.querySelector("#day-heading");
    heading.tabIndex = -1;
    heading.focus();
  }


  /**
   * Render the found days: the best ones with a button each, and every day in a table.
   */
  renderDays() {
    const status = this.doc.querySelector("#find-status");
    status.textContent = ["asking", "error"].includes(this.finder.status) ? this.finder.note : "";
    status.className = `venue-status status-${this.finder.status}`;
    busy(this.doc.querySelector("#find-days"), this.finder.status === "asking");
    const box = this.doc.querySelector("#days-result");
    box.replaceChildren();
    if (!this.finder.data) {
      return;
    }
    this.finder.rows = DayFinder.days(this.finder.data, this.store.needs, this.plan, {weekendsOnly: this.doc.querySelector("#find-weekends").checked});
    const rows = this.finder.rows;
    const counts = {};
    for (const r of rows) {
      counts[r.overallText] = (counts[r.overallText] || 0) + 1;
    }
    box.append(el("p", `${rows.length} days looked at: ${Object.entries(counts).map(([k, v]) => counted(v, k)).join(", ")}.`, "tally"));
    const best = DayFinder.best(rows);
    // What every listed day shares is shown once; each day then lists only what differs.
    const common = DayFinder.common(best);
    if (best.length && best[0].closest) {
      box.append(el("p", "No day in the next four weeks works for everything. These days come closest.", "hint"));
    }
    if (common.length) {
      box.append(el("p", `On each of these days: ${common.join("; ")}.`, "common-issues"));
    }
    if (best.length) {
      const list = el("ol", "", "best-days");
      for (const r of best) {
        const li = el("li", "", `best-day best-${r.closest ? "closest" : r.overall}`);
        const head = el("p", "", "best-head");
        head.append(el("strong", r.dateText), el("span", r.overallText, `overall overall-${r.overall}`));
        li.append(head);
        const own = r.issues.filter(issue => !common.includes(issue));
        li.append(el("p", own.length ? own.join("; ") : common.length ? "Nothing else in the way." : "Everything works.", "hint"));
        const button = el("button", `Plan ${r.dateText}`, "secondary");
        button.type = "button";
        button.addEventListener("click", () => this.planDay(r.date));
        li.append(button);
        list.append(li);
      }
      box.append(list);
    }
    const details = el("details", "", "days-table");
    details.append(el("summary", `Every day in the next four weeks${this.doc.querySelector("#find-weekends").checked ? " (weekends)" : ""}`));
    const wrap = el("div", "", "table-wrap");
    const table = el("table");
    const head = el("tr");
    for (const text of ["Day", ...VenueDirectory.all().map(v => v.name), "Getting around", "Overall"]) {
      const th = el("th", text);
      th.scope = "col";
      head.append(th);
    }
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    const mark = overall => ({works: "✓", care: "!", check: "?", no: "✗", closed: "✗"}[overall] || "–");
    for (const r of rows) {
      const tr = el("tr");
      const th = el("th", r.dateText);
      th.scope = "row";
      tr.append(th);
      for (const v of VenueDirectory.all()) {
        const cell = r.venues[v.id];
        tr.append(el("td", `${mark(cell.overall)} ${cell.overallText}`, `cell-${cell.overall}`));
      }
      tr.append(el("td", r.routes ? `${mark(r.routes)} ${AccessMatch.OVERALL[r.routes]}` : "No streets", r.routes ? `cell-${r.routes}` : ""));
      tr.append(el("td", `${mark(r.overall)} ${r.overallText}`, `cell-${r.overall}`));
      body.append(tr);
    }
    table.append(thead, body);
    wrap.append(table);
    details.append(wrap);
    box.append(details);
  }
}
