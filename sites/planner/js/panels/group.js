// Who's coming: a button per person, adding someone, and each person's own results.
// Its methods join the planner page's (see planner-page.js), so `this` is the page.
import { AccessMatch } from "../../kit/access-match.js";
import { el } from "../page-helpers.js";

export class Group {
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
}
