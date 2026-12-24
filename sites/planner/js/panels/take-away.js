// Take the day away: the day in plain words and read aloud, the calendar file, and a
// link to the day.
// Its methods join the planner page's (see planner-page.js), so `this` is the page.
import { AccessFacts } from "../../kit/access-facts.js";
import { VenueDirectory } from "../venue-directory.js";
import { DayExport } from "../day-export.js";
import { DayLink } from "../day-link.js";
import { DayVoice } from "../day-voice.js";
import { el } from "../page-helpers.js";

export class TakeAway {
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
}
