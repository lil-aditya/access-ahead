// Access Statement kit: access-actions.js
//
// Makes the get_access_facts action a venue registers twice: once on its own page, for
// its own assistant, and once in its action bridge, shared with every agent site. Both
// run the venue's own code on the venue's origin and return the same facts.

import { AccessFacts } from "./access-facts.js";
import { AccessRoute } from "./access-route.js";

/**
 * The venue side of the kit: the read action other agents call.
 */
export class AccessActions {
  /**
   * The action's name. Callers recognize access facts by it.
   */
  static NAME = "get_access_facts";

  /**
   * What the model reads about the action.
   */
  static DESCRIPTION = "Read this venue's measured access facts for one date: the step-free way in and door widths, each floor and whether the lift works that day, accessible and Changing Places toilets, hearing loop, quiet times, sessions that day (captioned, relaxed, audio described, sign language) with the next date of each, help, parking and temporary notices. Changes nothing. Call it before answering any access question, with the date the visitor means; leave date out for today. A null fact means the venue has not measured it: say so, never guess.";

  /**
   * The same, for other sites: the calling page checks the facts against its own
   * visitor's needs, so nothing about the visitor is ever needed here.
   */
  static BRIDGE_DESCRIPTION = "Read this venue's public, measured access facts for one date: the step-free way in and door widths, each floor and whether the lift works that day, accessible and Changing Places toilets, hearing loop, quiet times, sessions that day with the next date of each, help, parking and temporary notices. Changes nothing. Call it once with the date in the request; leave date out for today. It needs no detail about the visitor: the calling site checks the facts against its visitor's needs itself.";

  /**
   * Make the action definition.
   *
   * :param options: loadStatement, an async function that returns the venue's statement;
   *   shared, true for the bridge copy that every site may call; enrich, an optional
   *   function (session, date) giving live session details, such as wheelchair spaces left;
   *   today, an optional function giving today's ISO date, for tests.
   * :return: The action definition for actions.register().
   */
  static factsAction({loadStatement, shared = false, enrich = null, today = null}) {
    const definition = {
      name: AccessActions.NAME,
      description: shared ? AccessActions.BRIDGE_DESCRIPTION : AccessActions.DESCRIPTION,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: {
            type: "string",
            format: "date",
            description: "The visit date as YYYY-MM-DD. Leave it out for today.",
          },
        },
      },
      execute: async args => {
        const statement = await loadStatement();
        const day = typeof today === "function" ? today() : AccessFacts.todayIso();
        return AccessFacts.forDate(statement, args.date || day, {today: day, enrich: enrich});
      },
    };
    if (shared) {
      // The facts are what the venue's own access page shows, so every site may read them.
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

  /**
   * Make the get_street_network action a town or area registers: its measured street
   * network for one date, with that day's works. Public data: a planning page works out
   * routes from it on the visitor's own device, so it needs nothing about the visitor.
   *
   * :param options: loadNetwork, an async function that returns the published network;
   *   shared, true for the bridge copy that every site may call; today, for tests.
   * :return: The action definition for actions.register().
   */
  static streetNetworkAction({loadNetwork, shared = false, today = null}) {
    const definition = {
      name: "get_street_network",
      description: shared
        ? "Read the public street network for one date: places, bus stops, and every path with its measured length, gradient, width, surface, kerbs and steps, with that day's works. Changes nothing. Call it once with the date in the request; leave date out for today. It needs nothing about the visitor: the calling site works out routes itself."
        : "Read the measured street network for one date: places, bus stops, and every path with its length, gradient, width, surface, kerbs and steps, with that day's works, such as a narrowed pavement or a closed street. Changes nothing. Call it before answering about a street or works on a date; leave date out for today.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: {type: "string", format: "date", description: "The date as YYYY-MM-DD. Leave it out for today."},
        },
      },
      execute: async args => {
        const network = await loadNetwork();
        const day = typeof today === "function" ? today() : AccessFacts.todayIso();
        return AccessRoute.forDate(network, args.date || day, {today: day});
      },
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

  /**
   * Make the get_access_statement action: the venue's whole published statement, with live
   * session details (such as wheelchair spaces left) for the coming weeks. A calling page
   * works out the facts for any date itself, so the venue does not even learn which dates
   * a visitor is looking at. It takes no arguments.
   *
   * :param options: loadStatement, enrich (optional live details per session), shared,
   *   days (how many days of live details, default 28) and today (for tests).
   * :return: The action definition for actions.register().
   */
  static statementAction({loadStatement, enrich = null, shared = false, days = 28, today = null}) {
    const definition = {
      name: "get_access_statement",
      description: "Read this venue's whole published access statement, with live session details for the coming weeks, so a calling page can work out the access facts for any date itself. Takes nothing and changes nothing.",
      effect: "read",
      inputSchema: {type: "object", additionalProperties: false, properties: {}},
      execute: async () => {
        const statement = await loadStatement();
        const day = typeof today === "function" ? today() : AccessFacts.todayIso();
        const live = {};
        if (typeof enrich === "function") {
          for (let i = 0; i < days; i++) {
            const date = AccessFacts.addDays(day, i);
            for (const session of AccessFacts.sessionsOn(statement, date)) {
              const extra = enrich(session, date);
              if (extra && typeof extra === "object") {
                live[session.id] = extra;
              }
            }
          }
        }
        return {kit: AccessFacts.KIT, statement: statement, live: live, liveFrom: day, liveDays: days};
      },
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

  /**
   * Make the get_street_survey action: the town's whole published street network, with
   * every dated work, so a calling page can work out routes for any date itself. It takes
   * no arguments.
   *
   * :param options: loadNetwork and shared.
   * :return: The action definition for actions.register().
   */
  static streetSurveyAction({loadNetwork, shared = false}) {
    const definition = {
      name: "get_street_survey",
      description: "Read the whole published street network, with every dated work, so a calling page can work out routes for any date itself. Takes nothing and changes nothing.",
      effect: "read",
      inputSchema: {type: "object", additionalProperties: false, properties: {}},
      execute: async () => ({kit: AccessRoute.KIT, survey: await loadNetwork()}),
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }
}
