// Access Ahead's page: the needs form, the day plan with one card per venue, and the page
// object (App.page) the assistant's actions and the facts observer use.
//
// Needs never leave this page. A venue is only ever asked for its facts for a date; the
// facts it returns are checked against the needs here, in code (kit/access-match.js).
import { AccessFacts } from "../kit/access-facts.js";
import { AccessMatch } from "../kit/access-match.js";
import { AccessRoute } from "../kit/access-route.js";
import { AccessMap } from "../kit/access-map.js";
import { AccessSchedule } from "../kit/access-schedule.js";
import { VenueDirectory } from "./venue-directory.js";
import { StreetsSource } from "./streets-source.js";
import { NeedsStore } from "./needs-store.js";
import { DayPlan } from "./day-plan.js";
import { BridgeCheck } from "./bridge-check.js";
import { DayFinder } from "./day-finder.js";
import { DayExport } from "./day-export.js";
import { DayLink } from "./day-link.js";
import { VenueAdder } from "./venue-adder.js";
import { DayVoice } from "./day-voice.js";
import { SITES } from "../config.js";

export class App {
  /**
   * The one page object. site-actions.js, site.js and the facts observer use it.
   */
  static page = null;
}

/**
 * Small DOM helpers that never parse HTML.
 */
function el(tag, text = "", className = "") {
  const element = document.createElement(tag);
  if (text) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

const MARKS = {fits: "✓", partial: "!", no: "✗", unknown: "?"};

/**
 * Mark a button busy, or not. A disabled button loses keyboard focus, so a busy one stays
 * enabled, says aria-disabled, and its handler ignores presses until the work is done.
 */
function busy(button, on) {
  button.setAttribute("aria-disabled", on ? "true" : "false");
}

/**
 * A small count in words, as the buttons say it: "four", "five".
 */
function inWords(n) {
  return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"][n] || String(n);
}

/**
 * Minutes in words: "45 min", "1 h", "2 h 10 min".
 */
function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/**
 * An overall result with a count, in words: "1 works for you", "3 don't work for you".
 */
function counted(count, overallText) {
  const plural = {
    "Works for you": "work for you",
    "Works, with care": "work, with care",
    "Check first": "need checking first",
    "Doesn't work for you": "don't work for you",
    "Not open that day": "aren't open that day",
  };
  return `${count} ${count === 1 ? overallText.toLowerCase() : plural[overallText] || overallText.toLowerCase()}`;
}

export class PlannerPage {
  /**
   * :param doc: The page's document.
   * :param store: The needs store.
   * :param plan: The day plan.
   */
  constructor(doc, store, plan) {
    this.doc = doc;
    this.store = store;
    this.plan = plan;
    this.cards = new Map();
    // Find days that work: the sites' whole published data, and each day worked out here.
    this.finder = {data: null, rows: null, status: "idle", note: ""};
    // Plan the times for me: the last worked-out day, for the date and needs it was made for.
    this.schedule = null;
    this.scheduleStatus = {status: "idle", note: ""};
  }

  /**
   * Render the page and wire its controls.
   */
  start() {
    this.form = this.doc.querySelector("#needs-form");
    this.writeNeedsForm();
    this.form.addEventListener("input", () => this.onNeedsInput());
    this.form.addEventListener("change", () => this.onNeedsInput());
    this.form.addEventListener("submit", event => event.preventDefault());
    const remember = this.doc.querySelector("#remember");
    remember.checked = this.store.remember;
    remember.addEventListener("change", () => {
      this.store.setRemember(remember.checked);
      VenueDirectory.save(NeedsStore.defaultStorage(), remember.checked);
    });
    this.doc.querySelector("#forget").addEventListener("click", () => {
      this.store.forget();
      this.writeNeedsForm();
      this.renderPeople();
      this.renderAll();
      this.announce("Your needs are forgotten on this device.");
    });
    const date = this.doc.querySelector("#plan-date");
    date.min = this.plan.today;
    date.max = AccessFacts.addDays(this.plan.today, AccessFacts.MAX_DAYS_AHEAD);
    date.addEventListener("change", () => {
      if (!this.plan.setDate(date.value)) {
        this.renderAll();
      }
    });
    for (const button of this.doc.querySelectorAll("[data-quick-date]")) {
      button.addEventListener("click", () => {
        const target = button.dataset.quickDate === "today" ? this.plan.today : DayPlan.nextSaturday(this.plan.today);
        this.plan.setDate(target);
        this.renderAll();
      });
    }
    this.doc.querySelector("#ask-all").addEventListener("click", () => this.askAllByHand());
    const streets = StreetsSource.get();
    this.doc.querySelector("#add-venue-form").addEventListener("submit", event => {
      event.preventDefault();
      this.addVenueByHand();
    });
    if (SITES.library) {
      this.doc.querySelector("#add-venue-example").textContent = `Such as ${new URL(SITES.library).host}, or any venue's address.`;
    }
    this.doc.querySelector("#ask-streets").addEventListener("click", () => this.checkStreetsByHand());
    this.doc.querySelector("#find-days").addEventListener("click", () => this.findDays());
    this.doc.querySelector("#try-example").addEventListener("click", () => this.showExample());
    this.doc.querySelector("#add-person-form").addEventListener("submit", event => {
      event.preventDefault();
      this.addPersonByHand();
    });
    this.doc.querySelector("#plan-times").addEventListener("click", () => this.planTimesByHand());

    this.doc.querySelector("#export-ics").addEventListener("click", () => this.downloadCalendar());
    this.doc.querySelector("#builder-link").href = `${SITES.builder}/`;
    this.doc.querySelector("#print-day").addEventListener("click", () => window.print());
    this.doc.querySelector("#share-day").addEventListener("click", () => this.shareDay());
    this.doc.querySelector("#read-day").addEventListener("click", () => this.readDay());
    window.addEventListener("hashchange", () => {
      this.openSharedDay(window.location.hash);
      this.openAddLink(window.location.hash);
    });
    // A printout shows everything: open the folded parts while printing, then put them back.
    window.addEventListener("beforeprint", () => {
      this.printOpened = [...this.doc.querySelectorAll("#day details:not([open])")];
      for (const d of this.printOpened) {
        d.open = true;
      }
    });
    window.addEventListener("afterprint", () => {
      for (const d of this.printOpened || []) {
        d.open = false;
      }
    });
    this.doc.querySelector("#find-weekends").addEventListener("change", () => this.renderAll());
    this.doc.querySelector("#ask-streets-note").textContent = `Contacts ${streets.host} and sends only the date. The route is worked out here.`;
    this.buildCards();
    this.renderAll();
    this.openSharedDay(window.location.hash);
    this.openAddLink(window.location.hash);
  }

  /**
   * The hosts the page contacts when it asks every site.
   */
  siteHosts() {
    return [...VenueDirectory.all().map(v => v.host), StreetsSource.get().host].join(", ");
  }

  /**
   * Say on the buttons and their notes which sites they contact: the list grows when the
   * visitor adds a venue.
   */
  renderSiteNotes() {
    const hosts = this.siteHosts();
    this.doc.querySelector("#ask-all").textContent = `Ask all ${inWords(VenueDirectory.all().length + 1)} sites`;
    this.doc.querySelector("#ask-all-note").textContent = `Contacts ${hosts}, and sends each only the date.`;
    this.doc.querySelector("#find-days-note").textContent = `Reads each site's whole published facts once (${hosts}) and works out the next four weeks here. It sends nothing at all, not even a date.`;
    this.doc.querySelector("#plan-times-note").textContent = `Works out the best order and times for your stops on this device: each venue's hours and performances, quiet times and sessions you need, the journeys between them at your pace, and a rest between stops. If facts for the day are missing, it first asks the sites (${hosts}), sending each only the date.`;
    const full = VenueDirectory.added.length >= VenueDirectory.MAX_ADDED;
    busy(this.doc.querySelector("#add-venue-button"), full || this.adding === true);
    if (full && !this.adding) {
      this.setAddStatus("idle", `You have added ${VenueDirectory.MAX_ADDED} venues, the most a day can hold. Remove one to add another.`);
    }
  }

  // ----- Venues added by address -----

  /**
   * Show what happened to the last address.
   */
  setAddStatus(status, note) {
    const line = this.doc.querySelector("#add-venue-status");
    line.textContent = note;
    line.className = `venue-status status-${status}`;
  }

  /**
   * Add the venue at the address the visitor typed: check that it publishes access facts,
   * get its facts for the plan's date, and give it a card like the others.
   */
  async addVenueByHand() {
    const input = this.doc.querySelector("#venue-address");
    if (this.adding) {
      return;
    }
    this.adding = true;
    this.renderSiteNotes();
    this.setAddStatus("asking", `Checking ${input.value.trim() || "the address"}…`);
    try {
      const {entry, facts} = await VenueAdder.inspect(input.value, this.plan.date);
      const venue = VenueDirectory.add(entry);
      VenueDirectory.save(NeedsStore.defaultStorage(), this.store.remember);
      this.plan.addStop(venue.id);
      this.plan.recordFacts(venue.id, facts, "asked by you");
      this.buildCard(venue);
      this.venuesChanged();
      input.value = "";
      const {result} = this.plan.evaluate(this.store.needs, venue.id);
      this.setAddStatus("received", `Added ${venue.name}, from ${venue.host}.`);
      this.announce(`${venue.name} added: ${result ? result.overallText : "facts received"}.`);
    } catch (error) {
      this.setAddStatus("error", error.message);
      this.announce(error.message);
    } finally {
      this.adding = false;
      this.renderAll();
    }
  }

  /**
   * Take an added venue out of the plan and off this device.
   *
   * :param venueId: The venue.
   */
  removeVenue(venueId) {
    const venue = VenueDirectory.byId(venueId);
    if (!venue?.added) {
      return;
    }
    VenueDirectory.remove(venueId);
    VenueDirectory.save(NeedsStore.defaultStorage(), this.store.remember);
    this.plan.removeStop(venueId);
    this.cards.get(venueId)?.card.remove();
    this.cards.delete(venueId);
    this.venuesChanged();
    this.setAddStatus("idle", "");
    this.renderAll();
    this.announce(`${venue.name} is no longer in your plan.`);
    this.doc.querySelector("#venue-address").focus();
  }

  /**
   * When the venues change, days and times worked out for the old list no longer hold.
   */
  venuesChanged() {
    this.finder = {data: null, rows: null, status: "idle", note: ""};
    this.schedule = null;
    this.scheduleStatus = {status: "idle", note: ""};
  }

  /**
   * Open a link such as a venue's own "Add us to Access Ahead": #add=<address>. It only
   * fills in the address; nothing is contacted until the visitor presses Add.
   *
   * :param hash: The address's fragment.
   */
  openAddLink(hash) {
    const match = /^#add=([^&]{1,300})$/.exec(hash || "");
    if (!match) {
      return;
    }
    let address = "";
    try {
      address = decodeURIComponent(match[1]);
    } catch {
      return;
    }
    const input = this.doc.querySelector("#venue-address");
    input.value = address.slice(0, 300);
    this.setAddStatus("idle", "A venue's link filled in its address. Press Add to check it: nothing has been contacted yet.");
    input.focus();
  }

  /**
   * Ask every added venue for its facts for the plan's date, when it has none for it yet.
   * The visitor added each one, and was told it would be asked with the others.
   */
  async askAddedVenues() {
    const waiting = VenueDirectory.all().filter(v => v.added).filter(v => {
      const stop = this.plan.stops.get(v.id);
      return stop && stop.status !== "asking" && (!stop.facts || stop.facts.date !== this.plan.date);
    });
    await Promise.all(waiting.map(v => this.checkByHand(v.id)));
  }

  // ----- Needs -----

  /**
   * Put the stored needs into the form.
   */
  writeNeedsForm() {
    const needs = this.store.person.needs;
    const f = this.form.elements;
    this.doc.querySelector("#needs-heading").textContent = this.store.current === 0 ? "Your access needs" : `${this.store.person.label}'s access needs`;
    f.mobility.value = needs.mobility;
    f.chairWidthCm.value = needs.chairWidthCm ?? "";
    f.maxStepCm.value = needs.maxStepCm === null ? "" : String(needs.maxStepCm);
    f.maxWalkM.value = needs.maxWalkM ?? "";
    for (const radio of this.form.querySelectorAll('input[name="stairs"]')) {
      radio.checked = radio.value === needs.stairs;
    }
    for (const flag of Object.keys(AccessMatch.FLAGS)) {
      f[flag].checked = needs[flag];
    }
    this.toggleChairField();
    this.renderPeople();
  }

  // ----- Who's coming -----

  /**
   * Render the group: a button per person, the one the form shows pressed, and a way to
   * take the selected companion out.
   *
   * :param focusIndex: The person whose button should keep keyboard focus, if any.
   */
  renderPeople(focusIndex = null) {
    const list = this.doc.querySelector("#people-list");
    list.replaceChildren();
    this.store.people.forEach((person, index) => {
      const li = el("li");
      const button = el("button", person.label, "person");
      button.type = "button";
      button.setAttribute("aria-pressed", String(index === this.store.current));
      const count = AccessMatch.describe(person.needs).length;
      button.append(el("span", ` · ${count ? `${count} ${count === 1 ? "need" : "needs"}` : "no needs yet"}`, "person-count"));
      button.addEventListener("click", () => {
        this.store.select(index);
        this.writeNeedsForm();
        this.renderPeople(index);
        this.announce(`Showing ${index === 0 ? "your" : `${person.label}'s`} needs.`);
      });
      li.append(button);
      list.append(li);
      if (index === focusIndex) {
        button.focus();
      }
    });
    if (this.store.current > 0) {
      const li = el("li");
      const label = this.store.person.label;
      const remove = el("button", `Remove ${label}`, "secondary remove-person");
      remove.type = "button";
      remove.addEventListener("click", () => {
        this.store.removePerson(this.store.current);
        this.writeNeedsForm();
        this.renderAll();
        this.renderPeople(0);
        this.announce(`${label} is no longer in your group.`);
      });
      li.append(remove);
      list.append(li);
    }
  }

  /**
   * Add the person the visitor named, and show their needs on the form.
   */
  addPersonByHand() {
    const input = this.doc.querySelector("#person-label");
    const status = this.doc.querySelector("#people-status");
    try {
      const index = this.store.addPerson(input.value);
      this.store.select(index);
      input.value = "";
      status.textContent = "";
      status.className = "venue-status";
      this.writeNeedsForm();
      this.renderAll();
      this.announce(`${this.store.person.label} added. Their needs are on the form now.`);
      this.doc.querySelector("#mobility").focus();
    } catch (error) {
      status.textContent = error.message;
      status.className = "venue-status status-error";
      this.announce(error.message);
    }
  }

  /**
   * Each person's own result at a venue, when more than one is coming.
   *
   * :param venueId: The venue.
   * :return: [{label, result}], or null for one person.
   */
  peopleResults(venueId) {
    if (this.store.people.length < 2) {
      return null;
    }
    return this.store.people.map(p => ({label: p.label, result: this.plan.evaluate(p.needs, venueId).result}));
  }

  /**
   * Who a check is for, when it is not for everyone in the group.
   *
   * :param each: From peopleResults().
   * :param check: A check of the group's result.
   * :return: The labels, or [] when it is for everyone or the visitor is alone.
   */
  static whoFor(each, check) {
    if (!each) {
      return [];
    }
    const who = each.filter(p => p.result?.checks.some(c => c.id === check.id)).map(p => p.label);
    return who.length && who.length < each.length ? who : [];
  }

  /**
   * Read the needs the form holds.
   */
  readNeedsForm() {
    const f = this.form.elements;
    const needs = {
      mobility: f.mobility.value,
      chairWidthCm: f.chairWidthCm.value,
      maxStepCm: f.maxStepCm.value,
      maxWalkM: f.maxWalkM.value,
      stairs: this.form.querySelector('input[name="stairs"]:checked')?.value || "yes",
    };
    for (const flag of Object.keys(AccessMatch.FLAGS)) {
      needs[flag] = f[flag].checked;
    }
    return needs;
  }

  onNeedsInput() {
    this.store.set(this.readNeedsForm());
    this.toggleChairField();
    this.renderPeople();
    this.renderAll();
  }

  /**
   * Show the chair width only for a wheelchair or scooter.
   */
  toggleChairField() {
    this.doc.querySelector("#chair-field").hidden = !AccessMatch.usesWheels(AccessMatch.normalize({mobility: this.form.elements.mobility.value}));
  }

  /**
   * Change some needs, as the assistant's update_needs action does.
   *
   * :param changes: The needs to change.
   * :return: The needs now, in words.
   */
  updateNeeds(changes) {
    const {person, ...needs} = changes || {};
    let updated;
    try {
      updated = this.store.updateFor(person || "", needs);
    } catch (error) {
      return {ok: false, reason: error.message};
    }
    this.store.select(updated.index);
    this.writeNeedsForm();
    this.renderAll();
    this.announce(updated.index === 0 ? "Your needs were updated from the chat." : `${updated.label}'s needs were updated from the chat.`);
    return {
      ok: true,
      who: updated.index === 0 ? "the visitor" : updated.label,
      needs: AccessMatch.describe(updated.needs),
      group: this.store.people.length > 1 ? this.store.people.map(p => p.label) : undefined,
      note: "The needs form on this page shows them; the visitor can change them there.",
    };
  }

  // ----- The day -----

  /**
   * Set the date, and the times and order of the stops, as the set_day action does.
   * Checks everything first and changes nothing when any part is refused.
   *
   * :param args: date (ISO), and stops: [{venue, time}].
   * :return: The plan state, or {ok: false, reason}.
   */
  setDay(args) {
    const trial = new DayPlan(this.plan.today);
    if (args.date) {
      const reason = trial.setDate(args.date);
      if (reason) {
        return {ok: false, reason: reason};
      }
    }
    for (const stop of args.stops || []) {
      const reason = trial.setTime(stop.venue, stop.time ?? null);
      if (reason) {
        return {ok: false, reason: reason};
      }
    }
    if (args.date) {
      this.plan.setDate(args.date);
    }
    for (const stop of args.stops || []) {
      this.plan.setTime(stop.venue, stop.time ?? null);
    }
    this.renderAll();
    return {ok: true, ...this.getState()};
  }

  /**
   * Start the plan again, as the clear_plan action does.
   */
  clearPlan() {
    this.plan.clear();
    this.renderAll();
    return {ok: true, note: "The day plan is empty again. Needs are kept."};
  }

  /**
   * The plan as the assistant reads it: needs in words, and each venue's verdicts as this
   * page's code worked them out.
   *
   * :return: Plain JSON data.
   */
  getState() {
    const needs = this.store.needs;
    return {
      today: this.plan.today,
      todayText: AccessFacts.dateText(this.plan.today),
      date: this.plan.date,
      dateText: AccessFacts.dateText(this.plan.date),
      needs: AccessMatch.describe(needs),
      needsSet: !AccessMatch.isEmpty(needs),
      group: this.store.people.length > 1
        ? {note: "Several people are coming: every verdict and route is for the group's combined needs, so it works for everyone.",
          people: this.store.people.map(p => ({who: p.label, needs: AccessMatch.describe(p.needs)}))}
        : undefined,
      venues: this.plan.order().map(id => {
        const venue = VenueDirectory.byId(id);
        const stop = this.plan.stops.get(id);
        const {state, result} = this.plan.evaluate(needs, id);
        const entry = {
          id: id,
          name: venue.name,
          kind: venue.kind,
          page: venue.page,
          partnerTool: venue.added ? null : venue.network,
          time: stop.time,
          requests: stop.requests.map(r => ({reference: r.reference, summary: r.summary})),
        };
        if (venue.added) {
          entry.addedByVisitor = "The visitor added this venue by its address. The page asks it for its facts itself, with the other sites; the scout does not contact it.";
        }
        if (state === "none") {
          entry.facts = stop.status === "error" ? `Could not get facts: ${stop.note}`
            : venue.added ? "No facts yet: the page asks it when the other sites answer, or the visitor can press Ask on its card." : "No facts yet: ask this venue for the date.";
          return entry;
        }
        if (state === "other-date") {
          entry.facts = `Facts are for ${stop.facts.dateText}, not ${AccessFacts.dateText(this.plan.date)}: ask again for this date.`;
          return entry;
        }
        entry.factsFor = stop.facts.dateText;
        entry.address = stop.facts.venue.address;
        entry.factsFrom = `${venue.host}, ${stop.source}`;
        entry.overall = result.overallText;
        const each = this.peopleResults(id);
        entry.checks = result.checks.map(c => {
          const who = PlannerPage.whoFor(each, c);
          return {label: c.label, verdict: c.verdictText, detail: c.detail, ...(who.length ? {for: who} : {})};
        });
        if (each) {
          entry.eachPerson = each.map(p => ({who: p.label, overall: p.result.overallText}));
        }
        entry.questions = result.questions;
        entry.notices = result.notices;
        if (stop.facts.sessions.length) {
          entry.sessions = stop.facts.sessions.map(s => ({
            id: s.id, time: s.time, end: s.end, title: s.title, features: s.featureText,
            wheelchairSpacesLeft: s.extra?.wheelchairSpacesLeft ?? null,
          }));
        }
        return entry;
      }),
      route: this.routeState(),
      plannedTimes: this.scheduleSummary(),
      daysThatWork: this.finder.rows
        ? (() => {
          const best = DayFinder.best(this.finder.rows);
          const common = DayFinder.common(best);
          return {
            onEachOfTheseDays: common,
            best: best.map(r => ({
              date: r.date, dateText: r.dateText, overall: r.overallText, closestOnly: r.closest,
              alsoThatDay: r.issues.filter(issue => !common.includes(issue)),
            })),
          };
        })()
        : "Not worked out yet: the visitor can press Find days that work on this page.",
    };
  }

  // ----- Take the day away -----

  /**
   * Read the day aloud in plain words, with a voice installed on this device only, or stop
   * reading. Without such a voice nothing is read, and the words are shown instead.
   */
  async readDay() {
    const button = this.doc.querySelector("#read-day");
    const note = this.doc.querySelector("#export-note");
    const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (this.reading && synth) {
      synth.cancel();
      return;
    }
    let voice = DayVoice.localVoice(synth);
    if (synth && !voice) {
      // Voices can arrive a moment after the page loads.
      await new Promise(resolve => {
        const done = () => resolve();
        synth.addEventListener?.("voiceschanged", done, {once: true});
        setTimeout(done, 800);
      });
      voice = DayVoice.localVoice(synth);
    }
    const words = DayVoice.words(this.getState());
    this.doc.querySelector("#plain-words").open = true;
    if (!voice) {
      note.textContent = "This device has no voice of its own to read with, so nothing is read aloud and nothing is sent to a speech service. Your day in plain words is below; a screen reader reads it too.";
      this.announce(note.textContent);
      return;
    }
    this.reading = true;
    button.textContent = "Stop reading";
    note.textContent = `Reading your day aloud with ${voice.name}, a voice on this device.`;
    DayVoice.speak(synth, voice, words, () => {
      this.reading = false;
      button.textContent = "Read my day aloud";
      note.textContent = "";
    });
  }

  /**
   * Show the day in plain words.
   */
  renderPlainWords() {
    const list = this.doc.querySelector("#plain-words-list");
    list.replaceChildren();
    for (const line of DayVoice.words(this.getState())) {
      list.append(el("li", line));
    }
  }

  /**
   * Download the day as a calendar file, made on this device from the plan state.
   */
  downloadCalendar() {
    const ics = DayExport.ics(this.getState());
    if (!ics) {
      this.announce("Check at least one venue first: the calendar holds checked stops.");
      this.doc.querySelector("#export-note").textContent = "Check at least one venue first.";
      return;
    }
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([ics], {type: "text/calendar"}));
    link.download = `access-ahead-${this.plan.date}.ics`;
    this.doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    this.doc.querySelector("#export-note").textContent = `Saved access-ahead-${this.plan.date}.ics: one event per checked stop, with what to ask.`;
  }

  /**
   * Put a link to this day in the address bar and on the clipboard: the date and the
   * stops' times only, never the needs (DayLink).
   */
  async shareDay() {
    const times = Object.fromEntries([...this.plan.stops].map(([id, stop]) => [id, stop.time]));
    const hash = DayLink.encode(this.plan.date, times);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);
    const note = this.doc.querySelector("#export-note");
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      // No clipboard here, such as on a page that is not focused: show the link instead.
    }
    note.replaceChildren(
      copied ? "Link copied: " : "Copy this link: ",
      el("span", url, "share-url"),
      ". It holds the date and the times only, never your needs: whoever opens it adds their own.",
    );
    this.announce(copied ? "Link to this day copied. It holds the date and the times only." : "The link to this day is shown under the buttons.");
  }

  /**
   * Open a day from a link: set its date and times, as the set_day action does. The needs
   * on this device are kept, and nothing is asked until the visitor asks.
   *
   * :param hash: The address's fragment.
   */
  openSharedDay(hash) {
    const day = DayLink.decode(hash);
    if (!day) {
      return;
    }
    const note = this.doc.querySelector("#export-note");
    const result = this.setDay({date: day.date, stops: day.stops});
    if (result.ok === false) {
      note.textContent = `This link's day can't be planned: ${result.reason}`;
      this.announce(note.textContent);
      return;
    }
    const times = day.stops.filter(s => s.time).map(s => `${VenueDirectory.byId(s.venue).name} at ${s.time}`);
    note.textContent = `Opened a shared day: ${AccessFacts.dateText(day.date)}${times.length ? `, ${times.join(", ")}` : ""}. The link holds no needs: add yours, then ask the sites.`;
    this.announce(note.textContent);
  }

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
      this.store.set(PlannerPage.EXAMPLE_NEEDS);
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
        ...found.missing.map(id => this.checkByHand(id)),
        ...(found.streets ? [] : [this.checkStreetsByHand()]),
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
      toilets: day.toilets ? PlannerPage.toiletText(day.toilets) : undefined,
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
        box.append(el("p", PlannerPage.toiletText(day.toilets), "tl-toilets"));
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

  /**
   * The journeys between the stops, as the assistant reads them.
   */
  routeState() {
    const {state, legs} = this.plan.legs(this.store.needs);
    const streets = this.plan.streets;
    if (state === "none") {
      return {partnerTool: StreetsSource.get().network, legs: streets.status === "error" ? `Could not get the street network: ${streets.note}` : "No street network yet: ask the streets service for the date."};
    }
    if (state === "other-date") {
      return {partnerTool: StreetsSource.get().network, legs: `The street network is for ${streets.net.dateText}: ask again for this date.`};
    }
    return {
      partnerTool: StreetsSource.get().network,
      factsFor: streets.net.dateText,
      works: streets.net.works.map(w => `${w.text} (until ${w.untilText})`),
      legs: legs.map(l => ({
        from: VenueDirectory.byId(l.fromVenue).name, to: VenueDirectory.byId(l.toVenue).name,
        verdict: l.verdictText, detail: l.detail, warnings: l.warnings || [],
        gentler: l.gentler?.text || null, bus: l.bus?.text || null, ask: l.ask || null,
        steps: (l.steps || []).map(step => step.text),
      })),
    };
  }

  // ----- Facts arriving -----

  /**
   * Take an action receipt from the facts observer. Only a venue in the directory, at the
   * origin the runtime resolved, can fill the plan, and only with facts that pass the kit's
   * checks.
   *
   * :param event: {origin, name, args, status, result}.
   */
  receive(event) {
    if (event.origin === StreetsSource.get().origin) {
      this.receiveStreets(event);
      return;
    }
    const venue = VenueDirectory.byOrigin(event.origin);
    if (!venue) {
      return;
    }
    // Any answer from the venue ends its "asking" state, whatever it was asked.
    this.settle(venue.id);
    if (event.name === "request_access_seats" && event.status === "succeeded" && event.result?.ok === false) {
      this.plan.setStatus(venue.id, "error", `${venue.name} did not take the request: ${event.result.reason}`);
      this.renderAll();
      return;
    }
    if (event.name === "get_access_facts") {
      if (event.status !== "succeeded") {
        this.plan.setStatus(venue.id, "error", `${venue.name}'s site did not answer (${event.status}).`);
      } else if (event.result?.ok === false) {
        this.plan.setStatus(venue.id, "error", event.result.reason);
      } else {
        this.acceptFacts(venue, event.result, "read by the assistant");
        // Venues the visitor added are not the scout's partners: the page asks them itself.
        this.askAddedVenues();
      }
      this.renderAll();
    } else if (event.name === "request_access_seats" && event.status === "succeeded" && event.result?.ok === true) {
      this.plan.recordRequest(venue.id, {reference: String(event.result.reference).slice(0, 40), summary: String(event.result.summary || "").slice(0, 300)});
      this.renderAll();
      this.announce(`${venue.name} has your access request, reference ${event.result.reference}.`);
    }
  }

  /**
   * End a venue's "asking" state: its facts are shown if it has them.
   *
   * :param venueId: The venue.
   */
  settle(venueId) {
    const stop = this.plan.stops.get(venueId);
    if (stop.status === "asking") {
      this.plan.setStatus(venueId, stop.facts ? "received" : "idle");
    }
  }

  /**
   * At the end of an assistant turn, report any venue that was asked but never answered.
   */
  turnEnded() {
    let changed = false;
    for (const [id, stop] of this.plan.stops) {
      if (stop.status === "asking") {
        const venue = VenueDirectory.byId(id);
        if (stop.facts && stop.facts.date === this.plan.date) {
          this.plan.setStatus(id, "received");
        } else {
          this.plan.setStatus(id, "error", `${venue.name} did not send its facts. Ask it again, or press its button.`);
        }
        changed = true;
      }
    }
    if (this.plan.streets.status === "asking") {
      const net = this.plan.streets.net;
      if (net && net.date === this.plan.date) {
        this.plan.setStreetsStatus("received");
      } else {
        this.plan.setStreetsStatus("error", "Wrenmouth Streets did not send its street network. Ask it again, or press its button.");
      }
      changed = true;
    }
    if (changed) {
      this.renderAll();
    }
  }

  /**
   * Check and keep facts from a venue.
   */
  acceptFacts(venue, raw, source) {
    let facts;
    try {
      facts = AccessFacts.sanitize(raw);
    } catch (error) {
      this.plan.setStatus(venue.id, "error", `${venue.name} sent something that is not access facts.`);
      return;
    }
    // The assistant may have asked for another date than the page shows: follow it, so
    // the plan always shows the day being discussed.
    if (facts.date !== this.plan.date && !this.plan.setDate(facts.date)) {
      this.announce(`The plan now shows ${facts.dateText}.`);
    }
    this.plan.recordFacts(venue.id, facts, source);
    const {result} = this.plan.evaluate(this.store.needs, venue.id);
    this.announce(`${venue.name}: ${result ? result.overallText : "facts received"}.`);
  }

  /**
   * Note the visitor's answer on a consent card for a venue.
   *
   * :param host: The host the card named.
   * :param decision: "allow", "always" or "decline".
   */
  noteConsent(host, decision) {
    const streets = StreetsSource.get();
    if (host === streets.host) {
      this.plan.setStreetsStatus(decision === "decline" ? "declined" : "asking",
        decision === "decline" ? `You chose not to contact ${streets.host}.` : "Asking Wrenmouth Streets for its street network…");
      this.renderAll();
      return;
    }
    const venue = VenueDirectory.byHost(host);
    if (!venue) {
      return;
    }
    if (decision === "decline") {
      this.plan.setStatus(venue.id, "declined", `You chose not to contact ${venue.host}.`);
    } else {
      this.plan.setStatus(venue.id, "asking", `Asking ${venue.name} for its facts…`);
    }
    this.renderAll();
  }

  /**
   * Ask one venue by hand, with no AI.
   *
   * :param venueId: The venue.
   */
  async checkByHand(venueId) {
    const venue = VenueDirectory.byId(venueId);
    if (this.plan.stops.get(venueId)?.status === "asking") {
      return;
    }
    this.plan.setStatus(venue.id, "asking", `Asking ${venue.host} for its facts for ${AccessFacts.dateText(this.plan.date)}…`);
    this.renderAll();
    try {
      const raw = await BridgeCheck.fetchFacts(venue, this.plan.date);
      if (raw?.ok === false) {
        this.plan.setStatus(venue.id, "error", raw.reason);
      } else {
        this.acceptFacts(venue, raw, "asked by you");
      }
    } catch (error) {
      this.plan.setStatus(venue.id, "error", `Could not reach ${venue.host}: ${error.message}`);
    }
    this.renderAll();
  }

  async askAllByHand() {
    await Promise.all([...VenueDirectory.all().map(v => this.checkByHand(v.id)), this.checkStreetsByHand()]);
  }

  /**
   * Take a receipt from the streets service's own code.
   */
  receiveStreets(event) {
    if (this.plan.streets.status === "asking") {
      this.plan.setStreetsStatus(this.plan.streets.net ? "received" : "idle");
    }
    if (event.name !== "get_street_network") {
      return;
    }
    if (event.status !== "succeeded") {
      this.plan.setStreetsStatus("error", `Wrenmouth Streets did not answer (${event.status}).`);
    } else if (event.result?.ok === false) {
      this.plan.setStreetsStatus("error", event.result.reason);
    } else {
      this.acceptStreets(event.result, "read by the assistant");
    }
    this.renderAll();
  }

  /**
   * Check and keep the street network.
   */
  acceptStreets(raw, source) {
    let net;
    try {
      net = AccessRoute.sanitize(raw);
    } catch {
      this.plan.setStreetsStatus("error", "Wrenmouth Streets sent something that is not a street network.");
      return;
    }
    if (net.date !== this.plan.date && !this.plan.setDate(net.date)) {
      this.announce(`The plan now shows ${net.dateText}.`);
    }
    this.plan.recordStreets(net, source);
    const {legs} = this.plan.legs(this.store.needs);
    this.announce(`Routes between your stops: ${legs.map(l => l.verdictText.toLowerCase()).join(", ") || "none to check"}.`);
  }

  /**
   * Ask the streets service by hand, with no AI.
   */
  async checkStreetsByHand() {
    const streets = StreetsSource.get();
    if (this.plan.streets.status === "asking") {
      return;
    }
    this.plan.setStreetsStatus("asking", `Asking ${streets.host} for its street network for ${AccessFacts.dateText(this.plan.date)}…`);
    this.renderAll();
    try {
      const raw = await BridgeCheck.fetchStreets(streets, this.plan.date);
      if (raw?.ok === false) {
        this.plan.setStreetsStatus("error", raw.reason);
      } else {
        this.acceptStreets(raw, "asked by you");
      }
    } catch (error) {
      this.plan.setStreetsStatus("error", `Could not reach ${streets.host}: ${error.message}`);
    }
    this.renderAll();
  }

  // ----- Rendering -----

  announce(text) {
    const live = this.doc.querySelector("#plan-live");
    live.textContent = "";
    // A new text in a fresh task is read out even when it repeats.
    setTimeout(() => {
      live.textContent = text;
    }, 50);
  }

  /**
   * Make one card per venue, once.
   */
  buildCards() {
    for (const venue of VenueDirectory.all()) {
      this.buildCard(venue);
    }
  }

  /**
   * Build one venue's card.
   *
   * :param venue: The venue, as VenueDirectory.all() gives it.
   */
  buildCard(venue) {
    const list = this.doc.querySelector("#venue-list");
    const card = el("article", "", "venue-card");
    card.id = `venue-${venue.id}`;
    card.setAttribute("aria-labelledby", `venue-${venue.id}-name`);
    const head = el("header", "", "venue-head");
    const titles = el("div");
    const kind = el("p", venue.kind, "venue-kind");
    const name = el("h3");
    name.id = `venue-${venue.id}-name`;
    const link = el("a", venue.name);
    link.href = venue.page;
    name.append(link);
    const blurb = el("p", venue.blurb, "venue-blurb");
    titles.append(kind, name, blurb);
    if (venue.added) {
      const row = el("p", "", "added-row");
      const remove = el("button", "Remove", "secondary remove-venue");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${venue.name} from your plan`);
      remove.addEventListener("click", () => this.removeVenue(venue.id));
      row.append(el("span", "Added by you", "added-tag"), remove);
      titles.append(row);
    }
    const badges = el("div", "", "venue-badges");
    const time = el("p", "", "time-badge");
    const overall = el("p", "", "overall");
    badges.append(time, overall);
    head.append(titles, badges);
    const ask = el("div", "", "venue-ask");
    const button = el("button", `Ask ${venue.name}`, "ask-button");
    button.type = "button";
    button.addEventListener("click", () => this.checkByHand(venue.id));
    const note = el("p", `Contacts ${venue.host} and sends only the date.`, "ask-note");
    // The time of the visit, set by hand or by the assistant's set_day. Times order the
    // day for the routes, and each is checked against the venue's hours or performances.
    const timeField = el("p", "", "time-field");
    const timeLabel = el("label", "Arrive at");
    const timeInput = el("input");
    timeInput.type = "time";
    timeInput.step = "300";
    timeInput.id = `time-${venue.id}`;
    timeLabel.htmlFor = timeInput.id;
    timeInput.addEventListener("change", () => {
      const reason = this.plan.setTime(venue.id, timeInput.value || null);
      if (reason) {
        this.announce(reason);
        return;
      }
      this.renderAll();
      this.announce(timeInput.value ? `${venue.name} at ${timeInput.value}.` : `No time for ${venue.name}.`);
    });
    timeField.append(timeLabel, timeInput);
    ask.append(timeField, button, note);
    const status = el("p", "", "venue-status");
    const result = el("div", "", "venue-result");
    card.append(head, ask, status, result);
    list.append(card);
    this.cards.set(venue.id, {card, time, timeInput, overall, button, status, result});
  }

  /**
   * Render the needs summary, the date and every card.
   */
  renderAll() {
    const needs = this.store.needs;
    const summary = this.doc.querySelector("#needs-summary");
    summary.replaceChildren();
    const lines = AccessMatch.describe(needs);
    if (!lines.length) {
      summary.append(el("p", "No needs yet. Add them here, or tell the planner in your own words.", "hint"));
    } else if (this.store.people.length > 1) {
      summary.setAttribute("aria-label", "Everyone's needs");
      summary.append(el("p", `Planned for ${this.store.people.length === 2 ? "both" : `all ${inWords(this.store.people.length)}`} of you: a stop or a journey works only if it works for everyone.`, "hint"));
      for (const person of this.store.people) {
        const own = AccessMatch.describe(person.needs);
        summary.append(el("p", person.label, "person-needs"));
        const ul = el("ul", "", "chips");
        for (const line of own.length ? own : ["No needs yet"]) {
          ul.append(el("li", line));
        }
        summary.append(ul);
      }
    } else {
      summary.setAttribute("aria-label", "Your needs");
      const ul = el("ul", "", "chips");
      for (const line of lines) {
        ul.append(el("li", line));
      }
      summary.append(ul);
    }
    this.doc.querySelector("#plan-date").value = this.plan.date;
    this.doc.querySelector("#plan-date-text").textContent = AccessFacts.dateText(this.plan.date);
    const list = this.doc.querySelector("#venue-list");
    const order = this.plan.order();
    // Move cards only when the order changes: moving a card can lose keyboard focus.
    const current = [...list.children].map(card => card.id.replace(/^venue-/, ""));
    const reorder = current.join() !== order.join();
    for (const id of order) {
      const parts = this.cards.get(id);
      if (reorder) {
        list.append(parts.card);
      }
      this.renderCard(id, parts);
    }
    this.renderSiteNotes();
    this.renderTally();
    this.renderRoute();
    this.renderSchedule();
    this.renderDays();
    this.renderPlainWords();
  }

  /**
   * Render the journeys between the stops: the map, coloured for this visitor, with every
   * leg drawn on it, and one entry per leg with its verdict and reasons.
   */
  renderRoute() {
    const streets = this.plan.streets;
    const source = StreetsSource.get();
    const status = this.doc.querySelector("#route-status");
    status.textContent = ["asking", "error", "declined"].includes(streets.status) ? streets.note : "";
    status.className = `venue-status status-${streets.status}`;
    busy(this.doc.querySelector("#ask-streets"), streets.status === "asking");
    const map = this.doc.querySelector("#route-map");
    const list = this.doc.querySelector("#route-legs");
    const meta = this.doc.querySelector("#route-meta");
    const panel = this.doc.querySelector("#route-panel");
    list.replaceChildren();
    const {state, legs} = this.plan.legs(this.store.needs);
    if (state !== "checked") {
      map.replaceChildren();
      map.hidden = true;
      panel.dataset.overall = "none";
      meta.textContent = state === "other-date"
        ? `The street network here is for ${streets.net.dateText}. Ask again for ${AccessFacts.dateText(this.plan.date)}.`
        : "";
      return;
    }
    const net = streets.net;
    const worst = ["no", "unknown", "partial", "fits"].find(v => legs.some(l => l.verdict === v)) || "fits";
    panel.dataset.overall = {fits: "works", partial: "care", unknown: "check", no: "no"}[worst];
    meta.textContent = `Streets for ${net.dateText} from ${source.host}, ${streets.source}. ${net.verified.date ? `Surveyed ${net.verified.date}.` : ""} ${net.works.length ? `Works that day: ${net.works.map(w => w.text).join("; ")}.` : "No works that day."}`;
    map.hidden = false;
    AccessMap.render(map, net, {
      limits: AccessRoute.limits(this.store.needs),
      routes: legs.map(l => ({pathIds: l.pathIds || []})),
      idPrefix: "plan-map",
      title: `Your route on ${net.dateText}`,
      summary: legs.map(l => `${VenueDirectory.byId(l.fromVenue).name} to ${VenueDirectory.byId(l.toVenue).name}: ${l.verdictText}. ${l.detail}`).join(" "),
    });
    for (const leg of legs) {
      const li = el("li", "", `leg v-${leg.verdict}`);
      const mark = el("span", MARKS[leg.verdict], "check-mark");
      mark.setAttribute("aria-hidden", "true");
      const body = el("div");
      const head = el("p", "", "check-label");
      head.append(el("strong", `${VenueDirectory.byId(leg.fromVenue).name} → ${VenueDirectory.byId(leg.toVenue).name}`), el("span", ` · ${leg.verdictText}`, "check-verdict"));
      body.append(head, el("p", leg.detail, "check-detail"));
      if (leg.warnings?.length) {
        const ul = el("ul", "", "leg-warnings");
        for (const w of leg.warnings) {
          ul.append(el("li", w));
        }
        body.append(ul);
      }
      if (leg.steps?.length) {
        const box = el("details", "", "leg-steps");
        box.append(el("summary", `Step by step (${leg.steps.length} ${leg.steps.length === 1 ? "step" : "steps"})`));
        const ol = el("ol");
        for (const step of leg.steps) {
          const li = el("li", step.text);
          if (step.care.length) {
            li.append(el("span", ` Take care: ${step.care.join("; ")}.`, "step-care"));
          }
          ol.append(li);
        }
        box.append(ol);
        body.append(box);
      }
      if (leg.gentler) {
        body.append(el("p", leg.gentler.text, "leg-gentler"));
      }
      if (leg.bus) {
        body.append(el("p", leg.bus.text, "leg-bus"));
      }
      if (leg.ask) {
        body.append(el("p", `Ask Wrenmouth Streets: ${leg.ask}`, "leg-ask"));
      }
      li.append(mark, body);
      list.append(li);
    }
  }

  /**
   * Say in one line how the day looks.
   */
  renderTally() {
    const counts = {};
    let checked = 0;
    for (const id of this.plan.stops.keys()) {
      const {state, result} = this.plan.evaluate(this.store.needs, id);
      if (state === "checked") {
        checked += 1;
        counts[result.overallText] = (counts[result.overallText] || 0) + 1;
      }
    }
    const tally = this.doc.querySelector("#plan-tally");
    tally.textContent = checked
      ? `${checked} of ${this.plan.stops.size} venues checked for ${AccessFacts.dateText(this.plan.date)}: ${Object.entries(counts).map(([k, v]) => counted(v, k)).join(", ")}.`
      : `No venue checked for ${AccessFacts.dateText(this.plan.date)} yet. Ask them below, or ask the planner.`;
  }

  /**
   * Render one venue card.
   */
  renderCard(id, parts) {
    const venue = VenueDirectory.byId(id);
    const stop = this.plan.stops.get(id);
    const {state, result} = this.plan.evaluate(this.store.needs, id);
    parts.time.textContent = stop.time || "";
    parts.time.hidden = !stop.time;
    if (this.doc.activeElement !== parts.timeInput) {
      parts.timeInput.value = stop.time || "";
    }
    busy(parts.button, stop.status === "asking");
    parts.status.textContent = stop.status === "asking" || stop.status === "error" || stop.status === "declined" ? stop.note : "";
    parts.status.className = `venue-status status-${stop.status}`;
    parts.result.replaceChildren();
    if (state !== "checked") {
      parts.overall.textContent = "";
      parts.overall.className = "overall";
      parts.card.dataset.overall = "none";
      if (state === "other-date") {
        parts.result.append(el("p", `The facts here are for ${stop.facts.dateText}. Ask again for ${AccessFacts.dateText(this.plan.date)}.`, "hint"));
      }
      this.renderRequests(parts.result, stop);
      return;
    }
    parts.overall.textContent = result.overallText;
    parts.overall.className = `overall overall-${result.overall}`;
    parts.card.dataset.overall = result.overall;
    const facts = stop.facts;
    parts.result.append(el("p", `Facts for ${facts.dateText} from ${venue.host}, ${stop.source}. ${facts.verified.date ? `Measured ${facts.verified.date}${facts.verified.by ? ` (${facts.verified.by})` : ""}.` : "The venue does not say when it measured."}`, "facts-meta"));
    if (result.needsEmpty) {
      parts.result.append(el("p", "Add your needs to check this venue for you. Until then only its opening is checked.", "hint"));
    }
    const each = this.peopleResults(id);
    if (each) {
      const line = el("p", "", "per-person");
      line.append("For each of you: ");
      const short = {works: "works", care: "works, with care", check: "check first", no: "doesn't work", closed: "not open that day"};
      each.forEach((p, i) => {
        line.append(el("strong", `${p.label}:`), ` ${short[p.result.overall] || p.result.overallText.toLowerCase()}${i < each.length - 1 ? "; " : "."}`);
      });
      parts.result.append(line);
    }
    for (const notice of facts.notices) {
      parts.result.append(el("p", `Notice: ${notice.text.replace(/[.!]?\s*$/, ".")} Until ${notice.untilText}.`, "notice"));
    }
    // What needs attention first; what works folds away, so a long card stays scannable.
    const order = {no: 0, unknown: 1, partial: 2};
    const issues = result.checks.filter(c => c.verdict !== "fits").sort((a, b) => order[a.verdict] - order[b.verdict]);
    const works = result.checks.filter(c => c.verdict === "fits");
    if (issues.length) {
      parts.result.append(this.checkList(issues, each));
    }
    if (works.length) {
      const box = el("details", "", "works");
      box.open = !issues.length;
      box.append(el("summary", issues.length
        ? `${works.length} ${works.length === 1 ? "thing works" : "things work"}: ${works.map(c => c.label.toLowerCase()).join(", ")}`
        : `Everything you need works here (${works.length} ${works.length === 1 ? "check" : "checks"})`));
      box.append(this.checkList(works, each));
      parts.result.append(box);
    }
    if (facts.sessions.length && facts.sessionsRequired) {
      const sessions = el("div", "", "sessions");
      sessions.append(el("p", `Performances on ${facts.dateText}`, "sessions-title"));
      const ul = el("ul");
      for (const s of facts.sessions) {
        const spaces = typeof s.extra?.wheelchairSpacesLeft === "number" ? ` · ${s.extra.wheelchairSpacesLeft} of ${s.extra.wheelchairSpaces ?? 4} wheelchair spaces left` : "";
        ul.append(el("li", `${s.time} ${s.title}${s.featureText.length ? ` · ${s.featureText.join(", ")}` : ""}${spaces}`));
      }
      sessions.append(ul);
      parts.result.append(sessions);
    }
    if (result.questions.length) {
      const box = el("details", "", "questions");
      box.open = true;
      box.append(el("summary", `Questions to ask ${venue.name}`));
      const ul = el("ul");
      for (const q of result.questions) {
        ul.append(el("li", q));
      }
      const copy = el("button", "Copy questions", "copy-button");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(`Questions for ${venue.name} about ${facts.dateText}:\n- ${result.questions.join("\n- ")}`);
          copy.textContent = "Copied";
        } catch {
          copy.textContent = "Select and copy the list above";
        }
      });
      box.append(ul, copy);
      parts.result.append(box);
    }
    this.renderRequests(parts.result, stop);
    const guide = el("a", `Full access guide on ${venue.name}'s site`, "guide-link");
    guide.href = `${venue.page}#access`;
    parts.result.append(guide);
  }

  /**
   * Make a list of checks, each with its mark, label, verdict and measured reason.
   *
   * :param checks: The checks.
   * :return: The list element.
   */
  checkList(checks, each = null) {
    const list = el("ul", "", "checks");
    for (const check of checks) {
      const li = el("li", "", `verdict-item v-${check.verdict}`);
      const mark = el("span", MARKS[check.verdict], "check-mark");
      mark.setAttribute("aria-hidden", "true");
      const body = el("div");
      const label = el("p", "", "check-label");
      label.append(el("strong", check.label), el("span", ` · ${check.verdictText}`, "check-verdict"));
      const who = PlannerPage.whoFor(each, check);
      if (who.length) {
        label.append(el("span", ` · for ${who.map(w => (w === NeedsStore.FIRST ? "you" : w)).join(" and ")}`, "check-for"));
      }
      body.append(label, el("p", check.detail, "check-detail"));
      li.append(mark, body);
      list.append(li);
    }
    return list;
  }

  /**
   * Show access requests a venue confirmed it received.
   */
  renderRequests(box, stop) {
    for (const request of stop.requests) {
      box.append(el("p", `Access request sent: ${request.reference}. ${request.summary}`, "request-sent"));
    }
  }
}

if (typeof document !== "undefined") {
  const store = new NeedsStore();
  // Venues the visitor added on an earlier visit, while "Remember on this device" was on.
  VenueDirectory.load(store.remember ? NeedsStore.defaultStorage() : null);
  App.page = new PlannerPage(document, store, new DayPlan());
  App.page.start();
}
