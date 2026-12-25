// Wrenmouth Streets' page: the map for a date, the works on it, a route checker that runs
// in this page, and the table of measured streets. Exports the page object (App.page) the
// assistant's actions use.
import { StreetsData } from "./streets-data.js";
import { AccessFacts } from "../kit/access-facts.js";
import { AccessMatch } from "../kit/access-match.js";
import { AccessRoute } from "../kit/access-route.js";
import { AccessMap } from "../kit/access-map.js";
import { SITES } from "../config.js";
import { ImportPanel } from "./import-panel.js";

export class App {
  /**
   * The one page object. site-actions.js reads it.
   */
  static page = null;
}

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

export class StreetsPage {
  constructor(doc) {
    this.doc = doc;
    this.today = AccessFacts.todayIso();
    this.date = this.today;
    this.leg = null;
  }

  start() {
    const date = this.doc.querySelector("#streets-date");
    date.min = this.today;
    date.max = AccessFacts.addDays(this.today, AccessFacts.MAX_DAYS_AHEAD);
    date.value = this.today;
    date.addEventListener("change", () => {
      if (AccessFacts.parseDate(date.value)) {
        this.setDate(date.value);
      }
    });
    for (const button of this.doc.querySelectorAll("[data-quick-date]")) {
      button.addEventListener("click", () => {
        const day = AccessFacts.parseDate(this.today).getUTCDay();
        this.setDate(button.dataset.quickDate === "today" ? this.today : AccessFacts.addDays(this.today, (6 - day + 7) % 7));
      });
    }
    const form = this.doc.querySelector("#route-form");
    for (const select of [form.elements.from, form.elements.to]) {
      for (const place of StreetsData.network(this.today).places.filter(p => p.venue || p.stop)) {
        const option = el("option", place.name);
        option.value = place.id;
        select.append(option);
      }
    }
    form.elements.from.value = "cafe";
    form.elements.to.value = "theatre";
    form.addEventListener("submit", event => {
      event.preventDefault();
      this.checkFromForm();
    });
    this.doc.querySelector("#agent-url").textContent = `${new URL("../", import.meta.url).href}${StreetsData.AREA.id}`;
    this.doc.querySelector("#planner-link").href = `${SITES.planner}/`;
    this.renderStreets();
    this.setDate(this.today);
    this.importer = new ImportPanel(this.doc, this.today, (box, leg) => this.renderLeg(box, leg));
    this.importer.start();
  }

  /**
   * The network for a date.
   */
  networkFor(date) {
    return AccessRoute.forDate(StreetsData.network(this.today), date, {today: this.today});
  }

  setDate(date) {
    this.date = date;
    this.doc.querySelector("#streets-date").value = date;
    this.doc.querySelector("#streets-date-text").textContent = AccessFacts.dateText(date);
    this.leg = null;
    this.renderWorks();
    this.renderMap();
    this.doc.querySelector("#route-result").replaceChildren();
  }

  /**
   * The page's data, as the assistant reads it.
   */
  getState() {
    return StreetsData.publicState();
  }

  /**
   * Check a route, as the check_route action and the page's form do. Needs given here stay
   * in this page.
   *
   * :param args: from, to, date, and needs such as mobility and chairWidthCm.
   * :return: The leg, or {ok: false, reason}.
   */
  checkRoute(args) {
    const date = args.date || this.today;
    const net = this.networkFor(date);
    if (net.ok === false) {
      return net;
    }
    const needs = {
      mobility: args.mobility, chairWidthCm: args.chairWidthCm, maxStepCm: args.maxStepCm,
      stairs: args.stairs, maxWalkM: args.maxWalkM,
    };
    return {ok: true, ...AccessRoute.leg(needs, net, args.from, args.to)};
  }

  checkFromForm() {
    const f = this.doc.querySelector("#route-form").elements;
    const args = {
      from: f.from.value, to: f.to.value, date: this.date, mobility: f.mobility.value,
      chairWidthCm: f.chairWidthCm.value ? Number(f.chairWidthCm.value) : undefined,
      stairs: f.stairs.value,
    };
    const box = this.doc.querySelector("#route-result");
    if (args.from === args.to) {
      box.replaceChildren(el("p", "Pick two different places.", "route-error"));
      return;
    }
    const leg = this.checkRoute(args);
    this.leg = leg;
    this.limits = AccessRoute.limits(args);
    this.renderLeg(box, leg);
    this.renderMap();
    box.focus();
  }

  renderLeg(box, leg) {
    box.replaceChildren();
    const head = el("p", "", `route-verdict v-${leg.verdict}`);
    head.append(el("strong", `${leg.fromName} to ${leg.toName}: ${leg.verdictText}`));
    box.append(head, el("p", leg.detail));
    if (leg.warnings?.length) {
      const ul = el("ul", "", "route-warnings");
      for (const w of leg.warnings) {
        ul.append(el("li", w));
      }
      box.append(ul);
    }
    if (leg.steps?.length) {
      box.append(el("p", "Step by step", "route-steps-title"));
      const ol = el("ol", "", "route-steps");
      for (const step of leg.steps) {
        const li = el("li", step.text);
        if (step.care.length) {
          li.append(el("strong", ` Take care: ${step.care.join("; ")}.`));
        }
        ol.append(li);
      }
      box.append(ol);
    }
    if (leg.gentler) {
      box.append(el("p", leg.gentler.text, "route-gentler"));
    }
    if (leg.bus) {
      box.append(el("p", leg.bus.text, "route-bus"));
    }
    if (leg.ask) {
      box.append(el("p", `Not known: ${leg.ask}`, "route-ask"));
    }
  }

  renderMap() {
    const net = this.networkFor(this.date);
    const routes = this.leg?.pathIds?.length ? [{pathIds: this.leg.pathIds}] : [];
    AccessMap.render(this.doc.querySelector("#streets-map"), net, {
      limits: this.leg ? this.limits : null,
      routes: routes,
      idPrefix: "streets-map",
      title: `Wrenmouth town centre on ${net.dateText}`,
      summary: routes.length ? `The route checked: ${this.leg.detail}` : `Streets of the town centre, with ${net.works.length} works on this date.`,
    });
  }

  renderWorks() {
    const net = this.networkFor(this.date);
    const box = this.doc.querySelector("#works-list");
    box.replaceChildren();
    if (!net.works.length) {
      box.append(el("p", `No works on ${net.dateText}.`, "hint"));
      return;
    }
    const ul = el("ul");
    for (const w of net.works) {
      const path = net.paths.find(p => p.id === w.path);
      ul.append(el("li", `${path.name}: ${w.text}, ${w.from} to ${w.to}.`));
    }
    box.append(ul);
  }

  /**
   * The table of every measured path.
   */
  renderStreets() {
    const body = this.doc.querySelector("#streets-table tbody");
    const net = StreetsData.network(this.today);
    for (const p of net.paths) {
      const row = el("tr");
      const cells = [
        p.name, `${p.lengthM} m`, `${p.gradientPct}%`, `${p.widthCm} cm`, p.surface,
        p.kerbCm ? `${p.kerbCm} cm` : "Dropped", p.steps ? String(p.steps) : "None", p.note || "",
      ];
      cells.forEach((text, i) => {
        const cell = el(i === 0 ? "th" : "td", text);
        if (i === 0) {
          cell.scope = "row";
        }
        row.append(cell);
      });
      body.append(row);
    }
  }
}

// Needs the page's form accepts, for the action's schema.
export const MOBILITY = Object.keys(AccessMatch.MOBILITY);

if (typeof document !== "undefined") {
  App.page = new StreetsPage(document);
  App.page.start();
}
