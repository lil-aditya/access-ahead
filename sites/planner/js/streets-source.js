// The town's street network service: an agentic website on its own origin that publishes
// its measured streets with the Access Statement kit. The planner works out routes between
// the day's venues from it, on the visitor's device.
import { SITES } from "../config.js";

export class StreetsSource {
  /**
   * The service, with its addresses for this environment.
   *
   * :return: {id, name, network, origin, host, page, networkUrl}.
   */
  static get() {
    const origin = SITES.streets;
    return {
      id: "streets",
      name: "Wrenmouth Streets",
      network: "wrenmouth_streets",
      origin: origin,
      host: new URL(origin).host,
      page: `${origin}/`,
      networkUrl: `${origin}/wrenmouth_streets`,
    };
  }
}
