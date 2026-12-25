// Wrenmouth Streets' "Publish your own town's streets" panel, for other councils. It reads
// an OpenStreetMap export on this device with the kit's AccessOsm, says what the map gives
// and what to survey next, draws the network, checks a route on it, and offers the network
// to download in the kit's format. Nothing is uploaded: the file never leaves the page.
import { AccessMap } from "../kit/access-map.js";
import { AccessOsm } from "../kit/access-osm.js";
import { AccessRoute } from "../kit/access-route.js";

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

export class ImportPanel {
  /**
   * The kit's sample export, a fictional harbour, and the venues it names by node.
   */
  static SAMPLE = {url: "../samples/harbour-sample.osm", name: "Harbour sample (fictional)", venues: {101: "sample_cafe", 102: "sample_gallery"}};

  /**
   * The most places a route's From and To lists offer: the named ones come first.
   */
  static MAX_CHOICES = 300;

  /**
   * :param doc: The page's document.
   * :param today: Today's ISO date.
   * :param renderLeg: The page's own way of showing a checked route, (box, leg) => void.
   */
  constructor(doc, today, renderLeg) {
    this.doc = doc;
    this.today = today;
    this.renderLeg = renderLeg;
    this.network = null;
    this.report = null;
    this.leg = null;
    this.limits = null;
    this.busy = false;
  }

  $(selector) {
    return this.doc.querySelector(selector);
  }

  start() {
    this.$("#osm-file").addEventListener("change", event => this.loadFile(event.target.files?.[0]));
    this.$("#osm-sample").addEventListener("click", () => this.loadSample());
    this.$("#osm-download").addEventListener("click", () => this.download());
    this.$("#osm-route-form").addEventListener("submit", event => {
      event.preventDefault();
      this.checkRoute();
    });
  }

  /**
   * Mark the sample button busy while a file is read: it keeps focus, and presses wait.
   */
  setBusy(busy) {
    this.busy = busy;
    const button = this.$("#osm-sample");
    button.setAttribute("aria-disabled", String(busy));
    button.textContent = busy ? "Reading the sample…" : "Try a sample export";
  }

  async loadSample() {
    if (this.busy) {
      return;
    }
    this.setBusy(true);
    try {
      const response = await fetch(new URL(ImportPanel.SAMPLE.url, import.meta.url));
      if (!response.ok) {
        throw new Error(`The sample could not be read (${response.status}).`);
      }
      this.$("#osm-name").value = ImportPanel.SAMPLE.name;
      this.load(await response.text(), {name: ImportPanel.SAMPLE.name, fictional: true, venues: ImportPanel.SAMPLE.venues}, "the sample export");
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.setBusy(false);
    }
  }

