// Plan the times for me: the scheduler's options, the worked-out day as a timeline, and
// the plan_times action.
// Its methods join the planner page's (see planner-page.js), so `this` is the page.
import { AccessFacts } from "../../kit/access-facts.js";
import { AccessSchedule } from "../../kit/access-schedule.js";
import { VenueDirectory } from "../venue-directory.js";
import { el, busy, duration } from "../page-helpers.js";

export class Schedule {
  // ----- Plan the times for me -----

  /**
   * Read the scheduler's options from the page.
   */
  scheduleOptions() {
    const value = id => this.doc.querySelector(id).value;
    return {
      startAfter: value("#sched-start"),
      doneBy: value("#sched-end"),
      restMinutes: value("#sched-rest"),
      maxOutHours: value("#sched-hours") || null,
      keepTimes: this.doc.querySelector("#sched-keep").checked,
    };
  }

  /**
   * Work out the day's times when the visitor presses the button. Facts or streets missing
   * for the date are asked for first, by hand, sending only the date.
   */
  async planTimesByHand() {
    if (this.scheduleStatus.status === "asking") {
      return;
    }
    this.scheduleStatus = {status: "asking", note: `Working out the times for ${AccessFacts.dateText(this.plan.date)}…`};
    this.renderSchedule();
    let found = this.plan.schedule(this.store.needs, this.scheduleOptions());
    if (found.missing.length || !found.streets) {
      this.scheduleStatus = {status: "asking", note: "Asking the sites for the day's facts first, with only the date…"};
      this.renderSchedule();
      await Promise.all([
        ...found.missing.map(id => this.checkByHand(id, "Plan the times for me needed its facts for the day")),
        ...(found.streets ? [] : [this.checkStreetsByHand("Plan the times for me needed the streets for the day")]),
      ]);
      found = this.plan.schedule(this.store.needs, this.scheduleOptions());
    }
    this.keepSchedule(found, false);
    this.renderAll();
    const day = found.day;
    this.announce(day?.ok
      ? `A plan for ${AccessFacts.dateText(this.plan.date)}: ${day.visits.map(v => `${v.name} at ${v.start}`).join(", ")}. Press Use these times to put them on your cards.`
      : this.scheduleStatus.note);
  }

  /**
   * Keep a worked-out day for the page, or say why there is none.
   *
   * :param found: DayPlan.schedule's result.
   * :param applied: True when its times are already on the cards.
   */
  keepSchedule(found, applied) {
    const names = found.missing.map(id => VenueDirectory.byId(id).name);
    if (!found.day) {
      this.schedule = null;
      this.scheduleStatus = {status: "error", note: `No facts for ${AccessFacts.dateText(this.plan.date)} yet${names.length ? ` from ${names.join(", ")}` : ""}: ask the sites first.`};
      return;
    }
    this.schedule = {day: found.day, missing: names, streets: found.streets, date: this.plan.date, needsKey: JSON.stringify(this.store.needs), applied: applied};
    this.scheduleStatus = found.day.ok
      ? {status: "received", note: ""}
      : {status: "error", note: found.day.notes[0] || "No times work for these stops on this day: try a longer day, or another date."};
  }

  /**
   * Put the worked-out times on the cards.
   */
  useSchedule() {
    if (!this.schedule?.day?.ok) {
      return;
    }
    this.plan.applySchedule(this.schedule.day);
    this.schedule.applied = true;
    this.renderAll();
    this.announce(`Times set: ${this.schedule.day.visits.map(v => `${v.name} at ${v.start}`).join(", ")}.`);
  }

  /**
   * Work out and set the day's times, as the plan_times action does. Asks no site: when
   * facts for the date are missing, says which.
   *
   * :param args: startAfter, doneBy, restMinutes, maxOutHours, keepTimes.
   * :return: The day in short, or {ok: false, reason}.
   */
  planTimes(args = {}) {
    const found = this.plan.schedule(this.store.needs, args);
    if (found.missing.length) {
      const names = found.missing.map(id => VenueDirectory.byId(id).name);
      return {ok: false, reason: `No facts for ${AccessFacts.dateText(this.plan.date)} yet from ${names.join(", ")}: ask for them for ${this.plan.date} first, then call this again.`};
    }
    this.keepSchedule(found, false);
    if (!found.day.ok) {
      this.renderAll();
      return {ok: false, reason: this.scheduleStatus.note, leftOut: found.day.left.map(l => `${l.name}: ${l.why}`)};
    }
    this.useSchedule();
    return {ok: true, ...this.scheduleSummary()};
  }

  /**
   * Say where the toilet the visitor needs is on their day, and the longest time without it.
   *
   * :param t: The scheduler's toilets.
   * :return: The text.
   */
  static toiletText(t) {
    const need = t.need.charAt(0).toUpperCase() + t.need.slice(1);
    const parts = [t.at.length
      ? `${need} on your day: ${t.at.map(a => `${a.name}, ${a.from}–${a.to}`).join("; ")}.`
      : `No stop on your day has a ${t.need}.`];
    if (t.longestGap) {
      const g = t.longestGap;
      parts.push(`Longest time without one: ${g.from}–${g.to}, ${duration(g.minutes)}${g.during.length ? `, at ${g.during.join(" and ")}` : ", between stops"}.`);
    }
    for (const n of t.nearest) {
      parts.push(`Nearest to ${n.name}: ${n.nearest.replace(/[.\s]+$/, "")}.`);
    }
    if (t.notKnown.length) {
      parts.push(`${t.notKnown.join(" and ")} ${t.notKnown.length === 1 ? "does" : "do"} not say whether ${t.notKnown.length === 1 ? "it has" : "they have"} one.`);
    }
    return parts.join(" ");
  }

