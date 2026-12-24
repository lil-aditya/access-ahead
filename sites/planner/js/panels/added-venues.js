// The planner's venues added by address: adding and removing them, links that fill in
// an address, and asking them with the other sites.
// Its methods join the planner page's (see planner-page.js), so `this` is the page.
import { VenueDirectory } from "../venue-directory.js";
import { VenueAdder } from "../venue-adder.js";
import { NeedsStore } from "../needs-store.js";

export class AddedVenues {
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
    await Promise.all(waiting.map(v => this.checkByHand(v.id, "Asked with the other sites, as you agreed when you added it")));
  }
}
