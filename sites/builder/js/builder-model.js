// The Access Statement Builder's model: every field of an access statement with its label,
// unit and a measuring tip, and the repeatable parts (opening hours, floors, quiet times,
// sessions, notices). The form, the assistant's actions and the export are all built from
// this one description, so they never disagree.
import { AccessFacts } from "../kit/access-facts.js";

export class BuilderModel {
  static DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  /**
   * The form's sections. A field's type is text, number (with a unit), bool (yes, no or
   * not measured yet), date or choice. A section with rows holds a repeatable part.
   */
  static SECTIONS = [
    {id: "venue", title: "Your venue", fields: [
      {path: "venue.name", label: "Venue name", type: "text"},
      {path: "venue.kind", label: "Kind of venue", type: "choice", options: ["cafe", "restaurant", "pub", "shop", "museum", "gallery", "theatre", "cinema", "library", "hotel", "park", "other"]},
      {path: "venue.address", label: "Address", type: "text"},
      {path: "venue.page", label: "Your website", type: "text"},
      {path: "venue.phone", label: "Phone", type: "text"},
    ]},
    {id: "verified", title: "Who measured, and when", fields: [
      {path: "verified.date", label: "Date you measured", type: "date", tip: "Visitors trust a date. Measure again at least once a year, and after any building work."},
      {path: "verified.by", label: "Measured by", type: "text", tip: "Such as \"Our staff, with a tape measure\" or \"Checked by our local access group\"."},
    ]},
    {id: "opening", title: "Opening hours", rows: "opening"},
    {id: "entrance", title: "Getting in", fields: [
      {path: "entrance.stepFree", label: "Is there a way in with no steps at all?", type: "bool", tip: "A threshold or lip counts as a step. A ramp counts as step-free."},
      {path: "entrance.route", label: "Where is the step-free way in?", type: "text", tip: "Such as \"Side door on Pier Lane, ring the bell\"."},
      {path: "entrance.maxStepCm", label: "Highest step or threshold on that way in", type: "number", unit: "cm", max: 100, tip: "Measure from the ground to the top of the step. Enter 0 when there is none."},
      {path: "entrance.doorWidthCm", label: "Narrowest door on that way in", type: "number", unit: "cm", max: 400, tip: "The clear width: open the door fully and measure from the door stop to the face of the open door, not the frame."},
      {path: "entrance.automaticDoor", label: "Is that door automatic?", type: "bool"},
      {path: "entrance.main", label: "The main entrance, if it is different", type: "text", tip: "Such as \"One 6 cm step at the front door\"."},
    ]},
    {id: "floors", title: "Floors", rows: "floors", tip: "List every public floor or area, and how people reach it from the step-free way in."},
    {id: "lift", title: "Lift", fields: [
      {path: "lift.doorWidthCm", label: "Lift door width", type: "number", unit: "cm", max: 400, tip: "Clear width with the doors open. Only needed when a floor is reached by lift."},
    ]},
    {id: "toilets", title: "Toilets", fields: [
      {path: "toilets.accessible", label: "Is there an accessible toilet?", type: "bool"},
      {path: "toilets.doorWidthCm", label: "Its door width", type: "number", unit: "cm", max: 400, tip: "Clear width with the door fully open."},
      {path: "toilets.transfer", label: "Transfer space and rails", type: "text", tip: "Such as \"Grab rails both sides, emergency cord\"."},
      {path: "toilets.transferSide", label: "Which side of the toilet has room for a wheelchair, as you face it?", type: "choice", options: ["left", "right", "both"], tip: "Stand facing the toilet. A wheelchair user needs clear floor beside it to move across: say which side has it. \"Left-hand transfer\" is read both ways, so this is clearer."},
      {path: "toilets.changingPlaces", label: "Is there a Changing Places toilet?", type: "bool", tip: "A Changing Places toilet has a hoist and an adult-sized changing bench."},
      {path: "toilets.nearestChangingPlaces", label: "If not, where is the nearest one?", type: "text", tip: "Give its opening hours too: one that closes at 5 pm is no use after an evening show."},
    ]},
    {id: "hearing", title: "Hearing", fields: [
      {path: "hearing.hearingLoop", label: "Is there a hearing loop?", type: "bool", tip: "Test it: a loop that is switched off or broken is worse than none."},
      {path: "hearing.loopWhere", label: "Where does it work?", type: "text"},
      {path: "hearing.captionedMedia", label: "Are your videos and screens captioned?", type: "bool"},
    ]},
    {id: "sensory", title: "Noise and quiet", fields: [
      {path: "sensory.quietSpace", label: "Is there a quiet space?", type: "bool"},
      {path: "sensory.quietWhere", label: "Where is it?", type: "text"},
      {path: "sensory.noise", label: "When and where is it busy or loud?", type: "text", tip: "Such as \"Busy and loud from 12:00 to 14:00\" or \"Thunder and flashing light in act two\"."},
    ], rows: "quietTimes"},
    {id: "visual", title: "Seeing", fields: [
      {path: "visual.largePrint", label: "Large-print menus or guides?", type: "bool"},
      {path: "visual.audioGuide", label: "An audio guide?", type: "bool"},
      {path: "visual.braille", label: "Braille?", type: "bool"},
    ]},
    {id: "assistance", title: "Help", fields: [
      {path: "assistance.assistanceDogs", label: "Are assistance dogs welcome?", type: "bool"},
      {path: "assistance.wheelchairLoan", label: "A wheelchair to borrow?", type: "bool"},
      {path: "assistance.staff", label: "What help do staff give?", type: "text", tip: "Such as \"We bring orders to your table and read the menu aloud\"."},
    ]},
    {id: "seating", title: "Seating", fields: [
      {path: "seating.restSeating", label: "Where can people sit and rest?", type: "text"},
      {path: "seating.companionFree", label: "Does a companion or carer go free?", type: "bool"},
    ]},
    {id: "travel", title: "Getting here", fields: [
      {path: "travel.blueBadgeBays", label: "Blue Badge parking bays", type: "number", unit: "bays", max: 500, integer: true},
      {path: "travel.bayDistanceM", label: "Distance from the bays to the step-free way in", type: "number", unit: "m", max: 5000},
      {path: "travel.stop.name", label: "Nearest bus or tram stop", type: "text"},
      {path: "travel.stop.distanceM", label: "Its distance", type: "number", unit: "m", max: 5000},
      {path: "travel.stop.stepFree", label: "Is the route from it step-free?", type: "bool"},
    ]},
    {id: "sessions", title: "Sessions", rows: "sessions", tip: "Performances, tours or quiet mornings that repeat each week, with their access features."},
    {id: "notices", title: "Temporary notices", rows: "notices", tip: "Anything out of service for a while, such as a lift repair. On its dates it counts as not available."},
  ];

