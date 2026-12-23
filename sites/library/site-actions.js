// Registers Wrenmouth Library's operations with the agent runtime. agent-manifest.json
// loads this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Both actions only read.
import { App } from "./js/library-page.js";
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
   * Describe the read of the services, hours and contact details.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_venue_state",
      description: "Read Wrenmouth Library's services (what is on each floor), opening hours, address, phone, today's date and what the library does not offer. Changes nothing. Call it before answering about services, computers, hours or contact details. Storytime, talks, quiet hours and access are in website_get_access_facts.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page ? App.page.getState() : VenueData.publicState(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
