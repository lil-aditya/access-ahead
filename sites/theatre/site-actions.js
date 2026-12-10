// Registers Gull Street Playhouse's operations with the agent runtime. agent-manifest.json
// loads this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Three reads and one write: filling in the access request form,
// which the visitor finishes and sends themselves.
import { App } from "./js/playhouse-page.js";
import { VenueData } from "./js/venue-data.js";
import { PlayhouseStore } from "./js/playhouse-store.js";
import { PerformanceActions } from "./js/performance-actions.js";
import { AccessActions } from "./kit/access-actions.js";

class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const store = App.page ? App.page.store : new PlayhouseStore();
    actions.register(SiteActions.readStateAction());
    actions.register(AccessActions.factsAction({
      loadStatement: async () => VenueData.statement(),
      enrich: session => store.enrich(session),
    }));
    actions.register(PerformanceActions.findPerformancesAction(store));
    actions.register(SiteActions.fillRequestAction(store));
  }

  static readStateAction() {
    return {
      name: "get_venue_state",
      description: "Read Gull Street Playhouse's show, schedule, prices, box office hours, address, today's date, what it does not offer, the access request form as filled in now, and the visitor's own sent requests (references only). Changes nothing. Call it before answering about the show, prices or contact details.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page.getState(),
    };
  }

  static fillRequestAction(store) {
    return {
      name: "fill_access_request",
      description: "Call it only when the visitor asks to book a wheelchair space or companion seat. Fill in the access booking form on this page with a performance id from website_find_performances, the number of wheelchair spaces and companion seats, and any extras. It does not send anything: the visitor types their name and email in the form and presses Send request, so never ask for them. Returns what the form now asks for, or ok false with the box office's reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["performanceId", "wheelchairSpaces", "companionSeats"],
        properties: {
          performanceId: {type: "string", enum: store.requestableIds(), description: "Performance id from website_find_performances."},
          wheelchairSpaces: {type: "integer", minimum: 0, maximum: 2, description: "Wheelchair spaces, 0 to 2."},
          companionSeats: {type: "integer", minimum: 0, maximum: 2, description: "Companion seats beside them, 0 to 2. Companions are free."},
          aisleSeat: {type: "boolean", description: "An aisle seat for an assistance dog."},
          headset: {type: "boolean", description: "An infrared headset kept at the cloakroom."},
          meetAtDoor: {type: "boolean", description: "Front of house meets the visitor at the door."},
        },
      },
      execute: args => App.page.fillAccessRequest(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
