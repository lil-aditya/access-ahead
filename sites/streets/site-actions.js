// Registers Wrenmouth Streets' operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Three reads. check_route stays on this page: it is not shared
// with other sites, so no site is ever asked to send a visitor's needs here.
import { App, MOBILITY } from "./js/streets-page.js";
import { StreetsData } from "./js/streets-data.js";
import { AccessActions } from "./kit/access-actions.js";
import { AccessMatch } from "./kit/access-match.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_service_state",
      description: "Read Wrenmouth Streets' service details, today's date, the places and bus stops on the network, the works and their dates, and what the service does not offer. Changes nothing.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page ? App.page.getState() : StreetsData.publicState(),
    });
    actions.register(AccessActions.streetNetworkAction({loadNetwork: async () => StreetsData.network()}));
    const places = StreetsData.network().places.map(p => p.id);
    actions.register({
      name: "check_route",
      description: "Check the step-free route between two places on a date for the visitor's own needs, in this page: the route, its length and time, anything steep, rough or narrow, works in the way, a gentler way, or a bus when there is no route. Changes nothing. Use place ids from website_get_service_state, and only the needs the visitor gave.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["from", "to"],
        properties: {
          from: {type: "string", enum: places, description: "Start place id."},
          to: {type: "string", enum: places, description: "End place id."},
          date: {type: "string", format: "date", description: "YYYY-MM-DD; leave out for today."},
          mobility: {type: "string", enum: MOBILITY, description: "How the visitor gets around."},
          chairWidthCm: {type: "integer", minimum: 40, maximum: 150, description: "Wheelchair or scooter width in cm, if given."},
          maxStepCm: {type: "integer", minimum: 0, maximum: 50, description: "Highest kerb or step they manage in cm."},
          stairs: {type: "string", enum: Object.keys(AccessMatch.STAIRS), description: "Stairs: yes, few or no."},
          maxWalkM: {type: "integer", minimum: 0, maximum: 5000, description: "Furthest they go without a rest, in metres."},
        },
      },
      execute: args => App.page.checkRoute(args),
    });
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
