// Wrenmouth Streets' data: the town centre's measured street network, in the Access
// Statement kit's street-network/1 format. The page, its actions and its bridge all read
// this one module. Fictional town and council, for a demo. Works move with today's date,
// so the demo always has some.
import { AccessFacts } from "../kit/access-facts.js";
import { AccessRoute } from "../kit/access-route.js";

export class StreetsData {
  static AREA = {
    id: "wrenmouth_streets",
    name: "Wrenmouth Streets",
    owner: "Wrenmouth Town Council highways team",
    tagline: "Step-free routes around Wrenmouth town centre, measured and kept up to date",
    phone: "01632 960900",
    fictional: true,
  };

  /**
   * What the service cannot do, so its assistant says so plainly.
   */
  static NOT_OFFERED = "taxi or bus bookings, live bus times, reporting a fault (call the highways team), routes outside the town centre, and parking permits";

  /**
   * The street network, with works dated from today.
   *
   * :param today: Today's ISO date.
   * :return: The network.
   */
  static network(today = AccessFacts.todayIso()) {
    return {
      kit: AccessRoute.KIT,
      area: {name: "Wrenmouth town centre", page: new URL("../", import.meta.url).href, fictional: true},
      verified: {date: "2026-11-25", by: "Surveyed by the council highways team with Wrenmouth Access Group, with a tape measure and a slope meter"},
      places: [
        {id: "cafe", name: "Saltgrass Café", x: 190, y: 360, venue: "saltgrass_cafe"},
        {id: "museum", name: "Sea Museum", x: 790, y: 500, venue: "wrenmouth_sea_museum", lx: 800, ly: 545},
        {id: "theatre", name: "Gull Street Playhouse", x: 560, y: 120, venue: "gull_street_playhouse"},
        {id: "library", name: "Wrenmouth Library", x: 260, y: 230, venue: "wrenmouth_library"},
        {id: "harbour_stop", name: "Harbour Road stop", x: 290, y: 440, stop: true, seats: true},
        {id: "quay_stop", name: "The Quay stop", x: 920, y: 440, stop: true, seats: true},
        {id: "gull_stop", name: "Gull Street stop", x: 700, y: 120, stop: true, seats: true},
        {id: "pier_corner", name: "Pier Lane corner", x: 190, y: 440},
        {id: "square_west", name: "Market Square, west side", x: 390, y: 440},
        {id: "gull_foot", name: "Foot of Gull Street", x: 510, y: 440},
        {id: "quay_corner", name: "Quay corner", x: 700, y: 440},
        {id: "market", name: "Market Square", x: 410, y: 320},
        {id: "church_top", name: "Top of Church Steps", x: 420, y: 190},
        {id: "gull_mid", name: "Gull Street, halfway up", x: 540, y: 290},
        {id: "ropewalk_mid", name: "Ropewalk", x: 700, y: 300},
      ],
      paths: [
        {id: "pier_lane", name: "Pier Lane", lx: 130, ly: 405, from: "cafe", to: "pier_corner", lengthM: 60, gradientPct: 1, widthCm: 140, surface: "smooth", kerbCm: 0, steps: 0},
        {id: "harbour_1", name: "Harbour Road (west)", lx: 340, ly: 428, from: "pier_corner", to: "harbour_stop", lengthM: 80, gradientPct: 1, widthCm: 200, surface: "paved", kerbCm: 0, steps: 0},
        {id: "harbour_2", name: "Harbour Road (west)", from: "harbour_stop", to: "square_west", lengthM: 110, gradientPct: 1, widthCm: 200, surface: "paved", kerbCm: 0, steps: 0},
        {id: "harbour_3", name: "Harbour Road", from: "square_west", to: "gull_foot", lengthM: 120, gradientPct: 1, widthCm: 200, surface: "paved", kerbCm: 0, steps: 0, seats: true,
          note: "Benches facing the harbour"},
        {id: "harbour_4", name: "Harbour Road (east)", from: "gull_foot", to: "quay_corner", lengthM: 180, gradientPct: 1, widthCm: 180, surface: "paved", kerbCm: 0, steps: 0},
        {id: "harbour_5", name: "Harbour Road (east)", from: "quay_corner", to: "quay_stop", lengthM: 200, gradientPct: 1, widthCm: 180, surface: "paved", kerbCm: 0, steps: 0},
        {id: "quay", name: "The Quay", lx: 690, ly: 500, from: "quay_corner", to: "museum", lengthM: 110, gradientPct: 0, widthCm: 400, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
        {id: "quay_2", name: "The Quay", from: "museum", to: "quay_stop", lengthM: 140, gradientPct: 0, widthCm: 400, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
        {id: "square", name: "Market Square", lx: 330, ly: 385, from: "square_west", to: "market", uphillTo: "market", lengthM: 120, gradientPct: 2, widthCm: 600, surface: "cobbles", kerbCm: 0, steps: 0, seats: true},
        {id: "market_street", name: "Market Street", lx: 450, ly: 410, from: "market", to: "gull_foot", uphillTo: "market", lengthM: 140, gradientPct: 3, widthCm: 150, surface: "paved", kerbCm: 8, steps: 0,
          note: "No dropped kerb where it meets Harbour Road"},
        {id: "church_steps", name: "Church Steps", from: "market", to: "church_top", lengthM: 130, gradientPct: 0, widthCm: 160, surface: "paved", kerbCm: 0, steps: 24,
          note: "Stone steps, handrail on one side"},
        {id: "chapel_row", name: "Chapel Row", from: "church_top", to: "theatre", uphillTo: "theatre", lengthM: 150, gradientPct: 1, widthCm: 110, surface: "cobbles", kerbCm: 0, steps: 0},
        {id: "library_walk", name: "Library Walk", lx: 300, ly: 300, from: "market", to: "library", uphillTo: "library", lengthM: 170, gradientPct: 2, widthCm: 180, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
        {id: "gull_lower", name: "Gull Street (lower)", lx: 485, ly: 315, from: "gull_foot", to: "gull_mid", uphillTo: "gull_mid", lengthM: 160, gradientPct: 9, widthCm: 160, surface: "paved", kerbCm: 0, steps: 0},
        {id: "gull_upper", name: "Gull Street (upper)", from: "gull_mid", to: "theatre", uphillTo: "theatre", lengthM: 180, gradientPct: 4, widthCm: 150, surface: "paved", kerbCm: 0, steps: 0},
        {id: "gull_stop_path", name: "Gull Street", from: "theatre", to: "gull_stop", lengthM: 140, gradientPct: 1, widthCm: 150, surface: "paved", kerbCm: 0, steps: 0},
        {id: "tannery_lane", name: "Tannery Lane", lx: 640, ly: 405, from: "gull_foot", to: "ropewalk_mid", uphillTo: "ropewalk_mid", lengthM: 240, gradientPct: 2, widthCm: 160, surface: "smooth", kerbCm: 0, steps: 0},
        {id: "ropewalk_lower", name: "Ropewalk (lower)", lx: 748, ly: 365, from: "quay_corner", to: "ropewalk_mid", uphillTo: "ropewalk_mid", lengthM: 150, gradientPct: 3, widthCm: 220, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
        {id: "ropewalk_upper", name: "Ropewalk (upper)", from: "ropewalk_mid", to: "gull_mid", uphillTo: "gull_mid", lengthM: 170, gradientPct: 3, widthCm: 220, surface: "smooth", kerbCm: 0, steps: 0, seats: true},
      ],
      works: [
        {id: "cable_work", path: "harbour_4", from: AccessFacts.addDays(today, 1), to: AccessFacts.addDays(today, 11),
          change: {widthCm: 70}, text: "Cable work narrows the pavement to 70 cm"},
        {id: "resurfacing", path: "gull_upper", from: AccessFacts.addDays(today, 14), to: AccessFacts.addDays(today, 20),
          change: {closed: true}, text: "Closed to pedestrians for resurfacing"},
      ],
    };
  }

  /**
   * The public facts other sites and the service's own assistant read.
   *
   * :return: Plain JSON data.
   */
  static publicState() {
    const today = AccessFacts.todayIso();
    const net = StreetsData.network(today);
    return {
      today: today,
      todayText: AccessFacts.dateText(today),
      service: {...StreetsData.AREA, page: new URL("../", import.meta.url).href},
      places: net.places.map(p => ({id: p.id, name: p.name, venue: p.venue || null, busStop: p.stop === true})),
      works: net.works.map(w => ({path: net.paths.find(p => p.id === w.path).name, text: w.text, from: w.from, to: w.to})),
      notOffered: StreetsData.NOT_OFFERED,
    };
  }
}
