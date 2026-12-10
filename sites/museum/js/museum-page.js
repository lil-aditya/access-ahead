// Wrenmouth Sea Museum's page: renders the galleries and the access guide, and exports the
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
 * The museum's page.
 */
class MuseumPage {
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
    this.renderGalleries();
    this.renderNotice();
    const url = `${new URL("../", import.meta.url).href}${VenueData.VENUE.id}`;
    this.doc.querySelector("#agent-url").textContent = url;
    this.doc.querySelector("#planner-link").href = `${SITES.planner}/`;
    AccessPage.mount(this.doc.querySelector("#access-guide"), {
      loadStatement: async () => VenueData.statement(),
      idPrefix: "museum-access",
      headingLevel: 3,
    }).catch(error => {
      this.doc.querySelector("#access-guide").textContent = "The access guide could not load. Call us on 01632 960388.";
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
   * Render one card per gallery.
   */
  renderGalleries() {
    const box = this.doc.querySelector("#gallery-list");
    for (const gallery of VenueData.GALLERIES) {
      const card = this.doc.createElement("li");
      card.className = "gallery";
      const floor = this.doc.createElement("p");
      floor.className = "gallery-floor";
      floor.textContent = gallery.floor;
      const name = this.doc.createElement("h3");
      name.textContent = gallery.name;
      const about = this.doc.createElement("p");
      about.textContent = gallery.about;
      card.append(floor, name, about);
      box.append(card);
    }
  }

  /**
   * Show the temporary notices from the access statement at the top of the page.
   */
  renderNotice() {
    const statement = VenueData.statement();
    const box = this.doc.querySelector("#notices");
    for (const notice of statement.notices) {
      const p = this.doc.createElement("p");
      p.textContent = `${notice.text}, from ${notice.from} to ${notice.to}.`;
      box.append(p);
    }
    box.hidden = !statement.notices.length;
  }
}

if (typeof document !== "undefined") {
  App.page = new MuseumPage(document);
  App.page.start();
}
