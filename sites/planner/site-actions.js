// Registers Access Ahead's operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module"; the names in "actions.agentTools" become
// website_<name> tools. Two reads and four writes; every write changes only what the
// visitor sees on this page and can change back there.
import { App } from "./js/planner-page.js";
import { VenueDirectory } from "./js/venue-directory.js";
import { AccessMatch } from "./kit/access-match.js";

class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.planStateAction());
    actions.register(SiteActions.listVenuesAction());
    actions.register(SiteActions.updateNeedsAction());
    actions.register(SiteActions.setDayAction());
    actions.register(SiteActions.planTimesAction());
    actions.register(SiteActions.clearPlanAction());
  }

  static planStateAction() {
    return {
      name: "get_plan_state",
      description: "Read the day plan: today's date, the plan's date, who is coming and each person's needs in words (the plan is checked for all of them together), and for each venue, including any the visitor added by its address, its time and, once its facts have arrived, the verdict this page's code worked out for every need (Works, With care, Doesn't work, Not known) with the measured reason and who it is for, each person's result, questions to ask, notices, performances and access requests; the route between each pair of stops with its verdict, length, warnings, step-by-step directions, a gentler way or a bus; the planned times with their reasons and where the toilet a visitor needs is, once planned; and the best days in the next four weeks, once the visitor has pressed Find days that work. Changes nothing. Call it before planning, and again after asking venues, in the same turn: venue facts reach this page directly, not through the venue's reply.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page.getState(),
    };
  }

  static listVenuesAction() {
    return {
      name: "list_access_venues",
      description: "List the venues that publish measured access facts: name, kind, what they offer, page link and agent network address. Changes nothing.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => ({venues: VenueDirectory.publicList()}),
    };
  }

  static updateNeedsAction() {
    const properties = {
      person: {type: "string", maxLength: 24, description: "Who these needs are for. Leave it out for the visitor. For someone coming with them, the name or label the visitor uses, such as Sam or Dad: they are added to the group. Names stay on this page."},
      mobility: {type: "string", enum: Object.keys(AccessMatch.MOBILITY), description: "How this person gets around."},
      chairWidthCm: {type: "integer", minimum: 40, maximum: 150, description: "Width of their wheelchair or scooter in cm, if they said."},
      maxStepCm: {type: "integer", minimum: 0, maximum: 50, description: "Highest single step they can manage in cm; 0 for no steps at all."},
      stairs: {type: "string", enum: Object.keys(AccessMatch.STAIRS), description: "Stairs between floors: yes, few or no."},
      maxWalkM: {type: "integer", minimum: 0, maximum: 5000, description: "Furthest they can walk or wheel without a rest, in metres."},
      transferSide: {type: "string", enum: ["either", "left", "right"], description: "The side of an accessible toilet they move onto it from, as they face the toilet, if they said."},
    };
    for (const [flag, label] of Object.entries(AccessMatch.FLAGS)) {
      properties[flag] = {type: "boolean", description: `${label}: true if they need it, false if they say they do not.`};
    }
    return {
      name: "update_needs",
      description: "Call it only when the visitor tells you about their access needs, or those of someone coming with them (then set person, one call per person). Pass only what they said; every other need stays as it is. Updates the needs form on this page, which they can change there. Needs and names stay on this page and are never sent to venues. The plan is checked for everyone together. Returns the needs in words.",
      effect: "write",
      inputSchema: {type: "object", additionalProperties: false, properties: properties},
      execute: args => App.page.updateNeeds(args),
    };
  }

  static setDayAction() {
    return {
      name: "set_day",
      description: "Call it only when the visitor says which day, or which venues at what times. Sets the plan's date and each venue's time, which order the day. Returns the plan state, or ok false with a reason and nothing changed. It asks no venue: ask the venues for their facts for the date.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: {type: "string", format: "date", description: "The day, YYYY-MM-DD, worked out from today's date in website_get_plan_state."},
          stops: {
            type: "array",
            maxItems: 6,
            description: "Times for the venues the visitor named.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["venue"],
              properties: {
                venue: {type: "string", maxLength: 80, description: "Venue id from website_get_plan_state: cafe, museum, theatre, or a venue the visitor added."},
                time: {type: "string", maxLength: 5, description: "Arrival or start time as HH:MM, such as 12:30. Leave out to clear it."},
              },
            },
          },
        },
      },
      execute: args => App.page.setDay(args),
    };
  }

  static planTimesAction() {
    const time = description => ({type: "string", maxLength: 5, description: description});
    return {
      name: "plan_times",
      description: "Call it only when the visitor asks you to plan or choose the times, or the order, of their day. This page's code works out the order of the stops and when to arrive at each, from the venues' facts for the plan's date and the journeys at the visitor's pace: hours, performances, quiet times and sessions they need, a rest between stops. It sets each venue's time on the page and returns the day with the reason for each time, stops left out and why, and notes. It asks no venue: when facts for the date are missing it says which, and changes nothing.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          startAfter: time("Earliest start as HH:MM, if the visitor said. Default 10:00."),
          doneBy: time("Latest finish as HH:MM, if the visitor said. Default 22:00."),
          restMinutes: {type: "integer", minimum: 0, maximum: 120, description: "Rest between stops in minutes, if the visitor said. Default 15."},
          maxOutHours: {type: "integer", minimum: 1, maximum: 16, description: "Most hours the visitor can be out, if they said."},
          keepTimes: {type: "boolean", description: "False to plan every time afresh; by default times already set are kept."},
        },
      },
      execute: args => App.page.planTimes(args),
    };
  }

  static clearPlanAction() {
    return {
      name: "clear_plan",
      description: "Call it only when the visitor asks to start the plan again. Clears every venue's facts and times on this page; needs and sent requests stay.",
      effect: "write",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page.clearPlan(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
