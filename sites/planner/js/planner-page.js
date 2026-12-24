// Access Ahead's page: the needs form, the day plan with one card per venue, and the page
// object (App.page) the assistant's actions and the facts observer use.
//
// Needs never leave this page. A venue is only ever asked for its facts for a date; the
// facts it returns are checked against the needs here, in code (kit/access-match.js).
// The page's panels, such as Who's coming and Plan the times for me, are in js/panels/:
// their methods join this class, so they share the page's state.
import { AccessFacts } from "../kit/access-facts.js";
import { AccessMatch } from "../kit/access-match.js";
import { AccessRoute } from "../kit/access-route.js";
import { AccessMap } from "../kit/access-map.js";
import { VenueDirectory } from "./venue-directory.js";
import { StreetsSource } from "./streets-source.js";
import { NeedsStore } from "./needs-store.js";
import { DayPlan } from "./day-plan.js";
import { BridgeCheck } from "./bridge-check.js";
import { DayFinder } from "./day-finder.js";
import { Outbox } from "./outbox.js";
import { SITES } from "../config.js";
import { el, busy, inWords, counted, MARKS } from "./page-helpers.js";
import { AddedVenues } from "./panels/added-venues.js";
import { Group } from "./panels/group.js";
import { TakeAway } from "./panels/take-away.js";
import { Days } from "./panels/days.js";
import { Schedule } from "./panels/schedule.js";

export class App {
  /**
   * The one page object. site-actions.js, site.js and the facts observer use it.
   */
  static page = null;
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
    Outbox.onChange(() => this.renderOutbox());
    this.renderOutbox();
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
    f.transferSide.value = needs.transferSide === "both" ? "either" : needs.transferSide;
    for (const radio of this.form.querySelectorAll('input[name="stairs"]')) {
      radio.checked = radio.value === needs.stairs;
    }
    for (const flag of Object.keys(AccessMatch.FLAGS)) {
      f[flag].checked = needs[flag];
    }
    this.toggleChairField();
    this.renderPeople();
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
      transferSide: f.transferSide.value,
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
    // Which side of the toilet matters only for an accessible toilet.
    this.doc.querySelector("#transfer-field").hidden = !this.form.elements.accessibleToilet.checked;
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
          const who = Group.whoFor(each, c);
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
      sentFromThisDevice: Outbox.summary().text,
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
    const partner = event.origin === StreetsSource.get().origin ? StreetsSource.get() : VenueDirectory.byOrigin(event.origin);
    if (partner) {
      Outbox.record({to: partner.host, site: partner.name, action: event.name, sent: event.args, why: "The assistant asked, after you agreed on its card"});
    }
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
  async checkByHand(venueId, why = "You pressed Ask on its card") {
    const venue = VenueDirectory.byId(venueId);
    if (this.plan.stops.get(venueId)?.status === "asking") {
      return;
    }
    this.plan.setStatus(venue.id, "asking", `Asking ${venue.host} for its facts for ${AccessFacts.dateText(this.plan.date)}…`);
    this.renderAll();
    try {
      const raw = await BridgeCheck.fetchFacts(venue, this.plan.date, why);
      if (raw?.ok === false) {
        this.plan.setStatus(venue.id, "error", raw.reason);
      } else {
        this.acceptFacts(venue, raw, "asked by you");
      }
    } catch (error) {
      this.plan.setStatus(venue.id, "error", BridgeCheck.reason(error, venue.host));
    }
    this.renderAll();
  }

  async askAllByHand() {
    const why = "You pressed Ask all sites";
    await Promise.all([...VenueDirectory.all().map(v => this.checkByHand(v.id, why)), this.checkStreetsByHand(why)]);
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
  async checkStreetsByHand(why = "You pressed Ask on the streets card") {
    const streets = StreetsSource.get();
    if (this.plan.streets.status === "asking") {
      return;
    }
    this.plan.setStreetsStatus("asking", `Asking ${streets.host} for its street network for ${AccessFacts.dateText(this.plan.date)}…`);
    this.renderAll();
    try {
      const raw = await BridgeCheck.fetchStreets(streets, this.plan.date, why);
      if (raw?.ok === false) {
        this.plan.setStreetsStatus("error", raw.reason);
      } else {
        this.acceptStreets(raw, "asked by you");
      }
    } catch (error) {
      this.plan.setStreetsStatus("error", BridgeCheck.reason(error, streets.host));
    }
    this.renderAll();
  }

  // ----- Rendering -----

  /**
   * Show what left this device: the page's own check of its record first, then each
   * request with its time, the site, what was sent and why.
   */
  renderOutbox() {
    const summary = Outbox.summary();
    const line = this.doc.querySelector("#outbox-summary");
    line.textContent = summary.text;
    line.classList.toggle("has-other", !summary.onlyDates);
    this.doc.querySelector("#outbox-count").textContent = String(summary.count);
    const list = this.doc.querySelector("#outbox-list");
    list.replaceChildren();
    for (const entry of Outbox.entries) {
      const li = el("li");
      const time = new Date(entry.at).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit", second: "2-digit"});
      li.append(el("strong", `${time}, ${entry.site}`), ` (${entry.to}): ${entry.action}, sent `, el("code", JSON.stringify(entry.sent)), `. ${entry.why}.`);
      list.append(li);
    }
  }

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
      const who = Group.whoFor(each, check);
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

// Each panel's methods join the page's, so the panels share the page's state as `this`.
for (const panel of [AddedVenues, Group, TakeAway, Days, Schedule]) {
  for (const name of Object.getOwnPropertyNames(panel.prototype)) {
    if (name !== "constructor") {
      Object.defineProperty(PlannerPage.prototype, name, Object.getOwnPropertyDescriptor(panel.prototype, name));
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
