// A scripted, OpenAI-compatible model router for the agent check. It makes no model call.
// It answers as the planner's two agents (the front agent and its internal scout) and as
// each venue's model (venue networks run in the planner's page, on the visitor's router),
// following a fixed script, and records every
// request with its role, its last user message and whether it held watched texts, so the
// check can prove what each model saw. The key itself is never stored.
import http from "node:http";

export class MockRouter {
  static MODEL = "mock-planner-1";

  /**
   * The companion the scripted visitor brings, named so it can be watched for.
   */
  static COMPANION = "Auntie Morwenna";

  /**
   * :param key: The fake key the planner page should send.
   * :param date: The plan's ISO date the script uses.
   */
  constructor(key, date) {
    this.key = key;
    this.date = date;
    this.records = [];
    this.watched = [];
    this.calls = 0;
  }

  watch(texts) {
    this.watched = texts;
  }

  /**
   * Start listening.
   *
   * :param port: The port on 127.0.0.1.
   */
  async listen(port) {
    this.server = http.createServer((req, res) => {
      let body = "";
      req.on("data", chunk => {
        body += chunk;
      });
      req.on("end", () => {
        const answer = this.respond(req.method, new URL(req.url, "http://x").pathname, req.headers, body);
        res.writeHead(answer.status, {
          "Content-Type": answer.type,
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, content-type, anthropic-dangerous-direct-browser-access, x-title, http-referer",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        });
        res.end(answer.body);
      });
    });
    await new Promise(resolve => this.server.listen(port, "127.0.0.1", resolve));
    this.origin = `http://127.0.0.1:${port}`;
  }

  close() {
    this.server?.close();
  }

  respond(method, path, headers, body) {
    const record = {method: method, path: path, origin: headers.origin || null, keyOk: headers.authorization === `Bearer ${this.key}`, authorization: "authorization" in headers};
    this.records.push(record);
    if (method === "OPTIONS") {
      return {status: 204, type: "text/plain", body: ""};
    }
    if (method === "GET" && path === "/v1/models") {
      return {status: 200, type: "application/json", body: JSON.stringify({object: "list", data: [{id: MockRouter.MODEL, object: "model"}]})};
    }
    if (method !== "POST" || path !== "/v1/chat/completions") {
      return {status: 404, type: "text/plain", body: "Not found"};
    }
    const parsed = JSON.parse(body);
    const messages = parsed.messages || [];
    const system = typeof messages[0]?.content === "string" ? messages[0].content : "";
    const lastUserIndex = messages.map(m => m.role).lastIndexOf("user");
    const lastUser = String(messages[lastUserIndex]?.content || "");
    const results = messages.slice(lastUserIndex + 1).filter(m => m.role === "tool").map(m => String(m.content));
    record.role = /assistant on the Access Ahead website/.test(system) ? "planner"
      : /venue scout of the Access Ahead planner/.test(system) ? "scout"
      : /Saltgrass Café website/.test(system) ? "cafe"
      : /Wrenmouth Sea Museum website/.test(system) ? "museum"
      : /Gull Street Playhouse website/.test(system) ? "theatre"
      : /Wrenmouth Streets website/.test(system) ? "streets" : "unknown";
    record.lastUser = lastUser.slice(0, 300);
    record.tools = (parsed.tools || []).map(t => t.function?.name);
    record.watchedSeen = this.watched.filter(text => body.includes(text));
    record.toolResults = results.map(r => r.slice(0, 300));
    const reply = record.role === "planner" ? this.planner(lastUser, results)
      : record.role === "scout" ? this.scout(lastUser, results)
      : this.venue(record.role, lastUser, results);
    record.reply = reply;
    return {status: 200, type: "text/event-stream", body: this.stream(reply)};
  }

  /**
   * The front agent's script: turn 1 notes the needs and the day, asks the scout for the
   * date, reads the plan and answers; turn 2 asks the scout to request seats.
   */
  planner(lastUser, results) {
    if (/wheelchair space/i.test(lastUser) && /book|request/i.test(lastUser)) {
      if (!results.length) {
        return {calls: [["access_ahead_scout", {request: `Request 1 wheelchair space and 1 companion seat at the 19:30 Gull Street Playhouse performance on ${this.date}.`}]]};
      }
      return {text: `PLANNER_FINAL: ${results[results.length - 1].slice(0, 1200)}`};
    }
    if (results.length === 0) {
      return {calls: [
        // A companion first, under the name the visitor used, then the visitor's own needs.
        ["website_update_needs", {person: MockRouter.COMPANION, quiet: true, captions: true}],
        ["website_update_needs", {mobility: "powered_wheelchair", chairWidthCm: 68, changingPlaces: true, accessibleToilet: true}],
        ["website_set_day", {date: this.date, stops: [{venue: "cafe", time: "12:30"}, {venue: "museum", time: "14:00"}, {venue: "theatre", time: "19:30"}]}],
      ]};
    }
    if (results.length === 3) {
      return {calls: [["access_ahead_scout", {request: `Facts for ${this.date}.`}]]};
    }
    if (results.length === 4) {
      return {calls: [["website_get_plan_state", {}]]};
    }
    if (results.length === 5) {
      return {calls: [["website_plan_times", {restMinutes: 15}]]};
    }
    let summary = "no plan state";
    try {
      const state = JSON.parse(results[4]).result;
      summary = state.venues.map(v => `${v.name}=${v.overall || v.facts}`).join("; ");
      const legs = Array.isArray(state.route?.legs) ? state.route.legs.map(l => `${l.from}->${l.to}=${l.verdict}`).join("; ") : String(state.route?.legs);
      summary += ` | routes: ${legs}`;
      summary += ` | group: ${(state.group?.people || []).map(p => p.who).join(", ")}`;
      const times = JSON.parse(results[5]).result;
      summary += ` | times: ${times.ok ? times.stops.map(x => `${x.venue}@${x.start}`).join(", ") : times.reason}`;
    } catch {
      // Keep the default.
    }
    return {text: `PLANNER_FINAL: ${summary}`};
  }

  /**
   * The scout's script: it sees only the front agent's request. For a date it asks all
   * four sites at once; for seats it asks the theatre. Then it reports what came back.
   */
  scout(lastUser, results) {
    const date = (lastUser.match(/\d{4}-\d{2}-\d{2}/) || [this.date])[0];
    if (/^Request/.test(lastUser)) {
      if (!results.length) {
        return {calls: [["gull_street_playhouse", {request: `Request 1 wheelchair space and 1 companion seat at the 19:30 performance on ${date}.`}]]};
      }
      return {text: `SCOUT: gull_street_playhouse said ${results[results.length - 1].slice(0, 800)}`};
    }
    if (!results.length) {
      const ask = `Access facts for ${date}, please.`;
      return {calls: [
        ["saltgrass_cafe", {request: ask}],
        ["wrenmouth_sea_museum", {request: ask}],
        ["gull_street_playhouse", {request: ask}],
        ["wrenmouth_streets", {request: `Street network for ${date}, please.`}],
      ]};
    }
    return {text: `SCOUT: ${results.length} sites answered for ${date}.`};
  }

  /**
   * A venue's script: read the facts (or find the performance and request seats), then answer.
   */
  venue(role, lastUser, results) {
    const date = (lastUser.match(/\d{4}-\d{2}-\d{2}/) || [this.date])[0];
    if (role === "theatre" && /^Request/.test(lastUser)) {
      if (results.length === 0) {
        return {calls: [["website_find_performances", {from: date, days: 1}]]};
      }
      if (results.length === 1) {
        return {calls: [["website_request_access_seats", {performanceId: `evening@${date}`, wheelchairSpaces: 1, companionSeats: 1}]]};
      }
      return {text: `VENUE_ANSWER: ${results[results.length - 1].slice(0, 300)}`};
    }
    if (results.length === 0) {
      return {calls: [[role === "streets" ? "website_get_street_network" : "website_get_access_facts", {date: date}]]};
    }
    return {text: `VENUE_ANSWER: ${role} sent its facts for ${date}.`};
  }

  /**
   * Stream one reply in OpenAI's chunk format.
   */
  stream(reply) {
    const delta = reply.calls
      ? {role: "assistant", tool_calls: reply.calls.map(([name, args], index) => ({
        index: index, id: `call_${++this.calls}`, type: "function", function: {name: name, arguments: JSON.stringify(args)},
      }))}
      : {role: "assistant", content: reply.text};
    const chunk = {id: "mock", object: "chat.completion.chunk", model: MockRouter.MODEL,
      choices: [{index: 0, delta: delta, finish_reason: reply.calls ? "tool_calls" : "stop"}]};
    return `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`;
  }
}
