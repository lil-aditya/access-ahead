// What left this device: every request this page sends to another website, with exactly
// what was in it and why it was sent. The page records each one as it goes: the shared
// reads it calls itself when the visitor presses a button, and the ones the assistant's
// partner networks call after the visitor agrees on a card. Then it checks its own
// record: each request should carry a date, or a range of dates, and nothing else, or
// nothing at all.

export class Outbox {
  /**
   * The requests sent since the page opened, oldest first.
   */
  static entries = [];

  static listeners = new Set();

  /**
   * Record one request as it is sent.
   *
   * :param request: {to: host, site: name, action, sent: the arguments, why: in words}.
   */
  static record(request) {
    Outbox.entries.push({
      at: new Date().toISOString(),
      to: String(request.to || ""),
      site: String(request.site || request.to || ""),
      action: String(request.action || ""),
      sent: request.sent && typeof request.sent === "object" ? {...request.sent} : {},
      why: String(request.why || ""),
    });
    for (const listener of Outbox.listeners) {
      listener();
    }
  }

  /**
   * Call a function whenever a request is recorded.
   */
  static onChange(listener) {
    Outbox.listeners.add(listener);
  }

  /**
   * The arguments that say only when: a date, or a range of dates.
   */
  static DATE_KEYS = ["date", "from", "to", "days"];

  /**
   * Say what kind of thing a request carried.
   *
   * :return: "nothing", "date" (a date or a range of dates) or "other".
   */
  static kind(entry) {
    const keys = Object.keys(entry.sent);
    if (!keys.length) {
      return "nothing";
    }
    return keys.every(k => Outbox.DATE_KEYS.includes(k)) ? "date" : "other";
  }

  /**
   * A code name in words: "request_access_seats" is "request access seats",
   * "wheelchairSpaces" is "wheelchair spaces".
   */
  static words(name) {
    return String(name).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  }

  /**
   * Check the record: how many requests to how many sites, and whether any carried more
   * than a date.
   *
   * :param entries: The requests, by default all of them.
   * :return: {count, sites, onlyDates, others: [entries], text}.
   */
  static summary(entries = Outbox.entries) {
    const sites = new Set(entries.map(e => e.to));
    const others = entries.filter(e => Outbox.kind(e) === "other");
    let text;
    if (!entries.length) {
      text = "Nothing has left this device yet.";
    } else {
      const head = `${entries.length} ${entries.length === 1 ? "request" : "requests"} to ${sites.size} ${sites.size === 1 ? "site" : "sites"}.`;
      text = !others.length
        ? `${head} Each carried a date or dates and nothing else, or nothing at all.`
        : `${head} All but ${others.length} carried a date or dates and nothing else, or nothing at all. The other${others.length === 1 ? "" : "s"}: ${others.map(e => `${Outbox.words(e.action)} to ${e.site}, with ${Object.keys(e.sent).map(Outbox.words).join(", ")}`).join("; ")}.`;
    }
    return {count: entries.length, sites: sites.size, onlyDates: !others.length, others: others, text: text};
  }
}
