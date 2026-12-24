// The Builder's two pure reads, used by its page (site-actions.js) and shared with every
// agentic website through its bridge (bridge/bridge-actions.js): measuring tips, and a
// check of any access statement. Neither needs the page or anything about anyone.
import { BuilderModel } from "./builder-model.js";
import { AccessFacts } from "../kit/access-facts.js";
import { AccessProfiles } from "../kit/access-profiles.js";

export class SharedActions {
  static tipsAction(shared = false) {
    const definition = {
      name: "get_measuring_tips",
      description: "Read how to measure and describe each field of an access statement: its label, unit and a measuring tip. Give field to read one, or leave it out for all. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          field: {type: "string", enum: BuilderModel.fields().map(f => f.path), description: "A field path, such as entrance.doorWidthCm."},
        },
      },
      execute: args => ({
        tips: BuilderModel.fields()
          .filter(f => !args.field || f.path === args.field)
          .map(f => ({field: f.path, label: f.label, unit: f.unit || null, tip: f.tip || null})),
        rule: "Leave anything you have not measured blank: visitors then see 'not known', never a guess.",
      }),
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

  static checkAction(shared = false) {
    const definition = {
      name: "check_statement",
      description: "Check an access statement given as JSON text: mistakes to fix, how many of the questions disabled visitors ask most it answers, with the ones it does not, and how it works today for eight kinds of visitor, with the questions that would help the most of them. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["json"],
        properties: {
          json: {type: "string", maxLength: 60000, description: "The statement's JSON text."},
        },
      },
      execute: args => SharedActions.check(args.json),
    };
    if (shared) {
      definition.availability = "bridge";
      definition.callerOrigins = ["*"];
    }
    return definition;
  }

  /**
   * Check a statement's JSON text.
   *
   * :param json: The text.
   * :return: {ok, problems, completeness, unanswered} or {ok: false, reason}.
   */
  static check(json) {
    let statement;
    try {
      statement = JSON.parse(json);
    } catch {
      return {ok: false, reason: "That is not JSON."};
    }
    if (!statement || typeof statement !== "object" || Array.isArray(statement)) {
      return {ok: false, reason: "An access statement is a JSON object."};
    }
    const score = AccessFacts.completeness(statement);
    let visitors = null;
    try {
      const facts = AccessFacts.forDate(statement, AccessFacts.todayIso());
      visitors = facts.ok === false ? null : AccessProfiles.summary(facts);
    } catch {
      visitors = null;
    }
    return {
      ok: true,
      problems: AccessFacts.problems(statement),
      completeness: `${score.answered} of ${score.total} (${score.percent}%)`,
      unanswered: score.missing.map(m => m.question),
      throughVisitorsEyes: visitors,
    };
  }
}
