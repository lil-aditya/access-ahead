// Reads venues' answers as they arrive, straight from their own code.
//
// When the planner asks a venue's network, that network runs in this browser and calls
// the venue's shared get_access_facts read, which runs in a frame on the venue's own
// origin. The runtime executes every action through one registry (engine.actions), and
// its receipts carry the full result and the origin the runtime itself resolved from the
// venue's network URL. This observer wraps that registry's execute() and hands each
// receipt to the page, so the plan is filled with the venue's own facts: no model ever
// retypes a fact, and a model cannot make up an answer from a venue.

export class FactsObserver {
  /**
   * Watch every action the runtime executes.
   *
   * :param engine: The booted runtime engine.
   * :param onReceipt: Called with {origin, network, name, args, status, result} for each
   *   executed action, in order.
   * :return: A function that stops watching.
   */
  static install(engine, onReceipt) {
    const registry = engine.actions;
    const original = registry.execute;
    registry.execute = async function observedExecute(plan, confirm, invocationId) {
      const receipts = await original.call(registry, plan, confirm, invocationId);
      FactsObserver.report(plan, receipts, onReceipt);
      return receipts;
    };
    return () => {
      registry.execute = original;
    };
  }

  /**
   * Hand each receipt to the page, with what was asked.
   *
   * :param plan: The prepared plan, a list of {entry, args}.
   * :param receipts: The receipts, in the same order, or null when declined.
   * :param onReceipt: The page's handler.
   */
  static report(plan, receipts, onReceipt) {
    if (!Array.isArray(receipts)) {
      return;
    }
    receipts.forEach((receipt, i) => {
      const step = plan[i];
      if (!step?.entry) {
        return;
      }
      try {
        onReceipt({
          origin: new URL(step.entry.base).origin,
          network: step.entry.network,
          name: step.entry.name,
          args: step.args,
          status: receipt.status,
          result: receipt.result,
        });
      } catch (error) {
        // A page problem must never change what the runtime returns to the agent.
        console.error("Access Ahead could not read an action receipt", error);
      }
    });
  }
}
