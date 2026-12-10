// What Access Ahead shares with other agent sites through its action bridge: the public
// list of venues that publish access facts. It returns nothing about any visitor, so every
// site may read it. The bridge frame has no page, so this uses the directory module only.
import { VenueDirectory } from "../js/venue-directory.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "list_access_venues",
      description: "List the venues that publish measured access facts: name, kind, what they offer, page link and agent network address. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => ({venues: VenueDirectory.publicList()}),
    });
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
