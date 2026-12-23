// The venues Access Ahead can ask: each one an agentic website on its own origin that
// publishes its access facts with the Access Statement kit. Three come with the planner;
// the visitor can add more by their address (js/venue-adder.js). An added venue is kept
// on this device, as its address and the name it gave, and nowhere else.
import { SITES } from "../config.js";

export class VenueDirectory {
  /**
   * The venues, with their network names on their own sites.
   */
  static VENUES = [
    {id: "cafe", name: "Saltgrass Café", kind: "Café", network: "saltgrass_cafe",
      blurb: "Breakfast, lunch and cake on the harbour."},
    {id: "museum", name: "Wrenmouth Sea Museum", kind: "Museum", network: "wrenmouth_sea_museum",
      blurb: "Boats, storms and lighthouses on the quay. Free entry."},
    {id: "theatre", name: "Gull Street Playhouse", kind: "Theatre", network: "gull_street_playhouse",
      blurb: "The Lighthouse Keeper's Daughter, Tuesday to Saturday."},
  ];

  /**
   * How many venues a visitor can add: with the three above, the most the day's
   * scheduler works out at once.
   */
  static MAX_ADDED = 3;

  /**
   * Where added venues are kept on this device.
   */
  static KEY = "access-ahead-venues";

  /**
   * Venues the visitor added: {id, origin, name, kind, network, blurb}.
   */
  static added = [];

  /**
   * Give every venue with its addresses for this environment.
   *
   * :return: The venues, each with origin, host, page and networkUrl; an added one has
   *   added: true.
   */
  static all() {
    const builtIn = VenueDirectory.VENUES.map(v => ({...v, origin: SITES[v.id], added: false}));
    const added = VenueDirectory.added.map(v => ({...v, added: true}));
    return [...builtIn, ...added].map(v => ({
      ...v,
      host: new URL(v.origin).host,
      page: `${v.origin}/`,
      networkUrl: v.network ? `${v.origin}/${v.network}` : null,
    }));
  }

  /**
   * Find a venue by its id.
   */
  static byId(id) {
    return VenueDirectory.all().find(v => v.id === id) || null;
  }

  /**
   * Find a venue by its origin, such as "http://localhost:8092".
   */
  static byOrigin(origin) {
    return VenueDirectory.all().find(v => v.origin === origin) || null;
  }

  /**
   * Find a venue by the host a consent card shows, such as "localhost:8092".
   */
  static byHost(host) {
    return VenueDirectory.all().find(v => v.host === host) || null;
  }

  /**
   * The id an added venue gets: from its host, safe in an element id.
   *
   * :param origin: The venue's origin.
   * :return: Such as "site-wrenmouth-library-pages-dev".
   */
  static idFor(origin) {
    return `site-${new URL(origin).host.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  }

  /**
   * Check and clean an added venue's entry.
   *
   * :param raw: {origin, name, kind, network}, from the venue or from storage.
   * :return: The entry, or null when it is not a usable one.
   */
  static clean(raw) {
    let url = null;
    try {
      url = new URL(raw?.origin);
    } catch {
      return null;
    }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.origin !== raw.origin || !(url.protocol === "https:" || (loopback && url.protocol === "http:"))) {
      return null;
    }
    const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
    const kind = text(raw.kind, 40);
    return {
      id: VenueDirectory.idFor(url.origin),
      origin: url.origin,
      name: text(raw.name, 80) || url.host,
      kind: kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "Venue",
      network: typeof raw.network === "string" && /^[a-z0-9_]{1,64}$/.test(raw.network) ? raw.network : null,
      blurb: text(raw.blurb, 160) || `It publishes its access facts at ${url.host}.`,
    };
  }

  /**
   * Add a venue the visitor gave the address of.
   *
   * :param raw: Its entry.
   * :return: The venue as all() gives it.
   * :raises Error: When the entry is not usable, the venue is already here, or the list is full.
   */
  static add(raw) {
    const entry = VenueDirectory.clean(raw);
    if (!entry) {
      throw new Error("That is not a venue address this planner can use.");
    }
    if (VenueDirectory.byOrigin(entry.origin)) {
      throw new Error(`${VenueDirectory.byOrigin(entry.origin).name} is already in your plan.`);
    }
    if (VenueDirectory.added.length >= VenueDirectory.MAX_ADDED) {
      throw new Error(`You can add up to ${VenueDirectory.MAX_ADDED} venues. Remove one first.`);
    }
    VenueDirectory.added.push(entry);
    return VenueDirectory.byId(entry.id);
  }

  /**
   * Remove a venue the visitor added.
   *
   * :return: True when it was there.
   */
  static remove(id) {
    const before = VenueDirectory.added.length;
    VenueDirectory.added = VenueDirectory.added.filter(v => v.id !== id);
    return VenueDirectory.added.length !== before;
  }

  /**
   * Read the added venues kept on this device.
   *
   * :param storage: A Storage, or null.
   */
  static load(storage) {
    let saved = [];
    try {
      saved = JSON.parse(storage?.getItem(VenueDirectory.KEY) || "[]");
    } catch {
      saved = [];
    }
    VenueDirectory.added = [];
    for (const raw of Array.isArray(saved) ? saved.slice(0, VenueDirectory.MAX_ADDED) : []) {
      const entry = VenueDirectory.clean(raw);
      if (entry && !VenueDirectory.byOrigin(entry.origin)) {
        VenueDirectory.added.push(entry);
      }
    }
  }

  /**
   * Keep the added venues on this device, or remove the kept copy.
   *
   * :param storage: A Storage, or null.
   * :param keep: False to remove the kept copy.
   */
  static save(storage, keep = true) {
    try {
      if (keep && VenueDirectory.added.length) {
        storage?.setItem(VenueDirectory.KEY, JSON.stringify(VenueDirectory.added));
      } else {
        storage?.removeItem(VenueDirectory.KEY);
      }
    } catch {
      // Storage full or blocked: the venues stay for this visit.
    }
  }

  /**
   * The public directory other sites and the assistant read: the venues that come with
   * the planner.
   *
   * :return: Plain JSON data.
   */
  static publicList() {
    return VenueDirectory.all().filter(v => !v.added).map(v => ({
      id: v.id, name: v.name, kind: v.kind, about: v.blurb, page: v.page, network: v.networkUrl,
      publishes: "Measured access facts for any date, through get_access_facts.",
    }));
  }
}
