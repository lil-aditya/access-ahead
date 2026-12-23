// Wrenmouth Library's page: renders the services and the access guide, and exports the
// page object (App.page) that the assistant's actions read.
import { VenueData } from "./venue-data.js";
import { AccessPage } from "../kit/access-page.js";
import { SITES } from "../config.js";

export class App {
  /**
   * The one page object. site-actions.js reads it.
   */
  static page = null;
}

/**
 * The library's page.
 */
class LibraryPage {
  /**
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
  }

  /**
   * Render everything the page shows.
   */
  start() {
    this.renderServices();
    this.renderAgentNote();
    AccessPage.mount(this.doc.querySelector("#access-guide"), {
      loadStatement: async () => VenueData.statement(),
      idPrefix: "library-access",
      headingLevel: 3,
    }).catch(error => {
      this.doc.querySelector("#access-guide").textContent = "The access guide could not load. Call us on 01632 960655.";
      console.error(error);
    });
  }

  /**
   * The page's data, as the assistant reads it.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return VenueData.publicState();
  }

  /**
   * Render what the library offers, one card each.
   */
  renderServices() {
    const list = this.doc.querySelector("#service-list");
    for (const service of VenueData.SERVICES) {
      const li = this.doc.createElement("li");
      li.className = "service";
      const floor = this.doc.createElement("p");
      floor.className = "service-floor";
      floor.textContent = service.floor;
      const name = this.doc.createElement("h3");
      name.textContent = service.name;
      const about = this.doc.createElement("p");
      about.textContent = service.about;
      li.append(floor, name, about);
      list.append(li);
    }
  }

  /**
   * Show this site's address and network URL, and the link that opens Access Ahead with
   * the address filled in, ready for the visitor to add.
   */
  renderAgentNote() {
    const base = new URL("../", import.meta.url);
    this.doc.querySelector("#agent-url").textContent = `${base.href}${VenueData.VENUE.id}`;
    for (const code of this.doc.querySelectorAll(".site-address")) {
      code.textContent = base.host;
    }
    const planner = this.doc.querySelector("#planner-add-link");
    planner.href = `${SITES.planner}/#add=${encodeURIComponent(base.origin)}`;
  }
}

if (typeof document !== "undefined") {
  App.page = new LibraryPage(document);
  App.page.start();
}
