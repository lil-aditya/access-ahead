// A link to a day: the date and each stop's time, in the address's fragment, such as
// #day=2027-01-09&cafe=12:30&theatre=19:30. A companion who opens it sees the same day and
// checks it against their own needs. It never holds anything about the visitor's needs,
// and browsers never send the fragment to any server.
import { AccessFacts } from "../kit/access-facts.js";
import { VenueDirectory } from "./venue-directory.js";

export class DayLink {
  static TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

  /**
   * The venue ids a link may hold, in the directory's order.
   */
  static venueIds() {
    return VenueDirectory.VENUES.map(v => v.id);
  }

  /**
   * Write a day as a fragment.
   *
   * :param date: The ISO date.
   * :param times: venueId -> "HH:MM" or null. Unknown venues and bad times are left out.
   * :return: The fragment, starting with "#".
   */
  static encode(date, times = {}) {
    const parts = [`day=${date}`];
    for (const id of DayLink.venueIds()) {
      const time = times[id];
      if (typeof time === "string" && DayLink.TIME.test(time)) {
        parts.push(`${id}=${time}`);
      }
    }
    return `#${parts.join("&")}`;
  }

  /**
   * Read a day from a fragment. Only the date and the known venues' times are read: any
   * other key is ignored, so nothing else in a link can reach the page's state.
   *
   * :param hash: The fragment, with or without "#".
   * :return: {date, stops: [{venue, time}]} with every venue, its time null when the link
   *     gives none or a bad one; or null when the fragment holds no valid date.
   */
  static decode(hash) {
    const text = String(hash || "").replace(/^#/, "");
    if (!text) {
      return null;
    }
    const params = new URLSearchParams(text);
    const date = params.get("day");
    if (!AccessFacts.parseDate(date)) {
      return null;
    }
    const stops = DayLink.venueIds().map(id => {
      const time = params.get(id);
      return {venue: id, time: time && DayLink.TIME.test(time) ? time : null};
    });
    return {date: date, stops: stops};
  }
}
