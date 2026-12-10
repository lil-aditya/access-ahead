// Saltgrass Café's page: renders the menu and the access guide, and exports the page
// object (App.page) that the assistant's actions read.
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
 * The café's page.
 */
class CafePage {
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
    this.renderMenu();
    this.renderAgentNote();
    AccessPage.mount(this.doc.querySelector("#access-guide"), {
      loadStatement: async () => VenueData.statement(),
      idPrefix: "cafe-access",
      headingLevel: 3,
    }).catch(error => {
      this.doc.querySelector("#access-guide").textContent = "The access guide could not load. Call us on 01632 960214.";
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
   * Render the menu, grouped by section.
   */
  renderMenu() {
    const box = this.doc.querySelector("#menu-list");
    const sections = [...new Set(VenueData.MENU.map(item => item.section))];
    for (const section of sections) {
      const group = this.doc.createElement("section");
      group.className = "menu-group";
      const heading = this.doc.createElement("h3");
      heading.textContent = section;
      const list = this.doc.createElement("ul");
      for (const item of VenueData.MENU.filter(i => i.section === section)) {
        const li = this.doc.createElement("li");
        li.className = "menu-item";
        const top = this.doc.createElement("p");
        top.className = "menu-top";
        const name = this.doc.createElement("span");
        name.className = "menu-name";
        name.textContent = item.name;
        const price = this.doc.createElement("span");
        price.className = "menu-price";
        price.textContent = item.price;
        top.append(name, price);
        const about = this.doc.createElement("p");
        about.textContent = item.about;
        const tags = this.doc.createElement("p");
        tags.className = "menu-tags";
        const diet = item.diet.length ? `${item.diet.join(", ")}. ` : "";
        tags.textContent = `${diet}Contains: ${item.allergens.join(", ")}.`;
        li.append(top, about, tags);
        list.append(li);
      }
      group.append(heading, list);
      box.append(group);
    }
  }

  /**
   * Show the network URL that other agents call, and link to the Access Ahead planner.
   */
  renderAgentNote() {
    const url = `${new URL("../", import.meta.url).href}${VenueData.VENUE.id}`;
    this.doc.querySelector("#agent-url").textContent = url;
    const planner = this.doc.querySelector("#planner-link");
    planner.href = `${SITES.planner}/`;
  }
}

if (typeof document !== "undefined") {
  App.page = new CafePage(document);
  App.page.start();
}
