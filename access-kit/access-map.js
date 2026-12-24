// Access Statement kit: access-map.js
//
// Draws a street network for one date as an SVG map: every path coloured for a visitor's
// limits (fine, take care, or not usable), dated works marked, venues and bus stops named,
// and routes drawn on top. Built with createElementNS only, so it works under a strict
// Content-Security-Policy and Trusted Types. The map is a picture of what the page also
// says in words: pair it with the route's text.
import { AccessRoute } from "./access-route.js";

export class AccessMap {
  static NS = "http://www.w3.org/2000/svg";

  static COLORS = {
    fine: "#7b8196",
    care: "#b36b00",
    blocked: "#b3261e",
    route: "#2b3a8f",
    venue: "#14172b",
    stop: "#0f5e5a",
  };

  /**
   * Make an SVG element with attributes.
   */
  static node(tag, attrs = {}, text = "") {
    const element = document.createElementNS(AccessMap.NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      element.setAttribute(key, String(value));
    }
    if (text) {
      element.textContent = text;
    }
    return element;
  }

  /**
   * Render the map into a container, replacing what it held.
   *
   * :param container: The element to fill.
   * :param net: A street network for a date, from AccessRoute.forDate or sanitize.
   * :param options: limits (from AccessRoute.limits) to colour paths for a visitor, or
   *   null for a plain map; routes, a list of {pathIds}, drawn on top; title and summary
   *   for screen readers; idPrefix, for unique ids when a page has several maps.
   * :return: The SVG element.
   */
  static render(container, net, options = {}) {
    const places = new Map(net.places.map(p => [p.id, p]));
    const xs = net.places.map(p => p.x);
    const ys = net.places.map(p => p.y);
    const pad = 110;
    const minX = Math.min(...xs) - pad;
    const minY = Math.min(...ys) - pad;
    const width = Math.max(...xs) - minX + pad;
    const height = Math.max(...ys) - minY + pad;
    const prefix = options.idPrefix || "access-map";
    const svg = AccessMap.node("svg", {
      viewBox: `${minX} ${minY} ${width} ${height}`, role: "img", class: "access-map",
      "aria-labelledby": `${prefix}-title ${prefix}-desc`, preserveAspectRatio: "xMidYMid meet",
    });
    svg.append(
      AccessMap.node("title", {id: `${prefix}-title`}, options.title || `Street map for ${net.dateText}`),
      AccessMap.node("desc", {id: `${prefix}-desc`}, options.summary || "Paths are grey where usable, amber where to take care or usable one way only, red where not usable. The route is drawn in blue."),
      AccessMap.node("rect", {x: minX, y: minY, width: width, height: height, fill: "#f7f8fc", rx: 16}),
    );
    const limits = options.limits || null;
    const onRoute = new Set((options.routes || []).flatMap(r => r.pathIds || []));
    const labelled = new Set();
    for (const path of net.paths) {
      const a = places.get(path.from);
      const b = places.get(path.to);
      if (!a || !b) {
        continue;
      }
      let state = path.closed ? "blocked" : path.works.length ? "care" : "fine";
      if (limits) {
        // Judged both ways: a slope too steep to climb may still be usable going down, so a
        // path usable one way only is one to take care with, not one that cannot be used.
        const ways = [AccessRoute.assess(path, limits, path.to), AccessRoute.assess(path, limits, path.from)];
        const usable = ways.filter(w => !w.blockers.length);
        state = !usable.length ? "blocked" : usable.length < 2 || usable.some(w => w.warnings.length) || path.works.length ? "care" : "fine";
      }
      const line = AccessMap.node("line", {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: AccessMap.COLORS[state], "stroke-width": path.steps ? 5 : 7,
        "stroke-linecap": "round", "stroke-dasharray": state === "blocked" ? "10 8" : path.steps ? "3 6" : "",
      });
      svg.append(line);
      const name = path.name.replace(/ \((lower|upper|east|west)\)$/, "");
      if (!labelled.has(name)) {
        labelled.add(name);
        const label = AccessMap.node("text", {
          x: path.lx ?? (a.x + b.x) / 2, y: path.ly ?? (a.y + b.y) / 2 - 10, "text-anchor": "middle", class: "access-map-street",
          "font-size": 15, fill: "#474b63", stroke: "#f7f8fc", "stroke-width": 4, "paint-order": "stroke",
        }, path.steps ? `${name} (${path.steps} steps)` : name);
        svg.append(label);
      }
      if (path.works.length) {
        svg.append(AccessMap.node("text", {
          x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 22, "text-anchor": "middle", "font-size": 18,
          fill: AccessMap.COLORS.care, stroke: "#f7f8fc", "stroke-width": 4, "paint-order": "stroke",
        }, "⚠ works"));
      }
    }
    for (const id of onRoute) {
      const path = net.paths.find(p => p.id === id);
      const a = path && places.get(path.from);
      const b = path && places.get(path.to);
      if (a && b) {
        svg.append(AccessMap.node("line", {
          x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: AccessMap.COLORS.route, "stroke-width": 12,
          "stroke-linecap": "round", opacity: 0.85,
        }));
      }
    }
    for (const place of net.places) {
      if (place.venue) {
        svg.append(
          AccessMap.node("circle", {cx: place.x, cy: place.y, r: 14, fill: AccessMap.COLORS.venue, stroke: "#fff", "stroke-width": 4}),
          AccessMap.node("text", {
            x: place.lx ?? place.x, y: place.ly ?? place.y - 24, "text-anchor": "middle", "font-size": 19, "font-weight": 700,
            fill: AccessMap.COLORS.venue, stroke: "#f7f8fc", "stroke-width": 5, "paint-order": "stroke",
          }, place.name),
        );
      } else if (place.stop) {
        svg.append(
          AccessMap.node("rect", {x: place.x - 11, y: place.y - 11, width: 22, height: 22, rx: 5, fill: AccessMap.COLORS.stop, stroke: "#fff", "stroke-width": 3}),
          AccessMap.node("text", {x: place.x, y: place.y + 6, "text-anchor": "middle", "font-size": 14, "font-weight": 700, fill: "#fff"}, "B"),
          AccessMap.node("text", {
            x: place.x, y: place.y + 32, "text-anchor": "middle", "font-size": 14, fill: AccessMap.COLORS.stop,
            stroke: "#f7f8fc", "stroke-width": 4, "paint-order": "stroke",
          }, place.name),
        );
      } else {
        svg.append(AccessMap.node("circle", {cx: place.x, cy: place.y, r: 5, fill: "#7b8196"}));
      }
    }
    container.replaceChildren(svg);
    return svg;
  }
}
