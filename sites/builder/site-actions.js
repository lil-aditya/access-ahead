// Registers the Access Statement Builder's operations with the agent runtime. Three reads
// and one write: filling in fields of the draft on this page, which the owner sees and can
// change there. Nothing leaves the browser until the owner downloads the file.
import { App } from "./js/builder-page.js";
import { BuilderModel } from "./js/builder-model.js";
import { SharedActions } from "./js/shared-actions.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_draft",
      description: "Read the owner's draft access statement on this page: the statement so far, how many of the questions visitors ask most it answers, the unanswered ones with their field paths, mistakes to fix, and how it works on the preview date for eight kinds of visitor with the questions that would help the most of them. Changes nothing. Call it before suggesting what to fill in next, and again after filling in.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => App.page.getDraft(),
    });
    actions.register(SiteActions.setFactsAction());
    actions.register(SharedActions.tipsAction());
    actions.register(SharedActions.checkAction());
  }

  /**
   * The write that fills in fields, with one property per field of the model.
   */
  static setFactsAction() {
    const properties = {};
    for (const field of BuilderModel.fields()) {
      const schema = {description: `${field.label}${field.unit ? ` (${field.unit})` : ""}.`};
      if (field.type === "number") {
        Object.assign(schema, {type: field.integer ? "integer" : "number", minimum: 0, maximum: field.max ?? 100000});
      } else if (field.type === "bool") {
        schema.type = "boolean";
      } else if (field.type === "date") {
        Object.assign(schema, {type: "string", format: "date"});
      } else if (field.type === "choice") {
        Object.assign(schema, {type: "string", enum: field.options});
      } else {
        Object.assign(schema, {type: "string", maxLength: 300});
      }
      properties[SiteActions.keyOf(field.path)] = schema;
    }
    return {
      name: "set_facts",
      description: "Call it only with facts the owner has told you, in their numbers: never estimate a measurement. Fill in fields of the draft on this page, keyed by field path, such as {\"entrance_doorWidthCm\": 90, \"entrance_stepFree\": true}. Every value is checked first; nothing changes if one is refused. The owner sees the form change and can edit it. Returns what was set, the completeness and the next questions to answer.",
      effect: "write",
      inputSchema: {type: "object", additionalProperties: false, properties: properties},
      execute: args => App.page.setFacts(Object.fromEntries(Object.entries(args).map(([key, value]) => [SiteActions.pathOf(key), value]))),
    };
  }

  /**
   * Tool argument names use underscores, which every model provider accepts.
   */
  static keyOf(path) {
    return path.replace(/\./g, "_");
  }

  static pathOf(key) {
    return BuilderModel.fields().find(f => SiteActions.keyOf(f.path) === key)?.path || key;
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
