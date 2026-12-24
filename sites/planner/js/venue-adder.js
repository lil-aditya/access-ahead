// Adds a venue by its address. Any agentic website that publishes its access facts with
// the Access Statement kit can be added: this reads the site's public agent manifest and
// calls the get_access_facts read its action bridge shares, with only the date, as the
// planner does for its own venues. A site that does not share that read is refused, with
// the reason. Nothing about the visitor is sent.
import { AccessFacts } from "../kit/access-facts.js";
import { BridgeCheck } from "./bridge-check.js";
import { VenueDirectory } from "./venue-directory.js";
import { SITES } from "../config.js";

export class VenueAdder {
  /**
   * Give the origin of an address as a visitor types it: "wrenmouth-library.pages.dev",
   * "https://example.org/visit/", or "localhost:8096" on this machine. Only https is used,
   * except for this machine's own addresses.
   *
   * :param text: The address.
   * :return: The origin.
   * :raises Error: With a reason to show the visitor.
   */
  static originOf(text) {
    const typed = String(text || "").trim();
    if (!typed) {
      throw new Error("Type the venue's web address, such as wrenmouth-library.pages.dev.");
    }
    if (typed.length > 300 || /\s/.test(typed)) {
      throw new Error("That does not look like a web address.");
    }
    const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `${loopback.test(typed) ? "http" : "https"}://${typed}`;
    let url;
    try {
      url = new URL(withScheme);
    } catch {
      throw new Error("That does not look like a web address.");
    }
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
      throw new Error("Only https addresses can be added.");
    }
    if (url.username || url.password) {
      throw new Error("Leave any name or password out of the address.");
    }
    if (!isLoopback && !url.hostname.includes(".")) {
      throw new Error("That does not look like a web address.");
    }
    return url.origin;
  }

  /**
   * Check that an address is a venue that publishes access facts, and fetch its facts
   * for the date.
   *
   * :param text: The address as typed.
   * :param date: The plan's ISO date: the only thing sent.
   * :return: {entry: {origin, name, kind, network}, facts}, facts sanitized.
   * :raises Error: With a reason to show the visitor.
   */
  static async inspect(text, date) {
    const origin = VenueAdder.originOf(text);
    const site = {origin: origin, host: new URL(origin).host};
    const known = VenueDirectory.byOrigin(origin);
    if (known) {
      throw new Error(`${known.name} is already in your plan.`);
    }
    // The planner itself, the town's streets service and the Builder publish no venue's facts.
    if (["planner", "streets", "builder"].some(name => SITES[name] === origin)) {
      throw new Error(`${site.host} is part of Access Ahead, not a venue.`);
    }
    if (VenueDirectory.added.length >= VenueDirectory.MAX_ADDED) {
      throw new Error(`You can add up to ${VenueDirectory.MAX_ADDED} venues. Remove one first.`);
    }
    let manifest;
    let response;
    try {
      // A public file: no cookies or credentials go with it.
      response = await fetch(new URL("agent-manifest.json", `${origin}/`), {credentials: "omit"});
    } catch (error) {
      throw new Error(BridgeCheck.reason(error, site.host));
    }
    try {
      if (!response.ok) {
        throw new Error(`it answered ${response.status}`);
      }
      manifest = await response.json();
    } catch (error) {
      throw new Error(`${site.host} is not an agentic website this page can read: ${error.message.replace(/^Unexpected token.*/, "its agent-manifest.json is not JSON")}. A site needs a public agent-manifest.json to join.`);
    }
    let raw;
    try {
      raw = await BridgeCheck.fetchFacts(site, date, "You pressed Add");
    } catch (error) {
      throw new Error(/does not share|publishes no action bridge/.test(error.message)
        ? `${site.host} does not share access facts with other sites, so it cannot join a plan.`
        : BridgeCheck.reason(error, site.host));
    }
    if (raw?.ok === false) {
      throw new Error(`${site.host} would not give facts for ${AccessFacts.dateText(date)}: ${String(raw.reason || "").slice(0, 200)}`);
    }
    let facts;
    try {
      facts = AccessFacts.sanitize(raw);
    } catch {
      throw new Error(`${site.host} answered, but not with access facts from the Access Statement kit.`);
    }
    const network = Array.isArray(manifest?.networks) ? manifest.networks[0]?.name : null;
    return {
      entry: {
        origin: origin,
        name: facts.venue.name || site.host,
        kind: facts.venue.kind || "venue",
        network: typeof network === "string" ? network : null,
        blurb: facts.venue.address ? `${facts.venue.address}.` : null,
      },
      facts: facts,
    };
  }
}
