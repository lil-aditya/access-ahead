// Asks another agentic website for public data without an AI: the visitor presses "Ask",
// and this page loads that site's own action bridge in a hidden frame on its origin and
// calls one of its shared reads, such as a venue's get_access_facts or the town's
// get_street_network, with only the date. It uses the same bridge client the agent runtime
// uses for partner sites (runtime/action-transport.js).
import { ActionBridgeClient, sameOriginAsset } from "../runtime/action-transport.js";
import { Outbox } from "./outbox.js";

export class BridgeCheck {
  /**
   * Call one shared read on another site's action bridge.
   *
   * :param site: The site, with origin and host.
   * :param action: The shared read's name.
   * :param args: Its arguments: all that is sent.
   * :param why: Why it is sent, in words, for the page's record of what left the device.
   * :return: The raw value the site's code returned. Sanitize before use.
   * :raises Error: When the site's files or bridge cannot be reached, or it does not share the read.
   */
  static async call(site, action, args, why = "Asked by this page") {
    const base = `${site.origin}/`;
    // A public file: no cookies or credentials go with it.
    const response = await fetch(new URL("agent-manifest.json", base), {credentials: "omit"});
    if (!response.ok) {
      throw new Error(`${site.host} answered ${response.status} for its agent manifest.`);
    }
    const manifest = await response.json();
    if (!manifest.actions?.bridge) {
      throw new Error(`${site.host} publishes no action bridge.`);
    }
    const client = new ActionBridgeClient(sameOriginAsset(site.origin, manifest.actions.bridge), manifest.brand);
    try {
      await client.connect(false);
      const catalog = await client.request("catalog");
      if (!Array.isArray(catalog) || !catalog.some(a => a.name === action && a.effect === "read")) {
        throw new Error(`${site.host} does not share ${action} with this site.`);
      }
      Outbox.record({to: site.host, site: site.name || manifest.brand || site.host, action: action, sent: args, why: why});
      return await client.request("execute", {name: action, args: args, requestId: crypto.randomUUID()});
    } finally {
      client.dispose();
    }
  }

  /**
   * Say in plain words why a site could not be asked, for the visitor.
   *
   * :param error: What the call threw.
   * :param host: The site's host, such as "localhost:8091".
   * :return: The sentence.
   */
  static reason(error, host) {
    const text = String(error?.message || error || "");
    if (error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(text)) {
      return `${host} could not be reached. Check the address and your connection, then try again.`;
    }
    if (/bridge unavailable/i.test(text)) {
      return `${host} did not open its action bridge for this site. It may be down, or not share its facts with other sites.`;
    }
    if (/timed out/i.test(text)) {
      return `${host} did not answer in time. Try again in a moment.`;
    }
    return text;
  }

  /**
   * Fetch a venue's access facts for a date.
   */
  static fetchFacts(venue, date, why) {
    return BridgeCheck.call(venue, "get_access_facts", {date: date}, why);
  }

  /**
   * Fetch the town's street network for a date.
   */
  static fetchStreets(streets, date, why) {
    return BridgeCheck.call(streets, "get_street_network", {date: date}, why);
  }
}
