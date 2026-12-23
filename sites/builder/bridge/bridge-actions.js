// What the Access Statement Builder shares with other agentic websites: measuring tips and
// a statement check. Both are pure functions of their input, so every site may call them.
// The owner's draft never leaves the Builder's own page.
import { SharedActions } from "../js/shared-actions.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register(SharedActions.tipsAction(true));
    actions.register(SharedActions.checkAction(true));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
