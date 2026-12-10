// The find_performances read, shared by the page's actions (site-actions.js) and the
// bridge (bridge/bridge-actions.js). It needs only the store, never the page.
import { AccessFacts } from "../kit/access-facts.js";

export class PerformanceActions {
  /**
   * The read of performances with their access features and seats left. The page and the
   * bridge share it.
   *
   * :param store: The booking store.
   * :param shared: True for the bridge copy that every site may call.
   * :return: The action definition.
   */
  static findPerformancesAction(store, shared = false) {
    const definition = {
      name: "find_performances",
      description: "Find performances from a date: each with its id, date, time, access features (captioned, audio described, relaxed, sign language) and wheelchair spaces and companion seats left. Changes nothing. Call it before naming a performance or its id, again in each turn that needs it.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          from: {type: "string", format: "date", description: "First date, YYYY-MM-DD. Leave out for today."},
          days: {type: "integer", minimum: 1, maximum: 28, description: "How many days to cover. Default 14."},
          feature: {type: "string", enum: Object.keys(AccessFacts.FEATURES), description: "Only performances with this access feature."},
        },
      },
      execute: args => ({
        today: store.today,
        todayText: AccessFacts.dateText(store.today),
        performances: store.performances(args.from, args.days || 14, args.feature || null),
      }),
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

}
