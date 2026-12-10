// Registers Saltgrass Café's operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Both actions only read.
import { App } from "./js/cafe-page.js";
import { VenueData } from "./js/venue-data.js";
import { AccessActions } from "./kit/access-actions.js";

class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(AccessActions.factsAction({loadStatement: async () => VenueData.statement()}));
  }

  /**
   * Describe the read of the menu, hours and contact details.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_venue_state",
      description: "Read Saltgrass Café's menu (dishes, prices, dietary labels, allergens), opening hours, address, phone, today's date and what the café does not offer. Changes nothing. Call it before answering about food, prices, allergens, hours or contact details.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page ? App.page.getState() : VenueData.publicState(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