  loadFile(file) {
    if (!file) {
      return;
    }
    if (file.size > AccessOsm.MAX_TEXT) {
      this.showError("The file is too big to read here: export a smaller area, such as the town centre.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const name = this.$("#osm-name").value.trim() || file.name.replace(/\.[^.]+$/, "");
      this.load(String(reader.result), {name: name}, file.name);
    };
    reader.onerror = () => this.showError(`${file.name} could not be read.`);
    reader.readAsText(file);
  }

  /**
   * Turn an export into a network and show it.
   *
   * :param text: The export's text.
   * :param options: For AccessOsm.toNetwork: name, venues, fictional.
   * :param source: What was read, for the words.
   * :return: True when it worked.
   */
  load(text, options, source) {
    let result;
    try {
      result = AccessOsm.toNetwork(text, {...options, date: this.today});
    } catch (error) {
      this.showError(error.message);
      return false;
    }
    this.network = result.network;
    this.report = result.report;
    this.source = source;
    this.leg = null;
    this.limits = null;
    this.renderReport();
    this.fillPlaces();
    this.renderMap();
    this.$("#osm-route-result").replaceChildren();
    this.$("#osm-network").hidden = false;
    this.$("#osm-result").focus();
    return true;
  }

  showError(reason) {
    this.network = null;
    this.$("#osm-network").hidden = true;
    this.$("#osm-result").replaceChildren(el("p", reason, "route-error"));
    this.$("#osm-result").focus();
  }

  /**
   * The network for today, as routes are worked out on it.
   */
  forToday() {
    return AccessRoute.forDate(this.network, this.today, {today: this.today});
  }

  renderReport() {
    const r = this.report;
    const box = this.$("#osm-result");
    box.replaceChildren();
    const head = el("p", "", "route-verdict v-fits");
    head.append(el("strong", `${this.network.area.name}: ${r.places} places and ${r.paths} paths, ${(r.lengthM / 1000).toFixed(1)} km in all, from ${this.source}.`));
    box.append(head);
    const table = el("table", "", "osm-known");
    table.append(el("caption", "What the map gives"));
    const body = el("tbody");
    for (const [label, value] of [
      ["Slope, and which way it climbs", `${r.known.gradientPct}% of paths`],
      ["Width", `${r.known.widthCm}% of paths`],
      ["Surface", `${r.known.surface}% of paths`],
      ["Kerbs", r.crossings ? `${r.known.kerbCm}% of ${r.crossings} crossings` : "No crossings mapped"],
    ]) {
      const row = el("tr");
      const th = el("th", label);
      th.scope = "row";
      row.append(th, el("td", value));
      body.append(row);
    }
    table.append(body);
    box.append(table);
    if (r.next.length) {
      box.append(el("p", "To survey next", "route-steps-title"));
      const ul = el("ul", "", "route-warnings");
      for (const t of r.next) {
        ul.append(el("li", t));
      }
      box.append(ul);
    } else {
      box.append(el("p", "The map gives every fact the kit uses for these paths."));
    }
    if (r.skipped.length) {
      const details = el("details");
      details.append(el("summary", `${r.skipped.length} left out`));
      const ul = el("ul");
      for (const t of r.skipped.slice(0, 20)) {
        ul.append(el("li", t));
      }
      details.append(ul);
      box.append(details);
    }
    box.append(el("p", "Map data © OpenStreetMap contributors, under the Open Database Licence. The network you download says so.", "hint"));
  }

  /**
   * Offer the places worth routing between: venues and stops, then other named places.
   */
  fillPlaces() {
    const rank = p => (p.venue ? 0 : p.stop ? 1 : p.name === "Path junction" ? 3 : 2);
    const places = [...this.network.places].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
      .filter(p => rank(p) < 3).slice(0, ImportPanel.MAX_CHOICES);
    const form = this.$("#osm-route-form").elements;
    for (const select of [form["osm-from"], form["osm-to"]]) {
      select.replaceChildren(...places.map(p => {
        const option = el("option", p.venue ? `${p.name} (venue)` : p.stop ? `${p.name} (bus stop)` : p.name);
        option.value = p.id;
        return option;
      }));
    }
    const venues = places.filter(p => p.venue);
    form["osm-from"].value = (venues[0] || places[0])?.id || "";
    form["osm-to"].value = (venues[1] || places[1] || places[0])?.id || "";
  }

  checkRoute() {
    if (!this.network) {
      return;
    }
    const f = this.$("#osm-route-form").elements;
    const box = this.$("#osm-route-result");
    if (f["osm-from"].value === f["osm-to"].value) {
      box.replaceChildren(el("p", "Pick two different places.", "route-error"));
      box.focus();
      return;
    }
    const needs = {mobility: f["osm-mobility"].value};
    this.limits = AccessRoute.limits(needs);
    this.leg = AccessRoute.leg(needs, this.forToday(), f["osm-from"].value, f["osm-to"].value);
    this.renderLeg(box, this.leg);
    this.renderMap();
    box.focus();
  }

  renderMap() {
    const net = this.forToday();
    const routes = this.leg?.pathIds?.length ? [{pathIds: this.leg.pathIds}] : [];
    AccessMap.render(this.$("#osm-map"), net, {
      limits: this.leg ? this.limits : null,
      routes: routes,
      idPrefix: "osm-map",
      title: `${net.area.name}, imported from OpenStreetMap`,
      summary: routes.length ? `The route checked: ${this.leg.detail}` : `${net.paths.length} paths imported from OpenStreetMap.`,
    });
  }

  download() {
    if (!this.network) {
      return;
    }
    const slug = (this.network.area.name || "street-network").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "street-network";
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([`${JSON.stringify(this.network, null, 2)}\n`], {type: "application/json"}));
    link.download = `${slug}-street-network.json`;
    this.doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    this.$("#osm-download-note").textContent = `${link.download} is downloaded. Publish it with the kit's get_street_network action, as this site does.`;
  }
}
