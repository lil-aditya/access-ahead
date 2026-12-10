// Gull Street Playhouse's page: what's on, the access request form, the visitor's own
// requests and the access guide. Exports the page object (App.page) the actions use.
//
// The assistant can fill in the request form, but only the visitor sends it: their name
// and email are typed on this page and never pass through an AI.
import { VenueData } from "./venue-data.js";
import { PlayhouseStore } from "./playhouse-store.js";
import { AccessFacts } from "../kit/access-facts.js";
import { AccessPage } from "../kit/access-page.js";
import { SITES } from "../config.js";

export class App {
  /**
   * The one page object. site-actions.js reads it.
   */
  static page = null;
}

/**
 * The theatre's page.
 */
export class PlayhousePage {
  /**
   * :param doc: The page's document.
   * :param store: The booking store.
   */
  constructor(doc, store) {
    this.doc = doc;
    this.store = store;
  }

  /**
   * Render everything the page shows and wire the request form.
   */
  start() {
    this.form = this.doc.querySelector("#request-form");
    this.renderShow();
    this.renderPerformances();
    this.renderPerformanceOptions();
    this.renderRequests();
    this.doc.querySelector("#agent-url").textContent = `${new URL("../", import.meta.url).href}${VenueData.VENUE.id}`;
    this.doc.querySelector("#planner-link").href = `${SITES.planner}/`;
    this.form.addEventListener("submit", event => this.onSubmit(event));
    this.form.addEventListener("input", () => this.renderSummary());
    this.renderSummary();
    AccessPage.mount(this.doc.querySelector("#access-guide"), {
      loadStatement: async () => VenueData.statement(),
      enrich: session => this.store.enrich(session),
      idPrefix: "playhouse-access",
      headingLevel: 3,
    }).catch(error => {
      this.doc.querySelector("#access-guide").textContent = "The access guide could not load. Call the box office on 01632 960517.";
      console.error(error);
    });
  }

  /**
   * The page's data, as the assistant reads it. The visitor's requests come without the
   * name and email typed into them.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      ...VenueData.publicState(),
      requestForm: this.formRequest(),
      myRequests: this.store.requests().map(r => ({
        reference: r.reference, when: r.when, wheelchairSpaces: r.wheelchairSpaces, companionSeats: r.companionSeats,
      })),
    };
  }

  /**
   * Find performances, as the find_performances action does.
   *
   * :param args: from (ISO date), days and feature, all optional.
   * :return: The performances.
   */
  findPerformances(args) {
    return {
      today: this.store.today,
      todayText: AccessFacts.dateText(this.store.today),
      performances: this.store.performances(args.from, args.days || 14, args.feature || null),
    };
  }

  /**
   * Fill in the access request form, for the visitor to finish and send.
   *
   * :param args: performanceId, wheelchairSpaces, companionSeats and optional extras.
   * :return: {ok: true, summary} or {ok: false, reason} with nothing changed.
   */
  fillAccessRequest(args) {
    const request = {
      performanceId: args.performanceId,
      wheelchairSpaces: args.wheelchairSpaces ?? 0,
      companionSeats: args.companionSeats ?? 0,
      aisleSeat: args.aisleSeat === true,
      headset: args.headset === true,
      meetAtDoor: args.meetAtDoor === true,
    };
    const problem = this.store.problem(request);
    if (problem) {
      return {ok: false, reason: problem};
    }
    const f = this.form.elements;
    f.performance.value = request.performanceId;
    f.wheelchairSpaces.value = String(request.wheelchairSpaces);
    f.companionSeats.value = String(request.companionSeats);
    for (const key of Object.keys(PlayhouseStore.EXTRAS)) {
      f[key].checked = request[key];
    }
    this.showMessage("");
    this.renderSummary();
    return {
      ok: true,
      summary: this.store.summaryLines(request),
      next: "The form on this page is filled in. The visitor types their name and email there and presses Send request; never ask for them in the chat.",
    };
  }

  /**
   * Read the request the form holds now.
   */
  formRequest() {
    const f = this.form.elements;
    const request = {
      performanceId: f.performance.value,
      wheelchairSpaces: Number(f.wheelchairSpaces.value),
      companionSeats: Number(f.companionSeats.value),
    };
    for (const key of Object.keys(PlayhouseStore.EXTRAS)) {
      request[key] = f[key].checked;
    }
    return request;
  }

