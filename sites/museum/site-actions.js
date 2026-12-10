// Registers Wrenmouth Sea Museum's operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Both actions only read.
import { App } from "./js/museum-page.js";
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
      description: "Read Wrenmouth Sea Museum's galleries (what is on each floor), opening hours, entry, address, phone, today's date and what the museum does not offer. Changes nothing. Call it before answering about galleries, hours, entry or contact details. Tours, quiet mornings and access are in website_get_access_facts.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page ? App.page.getState() : VenueData.publicState(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
