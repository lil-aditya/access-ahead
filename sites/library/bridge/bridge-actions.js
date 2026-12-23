// The reads Wrenmouth Library shares with other agent sites through its action bridge.
// The bridge loads this module in a hidden frame on the library's origin, which has no
// page, so every read uses the library's data module directly. They return only what the
// public page shows, so every site may call them. Sharing get_access_facts is all it takes
// for a planner such as Access Ahead to add the library by its address.
import { VenueData } from "../js/venue-data.js";
import { AccessActions } from "../kit/access-actions.js";

class BridgeActions {
  /**
   * Every site on the web: the reads return only public facts.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      name: "get_venue_state",
      description: "Read Wrenmouth Library's public services, opening hours, address, phone and what it does not offer. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => VenueData.publicState(),
    });
    actions.register(AccessActions.factsAction({loadStatement: async () => VenueData.statement(), shared: true}));
    // The whole statement, for pages that work out many dates on their visitor's device.
    actions.register(AccessActions.statementAction({loadStatement: async () => VenueData.statement(), shared: true}));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