  /**
   * Send the request from the page's own form.
   */
  onSubmit(event) {
    event.preventDefault();
    const f = this.form.elements;
    const result = this.store.submit(this.formRequest(), {name: f.name.value, email: f.email.value});
    if (!result.ok) {
      this.showMessage(result.reason, true);
      const field = result.errors ? Object.keys(result.errors)[0] : "performance";
      f[field]?.focus();
      return;
    }
    this.showMessage(`Sent. Your reference is ${result.reference}. ${result.summary}`);
    f.name.value = "";
    f.email.value = "";
    this.renderRequests();
    this.renderPerformances();
    this.renderPerformanceOptions();
    this.doc.querySelector("#request-message").focus();
  }

  /**
   * Show a message under the form.
   */
  showMessage(text, isError = false) {
    const box = this.doc.querySelector("#request-message");
    box.textContent = text;
    box.hidden = !text;
    box.classList.toggle("is-error", isError);
  }

  /**
   * Describe what the form will ask for.
   */
  renderSummary() {
    const box = this.doc.querySelector("#request-summary");
    const request = this.formRequest();
    const problem = this.store.problem(request);
    box.textContent = problem ? problem : this.store.summaryLines(request).join(" ");
  }

  /**
   * Render the show's details.
   */
  renderShow() {
    this.doc.querySelector("#show-title").textContent = VenueData.SHOW.title;
    this.doc.querySelector("#show-about").textContent = VenueData.SHOW.about;
    this.doc.querySelector("#show-schedule").textContent = `${VenueData.SHOW.schedule} ${VenueData.SHOW.access}`;
    this.doc.querySelector("#show-prices").textContent = VenueData.SHOW.prices;
  }

  /**
   * Render the next two weeks of performances.
   */
  renderPerformances() {
    const list = this.doc.querySelector("#performance-list");
    list.replaceChildren();
    for (const p of this.store.performances(this.store.today, 14)) {
      const li = this.doc.createElement("li");
      li.className = "performance";
      const when = this.doc.createElement("p");
      when.className = "performance-when";
      when.textContent = `${p.dateText} · ${p.time}`;
      const badges = this.doc.createElement("p");
      badges.className = "performance-badges";
      for (const text of p.featureText) {
        const badge = this.doc.createElement("span");
        badge.className = "badge";
        badge.textContent = text;
        badges.append(badge);
      }
      const seats = this.doc.createElement("p");
      seats.className = p.wheelchairSpacesLeft ? "seats" : "seats seats-full";
      seats.textContent = p.wheelchairSpacesLeft
        ? `${p.wheelchairSpacesLeft} of ${p.wheelchairSpaces} wheelchair spaces left`
        : "Wheelchair spaces full";
      li.append(when, badges, seats);
      list.append(li);
    }
  }

  /**
   * Fill the form's performance choices, keeping the current choice.
   */
  renderPerformanceOptions() {
    const select = this.form.elements.performance;
    const current = select.value;
    select.replaceChildren();
    for (const p of this.store.performances(this.store.today, PlayhouseStore.DAYS_AHEAD + 1)) {
      const option = this.doc.createElement("option");
      option.value = p.id;
      const features = p.featureText.length ? ` · ${p.featureText.join(", ")}` : "";
      option.textContent = `${p.dateText}, ${p.time}${features} · ${p.wheelchairSpacesLeft} spaces left`;
      select.append(option);
    }
    if (current && [...select.options].some(o => o.value === current)) {
      select.value = current;
    }
  }

  /**
   * Render the visitor's own requests kept in this browser.
   */
  renderRequests() {
    const list = this.doc.querySelector("#my-requests");
    const requests = this.store.requests();
    list.replaceChildren();
    this.doc.querySelector("#my-requests-box").hidden = !requests.length;
    for (const r of requests) {
      const li = this.doc.createElement("li");
      li.textContent = `${r.reference}: ${r.wheelchairSpaces} wheelchair space(s), ${r.companionSeats} companion seat(s), ${r.when}. For ${r.name}.`;
      list.append(li);
    }
  }
}

if (typeof document !== "undefined") {
  App.page = new PlayhousePage(document, new PlayhouseStore());
  App.page.start();
}
