// What Gull Street Playhouse shares with other agent sites through its action bridge.
// The bridge loads this module in a hidden frame on the theatre's origin, which has no page,
// so everything here uses the data module and the booking store, never the page script.
//
// Three reads return only what the public page shows, so every site may call them. One
// write, an access request, is shared only with the Access Ahead planner and runs in the
// theatre's own window, where the visitor types their own name and email.
import { VenueData } from "../js/venue-data.js";
import { PlayhouseStore } from "../js/playhouse-store.js";
import { PerformanceActions } from "../js/performance-actions.js";
import { AccessActions } from "../kit/access-actions.js";
import { RequestWindow } from "./request-window.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads and the shared write.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const store = new PlayhouseStore();
    actions.register({
      name: "get_venue_state",
      description: "Read Gull Street Playhouse's public show, schedule, prices, box office hours, address, phone and what it does not offer. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => VenueData.publicState(),
    });
    actions.register(AccessActions.factsAction({
      loadStatement: async () => VenueData.statement(),
      shared: true,
      enrich: session => store.enrich(session),
    }));
    actions.register(PerformanceActions.findPerformancesAction(store, true));
    // The whole statement with wheelchair spaces left, for pages that work out many dates.
    actions.register(AccessActions.statementAction({
      loadStatement: async () => VenueData.statement(),
      shared: true,
      enrich: session => store.enrich(session),
    }));
    actions.register(RequestWindow.definition(store));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
