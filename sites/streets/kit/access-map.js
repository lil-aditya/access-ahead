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
  /**
   * The points a path is drawn through: its from place, the bends of its shape, its to place.
   */
  static line(path, a, b) {
    return [[a.x, a.y], ...(path.shape || []), [b.x, b.y]];
  }

  static render(container, net, options = {}) {
    const places = new Map(net.places.map(p => [p.id, p]));
    // Loops, not Math.max(...list): a real town has more points than a call takes arguments.
    const box = {x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity};
    const grow = (x, y) => {
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x);
      box.y1 = Math.max(box.y1, y);
    };
    for (const p of net.places) {
      grow(p.x, p.y);
    }
    for (const path of net.paths) {
      for (const [x, y] of path.shape || []) {
        grow(x, y);
      }
    }
    // Sizes are for a map 700 to 1,100 units across, like Wrenmouth's. An area drawn larger
    // or smaller, such as a town or a few streets imported in metres, scales its labels,
    // lines and markers to match.
    const extent = Math.max(box.x1 - box.x0, box.y1 - box.y0, 1);
    const k = extent < 700 ? extent / 700 : Math.max(1, extent / 1100);
    const size = n => Math.round(n * k * 10) / 10;
    const pad = size(110);
    const minX = box.x0 - pad;
    const minY = box.y0 - pad;
    const width = box.x1 - minX + pad;
    const height = box.y1 - minY + pad;
    const prefix = options.idPrefix || "access-map";
    const svg = AccessMap.node("svg", {
      viewBox: `${minX} ${minY} ${width} ${height}`, role: "img", class: "access-map",
      "aria-labelledby": `${prefix}-title ${prefix}-desc`, preserveAspectRatio: "xMidYMid meet",
    });
    svg.append(
      AccessMap.node("title", {id: `${prefix}-title`}, options.title || `Street map for ${net.dateText}`),
      AccessMap.node("desc", {id: `${prefix}-desc`}, options.summary || "Paths are grey where usable, amber where to take care or usable one way only, red where not usable. The route is drawn in blue."),
      AccessMap.node("rect", {x: minX, y: minY, width: width, height: height, fill: "#f7f8fc", rx: size(16)}),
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
      const stepped = path.steps || path.flight;
      const points = AccessMap.line(path, a, b);
      const shape = points.length === 2
        ? AccessMap.node("line", {x1: a.x, y1: a.y, x2: b.x, y2: b.y})
        : AccessMap.node("polyline", {points: points.map(pt => pt.join(",")).join(" "), fill: "none", "stroke-linejoin": "round"});
      for (const [key, value] of Object.entries({
        stroke: AccessMap.COLORS[state], "stroke-width": size(stepped ? 5 : 7), "stroke-linecap": "round",
        "stroke-dasharray": state === "blocked" ? `${size(10)} ${size(8)}` : stepped ? `${size(3)} ${size(6)}` : "",
      })) {
        shape.setAttribute(key, String(value));
      }
      svg.append(shape);
      // Labels sit at the middle of the path as drawn.
      const mid = points[Math.floor(points.length / 2)];
      const before = points[Math.floor(points.length / 2) - 1] || mid;
      const cx = points.length === 2 ? (a.x + b.x) / 2 : points.length % 2 ? mid[0] : (mid[0] + before[0]) / 2;
      const cy = points.length === 2 ? (a.y + b.y) / 2 : points.length % 2 ? mid[1] : (mid[1] + before[1]) / 2;
      const name = path.name.replace(/ \((lower|upper|east|west)\)$/, "");
      // A street is named once, on a stretch long enough to hold some of its name: a few
      // metres of crossing would only cover its neighbours.
      let drawn = 0;
      for (let i = 1; i < points.length; i++) {
        drawn += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      }
      if (!labelled.has(name) && (path.lx !== null && path.lx !== undefined || drawn >= size(45))) {
        labelled.add(name);
        const label = AccessMap.node("text", {
          x: path.lx ?? cx, y: path.ly ?? cy - size(10), "text-anchor": "middle", class: "access-map-street",
          "font-size": size(15), fill: "#474b63", stroke: "#f7f8fc", "stroke-width": size(4), "paint-order": "stroke",
        }, path.steps ? `${name} (${path.steps} steps)` : path.flight ? `${name} (steps)` : name);
        svg.append(label);
      }
      if (path.works.length) {
        svg.append(AccessMap.node("text", {
          x: cx, y: cy + size(22), "text-anchor": "middle", "font-size": size(18),
          fill: AccessMap.COLORS.care, stroke: "#f7f8fc", "stroke-width": size(4), "paint-order": "stroke",
        }, "⚠ works"));
      }
    }
    const byId = new Map(net.paths.map(p => [p.id, p]));
    for (const id of onRoute) {
      const path = byId.get(id);
      const a = path && places.get(path.from);
      const b = path && places.get(path.to);
      if (a && b) {
        const points = AccessMap.line(path, a, b);
        svg.append(points.length === 2
          ? AccessMap.node("line", {
            x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: AccessMap.COLORS.route, "stroke-width": size(12),
            "stroke-linecap": "round", opacity: 0.85,
          })
          : AccessMap.node("polyline", {
            points: points.map(pt => pt.join(",")).join(" "), fill: "none", stroke: AccessMap.COLORS.route, "stroke-width": size(12),
            "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.85,
          }));
      }
    }
    for (const place of net.places) {
      if (place.venue) {
        svg.append(
          AccessMap.node("circle", {cx: place.x, cy: place.y, r: size(14), fill: AccessMap.COLORS.venue, stroke: "#fff", "stroke-width": size(4)}),
          AccessMap.node("text", {
            x: place.lx ?? place.x, y: place.ly ?? place.y - size(24), "text-anchor": "middle", "font-size": size(19), "font-weight": 700,
            fill: AccessMap.COLORS.venue, stroke: "#f7f8fc", "stroke-width": size(5), "paint-order": "stroke",
          }, place.name),
        );
      } else if (place.stop) {
        svg.append(
          AccessMap.node("rect", {x: place.x - size(11), y: place.y - size(11), width: size(22), height: size(22), rx: size(5), fill: AccessMap.COLORS.stop, stroke: "#fff", "stroke-width": size(3)}),
          AccessMap.node("text", {x: place.x, y: place.y + size(6), "text-anchor": "middle", "font-size": size(14), "font-weight": 700, fill: "#fff"}, "B"),
          AccessMap.node("text", {
            x: place.x, y: place.y + size(32), "text-anchor": "middle", "font-size": size(14), fill: AccessMap.COLORS.stop,
            stroke: "#f7f8fc", "stroke-width": size(4), "paint-order": "stroke",
          }, place.name),
        );
      } else {
        svg.append(AccessMap.node("circle", {cx: place.x, cy: place.y, r: size(5), fill: "#7b8196"}));
      }
    }
    container.replaceChildren(svg);
    return svg;
  }
}
