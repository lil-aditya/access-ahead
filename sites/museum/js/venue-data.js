// Wrenmouth Sea Museum's data: what the page shows, what its assistant reads, and its
// access statement. The page, its actions and its bridge all read this one module.
// Fictional venue for a demo.
import { AccessFacts } from "../kit/access-facts.js";

export class VenueData {
  static VENUE = {
    id: "wrenmouth_sea_museum",
    name: "Wrenmouth Sea Museum",
    tagline: "Boats, storms and lighthouses on Wrenmouth quay. Free entry.",
    address: "The Quay, Wrenmouth",
    phone: "01632 960388",
    email: "visit@seamuseum.example",
    hours: "Tuesday to Sunday, 10:00–17:00. Quiet morning on Saturdays from 09:00. Closed on Mondays.",
    entry: "Free. Donations welcome.",
    fictional: true,
  };

  /**
   * The galleries, with where they are and what is in them.
   */
  static GALLERIES = [
    {id: "harbour_hall", name: "Harbour Hall", floor: "Ground floor",
      about: "Three hundred years of Wrenmouth boats: a full-size crabber, the model fleet and captioned films of the people who sailed them."},
    {id: "storm_and_signal", name: "Storm & Signal", floor: "Upper Gallery",
      about: "Lighthouse lenses, keepers' logbooks and a working foghorn, sounded at 12:00 and 15:00."},
    {id: "wreck_room", name: "The Wreck Room", floor: "Lower floor, 12 steps down",
      about: "Finds from the Saltgrass wreck of 1871. A tablet tour of the room is in Harbour Hall for anyone who cannot use the stairs."},
  ];

  /**
   * What the museum cannot do, so its assistant says so plainly.
   */
  static NOT_OFFERED = "tickets (entry is free and needs no booking), group bookings, food or drink (Saltgrass Café is 350 m along the quay), and gift vouchers";

  /**
   * The museum's access statement, in the Access Statement kit's format. The lift notice
   * moves with today's date, so the demo always shows a temporary notice.
   *
   * :param today: Today's ISO date.
   * :return: The statement.
   */
  static statement(today = AccessFacts.todayIso()) {
    return {
      kit: AccessFacts.KIT,
      venue: {
        id: VenueData.VENUE.id,
        name: VenueData.VENUE.name,
        kind: "museum",
        address: VenueData.VENUE.address,
        page: new URL("../", import.meta.url).href,
        phone: VenueData.VENUE.phone,
        visitMinutes: 90,
        fictional: true,
      },
      verified: {date: "2026-12-01", by: "Measured by the visitor hosts team and checked by Wrenmouth Access Group"},
      opening: [{days: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], from: "10:00", to: "17:00"}],
      closedDates: ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01", "2027-12-24", "2027-12-25", "2027-12-26"],
      entrance: {
        stepFree: true,
        route: "Main doors on the quay, up a gentle ramp (1:15) with handrails",
        maxStepCm: 0,
        doorWidthCm: 110,
        automaticDoor: true,
        main: "The main doors are the step-free way in.",
      },
      lift: {doorWidthCm: 90, note: "Serves the ground floor and the Upper Gallery"},
      floors: [
        {name: "Harbour Hall", stepFree: true, what: "Ground floor: boats gallery, shop, Calm Room, toilets"},
        {name: "Upper Gallery", viaLift: true, what: "Storm & Signal"},
        {name: "The Wreck Room", stepFree: false, steps: 12, what: "Lower floor", note: "A tablet tour of the room is in Harbour Hall"},
      ],
      toilets: {
        accessible: true,
        doorWidthCm: 90,
        transfer: "Left and right transfer, grab rails, emergency cord; one on each floor",
        transferSide: "both",
        changingPlaces: true,
        nearestChangingPlaces: null,
      },
      hearing: {hearingLoop: true, loopWhere: "Reception desk and the Lecture Room", captionedMedia: true},
      sensory: {
        quietSpace: true,
        quietWhere: "The Calm Room next to the shop: soft light, beanbags, ear defenders to borrow",
        noise: "Busy and echoing at weekends from 11:00 to 15:00; the foghorn in the Upper Gallery sounds at 12:00 and 15:00",
        quietTimes: [{on: {days: ["Sat"]}, from: "09:00", to: "10:00", what: "Quiet morning: lights low, sounds off, small numbers"}],
      },
      visual: {largePrint: true, audioGuide: true, braille: true},
      assistance: {assistanceDogs: true, wheelchairLoan: true, staff: "Visitor hosts on every floor; two wheelchairs and folding stools to borrow at reception"},
      seating: {restSeating: "Benches in every gallery, and folding stools to borrow", companionFree: true},
      travel: {blueBadgeBays: 3, bayDistanceM: 25, stop: {name: "The Quay bus stop", distanceM: 150, stepFree: true}},
      sessions: [
        {id: "quiet_morning", title: "Quiet morning", time: "09:00", end: "10:00", where: "Harbour Hall and the Upper Gallery",
          on: {days: ["Sat"]}, features: ["quiet"]},
        {id: "touch_tour", title: "Touch tour of Harbour Hall", time: "14:00", end: "15:00", where: "Meet at reception",
          on: {days: ["Wed"]}, features: ["touch_tour", "audio_described"]},
        {id: "sign_tour", title: "Sign language tour", time: "11:00", end: "12:00", where: "Meet at reception",
          on: {nth: 1, day: "Sun"}, features: ["sign_language"]},
      ],
      notices: [
        {
          id: "lift_repair",
          from: AccessFacts.addDays(today, 1),
          to: AccessFacts.addDays(today, 10),
          affects: "lift",
          text: "The lift to the Upper Gallery is out of service for a repair",
        },
      ],
    };
  }

  /**
   * The public facts other sites and the museum's own assistant read.
   *
   * :return: Plain JSON data.
   */
  static publicState() {
    const today = AccessFacts.todayIso();
    return {
      today: today,
      todayText: AccessFacts.dateText(today),
      venue: {...VenueData.VENUE, page: new URL("../", import.meta.url).href},
      galleries: VenueData.GALLERIES.map(g => ({...g})),
      notOffered: VenueData.NOT_OFFERED,
      access: "Ask website_get_access_facts with a date for the measured access facts, tours and notices on that date.",
    };
  }
}
