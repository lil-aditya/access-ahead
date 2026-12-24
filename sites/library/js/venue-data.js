// Wrenmouth Library's data: what the page shows, what its assistant reads, and its access
// statement. The page, its actions and its bridge all read this one module, so people and
// agents always get the same facts. Fictional venue for a demo.
//
// The library is not in Access Ahead's list of venues. It joins the open agentic web the
// way any venue can: it publishes its statement with the Access Statement kit and shares
// get_access_facts in its action bridge, so a visitor can add it to Access Ahead by its
// address.
import { AccessFacts } from "../kit/access-facts.js";

export class VenueData {
  static VENUE = {
    id: "wrenmouth_library",
    name: "Wrenmouth Library",
    tagline: "Books, computers, warm seats and a Changing Places toilet, up the hill from the market",
    address: "2 Library Walk, Wrenmouth",
    phone: "01632 960655",
    email: "library@wrenmouth.example",
    hours: "Monday to Saturday, 09:30–17:00, and Thursday until 19:00. Closed on Sundays.",
    fictional: true,
  };

  /**
   * What the library offers, by floor.
   */
  static SERVICES = [
    {id: "lending", floor: "Ground floor", name: "Lending library",
      about: "Books, large print and audiobooks, and e-readers to borrow. Braille books on request."},
    {id: "computers", floor: "Ground floor", name: "Computers and printing",
      about: "Eight computers with a screen reader and screen magnifier, two big-key keyboards and a height-adjustable desk. Free for an hour a day."},
    {id: "children", floor: "Ground floor", name: "Children's corner",
      about: "Picture books, sensory toys and a relaxed storytime every Saturday at 10:30."},
    {id: "changing_places", floor: "Ground floor", name: "Changing Places toilet",
      about: "With a ceiling hoist and an adult changing bench. Open to anyone during opening hours: you do not need to use the library."},
    {id: "study", floor: "First floor, by the lift", name: "Study room",
      about: "A quiet room with a hearing loop, desks and armchairs. Silence is kept all day."},
    {id: "history", floor: "First floor, by the lift", name: "Local history room",
      about: "Wrenmouth's maps, photographs and newspapers. A local history talk with live captions every Thursday at 18:00."},
  ];

  /**
   * What the library cannot do, so its assistant says so plainly.
   */
  static NOT_OFFERED = "reserving or renewing books (do that at the front desk or by phone), booking computers, room hire, and printing for other people";

  /**
   * The library's access statement, in the Access Statement kit's format.
   *
   * :return: The statement.
   */
  static statement() {
    return {
      kit: AccessFacts.KIT,
      venue: {
        id: VenueData.VENUE.id,
        name: VenueData.VENUE.name,
        kind: "library",
        address: VenueData.VENUE.address,
        page: new URL("../", import.meta.url).href,
        phone: VenueData.VENUE.phone,
        visitMinutes: 45,
        fictional: true,
      },
      verified: {date: "2026-12-02", by: "Measured by the library team with Wrenmouth Access Group, with a tape measure"},
      opening: [
        {days: ["Mon", "Tue", "Wed", "Fri", "Sat"], from: "09:30", to: "17:00"},
        {days: ["Thu"], from: "09:30", to: "19:00"},
      ],
      closedDates: ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01", "2027-12-24", "2027-12-25"],
      entrance: {
        stepFree: true,
        route: "Main doors on Library Walk, level with the pavement",
        maxStepCm: 0,
        doorWidthCm: 120,
        automaticDoor: true,
        main: "The main doors are the step-free way in.",
      },
      lift: {doorWidthCm: 90, note: "Inside the main doors, on the left"},
      floors: [
        {name: "Ground floor", stepFree: true, what: "Lending library, computers, children's corner and the Changing Places toilet"},
        {name: "First floor", viaLift: true, what: "Study room and local history room"},
      ],
      toilets: {
        accessible: true,
        doorWidthCm: 95,
        transfer: "Transfer from both sides, grab rails, emergency cord",
        transferSide: "both",
        changingPlaces: true,
      },
      hearing: {hearingLoop: true, loopWhere: "The front desk and the study room", captionedMedia: true},
      sensory: {
        quietSpace: true,
        quietWhere: "The study room on the first floor",
        noise: "Quiet most of the day; busier after school, 15:30–17:00",
        quietTimes: [{on: {days: ["Mon", "Wed", "Fri"]}, from: "09:30", to: "10:30", what: "Quiet hour: no events, the ground-floor lights lowered"}],
      },
      visual: {largePrint: true, audioGuide: null, braille: true},
      assistance: {assistanceDogs: true, wheelchairLoan: true, staff: "Staff help with the shelves, the computers and the screen reader: ask at the front desk"},
      seating: {restSeating: "Chairs with arms and sofas on both floors", companionFree: null},
      travel: {blueBadgeBays: 2, bayDistanceM: 30, stop: {name: "Harbour Road stop", distanceM: 400, stepFree: true}},
      sessions: [
        {id: "storytime", title: "Relaxed storytime", time: "10:30", end: "11:15", where: "Children's corner",
          on: {days: ["Sat"]}, features: ["relaxed"]},
        {id: "history_talk", title: "Local history talk", time: "18:00", end: "19:00", where: "Local history room",
          on: {days: ["Thu"]}, features: ["captioned"]},
      ],
      notices: [],
    };
  }

  /**
   * The public facts other sites and the library's own assistant read: services, hours,
   * contact details and what the library does not offer.
   *
   * :return: Plain JSON data.
   */
  static publicState() {
    const today = AccessFacts.todayIso();
    return {
      today: today,
      todayText: AccessFacts.dateText(today),
      venue: {...VenueData.VENUE, page: new URL("../", import.meta.url).href},
      services: VenueData.SERVICES.map(s => ({...s})),
      notOffered: VenueData.NOT_OFFERED,
      access: "Ask website_get_access_facts with a date for the measured access facts.",
    };
  }
}
