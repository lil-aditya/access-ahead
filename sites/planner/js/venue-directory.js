// The venues Access Ahead can ask: each one an agentic website on its own origin that
// publishes its access facts with the Access Statement kit.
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
   * Give every venue with its addresses for this environment.
   *
   * :return: The venues, each with origin, host, page and networkUrl.
   */
  static all() {
    return VenueDirectory.VENUES.map(v => {
      const origin = SITES[v.id];
      return {
        ...v,
        origin: origin,
        host: new URL(origin).host,
        page: `${origin}/`,
        networkUrl: `${origin}/${v.network}`,
      };
    });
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
   * The public directory other sites and the assistant read.
   *
   * :return: Plain JSON data.
   */
  static publicList() {
    return VenueDirectory.all().map(v => ({
      id: v.id, name: v.name, kind: v.kind, about: v.blurb, page: v.page, network: v.networkUrl,
      publishes: "Measured access facts for any date, through get_access_facts.",
    }));
  }
}
