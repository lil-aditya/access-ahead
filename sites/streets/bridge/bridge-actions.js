// What Wrenmouth Streets shares with other agent sites through its action bridge: the
// public street network for a date, and the service's public details. Both return only
// what the public page shows, so every site may read them. The route check is not shared:
// a calling site works out routes on its own visitor's device, from the network.
import { StreetsData } from "../js/streets-data.js";
import { AccessActions } from "../kit/access-actions.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_service_state",
      description: "Read Wrenmouth Streets' public service details, the places and bus stops on the network, the works and their dates, and what the service does not offer. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => StreetsData.publicState(),
    });
    actions.register(AccessActions.streetNetworkAction({loadNetwork: async () => StreetsData.network(), shared: true}));
    // The whole survey with every dated work, for pages that work out many dates.
    actions.register(AccessActions.streetSurveyAction({loadNetwork: async () => StreetsData.network(), shared: true}));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