  /**
   * The repeatable parts, with how many rows each may have.
   */
  static ROWS = {
    opening: {max: 3, label: "Add opening hours"},
    floors: {max: 8, label: "Add a floor or area"},
    quietTimes: {max: 4, label: "Add a quiet time"},
    sessions: {max: 8, label: "Add a session"},
    notices: {max: 4, label: "Add a notice"},
  };

  /**
   * Every scalar field, by path.
   */
  static fields() {
    return BuilderModel.SECTIONS.flatMap(s => s.fields || []);
  }

  static field(path) {
    return BuilderModel.fields().find(f => f.path === path) || null;
  }

  /**
   * A new, empty draft.
   */
  static empty() {
    return {
      kit: AccessFacts.KIT,
      venue: {}, verified: {}, entrance: {}, lift: {}, toilets: {}, hearing: {}, sensory: {}, visual: {},
      assistance: {}, seating: {}, travel: {stop: {}},
      opening: [], floors: [], sessions: [], notices: [], closedDates: [], quietTimes: [],
    };
  }

  /**
   * Read a value by its dotted path.
   */
  static get(draft, path) {
    return path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), draft);
  }

  /**
   * Set a value by its dotted path, checking it against the field. null clears it.
   *
   * :return: "" when set, or the reason it was refused.
   */
  static set(draft, path, value) {
    const field = BuilderModel.field(path);
    if (!field) {
      return `There is no field "${path}".`;
    }
    let v = value;
    if (v !== null && v !== undefined && v !== "") {
      if (field.type === "number") {
        v = typeof v === "string" ? Number(v) : v;
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > (field.max ?? 100000)) {
          return `${field.label} must be a number from 0 to ${field.max ?? 100000}${field.unit ? ` ${field.unit}` : ""}.`;
        }
        if (field.integer) {
          v = Math.round(v);
        }
      } else if (field.type === "bool") {
        v = v === true || v === "yes" ? true : v === false || v === "no" ? false : null;
        if (v === null) {
          return `${field.label} must be yes or no.`;
        }
      } else if (field.type === "date") {
        if (!AccessFacts.parseDate(String(v))) {
          return `${field.label} must be a date like 2026-12-01.`;
        }
      } else if (field.type === "choice") {
        if (!field.options.includes(v)) {
          return `${field.label} must be one of: ${field.options.join(", ")}.`;
        }
      } else {
        v = String(v).trim().slice(0, 300);
      }
    } else {
      v = null;
    }
    const keys = path.split(".");
    let target = draft;
    for (const key of keys.slice(0, -1)) {
      if (!target[key] || typeof target[key] !== "object") {
        target[key] = {};
      }
      target = target[key];
    }
    if (v === null) {
      delete target[keys[keys.length - 1]];
    } else {
      target[keys[keys.length - 1]] = v;
    }
    return "";
  }

  /**
   * Turn a draft into a publishable statement: empty parts are left out, the quiet times
   * move into sensory, and floors and sessions take the statement's shapes.
   *
   * :param draft: The draft.
   * :return: The statement.
   */
  static toStatement(draft) {
    const clean = obj => {
      const out = {};
      for (const [k, v] of Object.entries(obj || {})) {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          const inner = clean(v);
          if (Object.keys(inner).length) {
            out[k] = inner;
          }
        } else if (v !== null && v !== undefined && v !== "") {
          out[k] = v;
        }
      }
      return out;
    };
    const st = {kit: AccessFacts.KIT};
    for (const part of ["venue", "verified", "entrance", "toilets", "hearing", "sensory", "visual", "assistance", "seating", "travel"]) {
      const cleaned = clean(draft[part]);
      if (Object.keys(cleaned).length) {
        st[part] = cleaned;
      }
    }
    const opening = (draft.opening || []).filter(r => r.days?.length && r.from && r.to).map(r => ({days: [...r.days], from: r.from, to: r.to}));
    if (opening.length) {
      st.opening = opening;
    }
    const closed = (draft.closedDates || []).filter(d => AccessFacts.parseDate(d));
    if (closed.length) {
      st.closedDates = closed;
    }
    const floors = (draft.floors || []).filter(f => f.name).map(f => {
      const floor = {name: f.name};
      if (f.access === "stepFree") {
        floor.stepFree = true;
      } else if (f.access === "viaLift") {
        floor.viaLift = true;
      } else if (f.access === "steps") {
        floor.stepFree = false;
        if (Number.isFinite(Number(f.steps)) && f.steps !== "" && f.steps !== null) {
          floor.steps = Math.round(Number(f.steps));
        }
      }
      if (f.what) {
        floor.what = f.what;
      }
      return floor;
    });
    if (floors.length) {
      st.floors = floors;
    }
    const lift = clean(draft.lift);
    if (floors.some(f => f.viaLift) || Object.keys(lift).length) {
      st.lift = lift;
    }
    const quiet = (draft.quietTimes || []).filter(q => q.days?.length && q.from && q.to).map(q => ({on: {days: [...q.days]}, from: q.from, to: q.to, what: q.what || "Quiet time"}));
    if (quiet.length) {
      st.sensory = {...(st.sensory || {}), quietTimes: quiet};
    }
    const sessions = (draft.sessions || []).filter(x => x.title && x.days?.length && x.time).map((x, i) => {
      const session = {
        id: `${x.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "session"}_${i + 1}`,
        title: x.title, time: x.time, on: {days: [...x.days]}, features: [...(x.features || [])],
      };
      if (x.end) {
        session.end = x.end;
      }
      return session;
    });
    if (sessions.length) {
      st.sessions = sessions;
    }
    const notices = (draft.notices || []).filter(n => n.text && AccessFacts.parseDate(n.from) && AccessFacts.parseDate(n.to))
      .map(n => ({from: n.from, to: n.to, affects: n.affects || "other", text: n.text}));
    if (notices.length) {
      st.notices = notices;
    }
    return st;
  }

  /**
   * Turn a statement, such as an imported file, back into a draft. Unknown parts are
   * dropped, and every scalar is checked against its field.
   *
   * :param statement: The statement.
   * :return: The draft.
   */
  static fromStatement(statement) {
    const draft = BuilderModel.empty();
    const s = statement && typeof statement === "object" ? statement : {};
    for (const field of BuilderModel.fields()) {
      const value = BuilderModel.get(s, field.path);
      if (value !== undefined && value !== null) {
        BuilderModel.set(draft, field.path, value);
      }
    }
    const days = list => (Array.isArray(list) ? list.filter(d => BuilderModel.DAYS.includes(d)) : []);
    const time = t => (typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : "");
    draft.opening = (Array.isArray(s.opening) ? s.opening : []).slice(0, 3).map(r => ({days: days(r?.days), from: time(r?.from), to: time(r?.to)}));
    draft.closedDates = (Array.isArray(s.closedDates) ? s.closedDates : []).filter(d => AccessFacts.parseDate(d));
    draft.floors = (Array.isArray(s.floors) ? s.floors : []).slice(0, 8).map(f => ({
      name: String(f?.name || "").slice(0, 80),
      access: f?.stepFree === true ? "stepFree" : f?.viaLift === true ? "viaLift" : f?.stepFree === false ? "steps" : "",
      steps: Number.isFinite(f?.steps) ? f.steps : "",
      what: String(f?.what || "").slice(0, 300),
    }));
    draft.quietTimes = (Array.isArray(s.sensory?.quietTimes) ? s.sensory.quietTimes : []).slice(0, 4).map(q => ({
      days: days(q?.on?.days), from: time(q?.from), to: time(q?.to), what: String(q?.what || "").slice(0, 200),
    }));
    delete draft.sensory.quietTimes;
    draft.sessions = (Array.isArray(s.sessions) ? s.sessions : []).slice(0, 8).map(x => ({
      title: String(x?.title || "").slice(0, 120), days: days(x?.on?.days), time: time(x?.time), end: time(x?.end),
      features: (Array.isArray(x?.features) ? x.features : []).filter(f => typeof f === "string" && Object.hasOwn(AccessFacts.FEATURES, f)),
    }));
    draft.notices = (Array.isArray(s.notices) ? s.notices : []).slice(0, 4).map(n => ({
      from: AccessFacts.parseDate(n?.from) ? n.from : "", to: AccessFacts.parseDate(n?.to) ? n.to : "",
      affects: AccessFacts.AFFECTS.includes(n?.affects) ? n.affects : "other", text: String(n?.text || "").slice(0, 300),
    }));
    return draft;
  }

  /**
   * The code a venue adds to its agentic website to publish the statement.
   *
   * :return: {bridge, page} code snippets.
   */
  static snippets() {
    return {
      bridge: `// bridge/bridge-actions.js: share your facts with every agentic website
import { AccessActions } from "../kit/access-actions.js";
import statement from "../access-statement.json" with { type: "json" };

export function registerActions(actions) {
  actions.register(AccessActions.factsAction({ loadStatement: async () => statement, shared: true }));
  actions.register(AccessActions.statementAction({ loadStatement: async () => statement, shared: true }));
}`,
      page: `// site-actions.js: let your own assistant read your facts
import { AccessActions } from "./kit/access-actions.js";
import statement from "./access-statement.json" with { type: "json" };

// inside registerActions(actions):
actions.register(AccessActions.factsAction({ loadStatement: async () => statement }));

// and on your page, a readable access guide with a date picker:
import { AccessPage } from "./kit/access-page.js";
AccessPage.mount(document.querySelector("#access-guide"), { loadStatement: async () => statement });`,
    };
  }
}