  /**
   * The worked-out day as the assistant reads it.
   */
  scheduleSummary() {
    const s = this.schedule;
    if (!s) {
      return "Not worked out yet: call website_plan_times, or the visitor can press Plan the times for me.";
    }
    const day = s.day;
    return {
      date: s.date,
      timesOnCards: s.applied,
      outFor: day.ok ? `${day.dayStart}–${day.dayEnd} (${duration(day.outMinutes)})` : null,
      stops: day.visits.map((v, i) => ({
        venue: v.name, arrive: v.arrive, start: v.start, end: v.end, why: v.why,
        journeyNext: day.legs[i] ? `${day.legs[i].minutes} min${day.legs[i].assumed ? " (assumed)" : ""}, ${day.legs[i].verdictText}` : null,
      })),
      leftOut: day.left.map(l => `${l.name}: ${l.why}`),
      toilets: day.toilets ? Schedule.toiletText(day.toilets) : undefined,
      notes: day.notes,
      streetsChecked: s.streets,
    };
  }

  /**
   * Render the worked-out day as a timeline, with the button that puts it on the cards.
   * A day worked out for another date or other needs is dropped.
   */
  renderSchedule() {
    const status = this.doc.querySelector("#schedule-status");
    const box = this.doc.querySelector("#schedule-result");
    const s = this.schedule;
    if (s && (s.date !== this.plan.date || s.needsKey !== JSON.stringify(this.store.needs))) {
      // Times worked out for another day or other needs no longer hold: say so.
      this.schedule = null;
      this.scheduleStatus = {status: "stale", note: s.date !== this.plan.date
        ? "The date changed since the times were planned. Press Plan the times for me again."
        : "The needs changed since the times were planned. Press Plan the times for me again to plan for them."};
    } else if (s?.applied && s.day.visits.some(v => this.plan.stops.get(v.id)?.time !== v.start)) {
      // The visitor changed a time by hand: their times are on the cards.
      this.schedule = null;
      this.scheduleStatus = {status: "idle", note: ""};
    }
    status.textContent = ["asking", "error", "stale"].includes(this.scheduleStatus.status) ? this.scheduleStatus.note : "";
    status.className = `venue-status status-${this.scheduleStatus.status}`;
    busy(this.doc.querySelector("#plan-times"), this.scheduleStatus.status === "asking");
    box.replaceChildren();
    const day = this.schedule?.day;
    if (!day) {
      return;
    }
    if (day.ok) {
      box.append(el("p", `Out ${day.dayStart}–${day.dayEnd}, ${duration(day.outMinutes)}, ${day.visits.length} ${day.visits.length === 1 ? "stop" : "stops"}.`, "schedule-head"));
      const list = el("ol", "", "timeline");
      list.setAttribute("aria-label", `Your day, ${AccessFacts.dateText(this.schedule.date)}`);
      day.visits.forEach((v, i) => {
        const li = el("li", "", "tl-stop");
        const when = v.arrive !== v.start ? `Arrive ${v.arrive} · ${v.start}–${v.end}` : `${v.start}–${v.end}`;
        li.append(el("p", when, "tl-time"), el("p", v.name, "tl-name"));
        const why = el("ul", "", "tl-why");
        for (const w of v.why) {
          why.append(el("li", w));
        }
        if (day.toilets && v.toilet === true) {
          why.append(el("li", `Has a ${day.toilets.need}.`, "tl-has-toilet"));
        }
        li.append(why);
        list.append(li);
        const leg = day.legs[i];
        if (leg) {
          const next = day.visits[i + 1];
          const free = AccessSchedule.toMinutes(next.arrive) - AccessSchedule.toMinutes(v.end) - leg.minutes;
          const getting = leg.verdict === "no"
            ? `No way you can use to ${next.name}: about ${leg.minutes} min allowed for another, such as the bus`
            : `${leg.assumed ? "About " : ""}${leg.minutes} min to ${next.name}${leg.assumed ? ", route not checked yet" : `, ${leg.verdictText.toLowerCase()}`}`;
          list.append(el("li", `${getting}${free > 0 ? `, then ${duration(free)} free` : ""}.`, `tl-leg v-${leg.verdict}`));
        }
      });
      box.append(list);
      if (day.toilets) {
        box.append(el("p", Schedule.toiletText(day.toilets), "tl-toilets"));
      }
    }
    if (day.left.length) {
      const left = el("ul", "", "tl-left");
      for (const l of day.left) {
        left.append(el("li", `Left out: ${l.name}. ${l.why}`));
      }
      box.append(left);
    }
    const notes = [...day.notes];
    if (this.schedule.missing.length) {
      notes.push(`No facts yet from ${this.schedule.missing.join(", ")}, so it is not in this plan.`);
    }
    if (notes.length) {
      const ul = el("ul", "", "tl-notes");
      for (const n of notes) {
        ul.append(el("li", n));
      }
      box.append(ul);
    }
    if (day.ok) {
      const actions = el("div", "", "schedule-actions");
      if (this.schedule.applied) {
        actions.append(el("p", "These times are on your cards, and the day below is in this order.", "hint"));
      } else {
        const use = el("button", "Use these times", "primary");
        use.type = "button";
        use.id = "use-times";
        use.addEventListener("click", () => {
          this.useSchedule();
          // The button is gone now: keep keyboard focus on the day it planned.
          const head = this.doc.querySelector("#schedule-result .schedule-head");
          if (head) {
            head.tabIndex = -1;
            head.focus();
          }
        });
        actions.append(use, el("p", "Puts each time on its venue's card. You can change any of them there.", "hint"));
      }
      box.append(actions);
    }
  }
}
