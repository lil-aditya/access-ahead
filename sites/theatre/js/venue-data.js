// Gull Street Playhouse's data: what the page shows, what its assistant reads, and its
// access statement, whose sessions are the performances. Fictional venue for a demo.
import { AccessFacts } from "../kit/access-facts.js";

export class VenueData {
  static VENUE = {
    id: "gull_street_playhouse",
    name: "Gull Street Playhouse",
    tagline: "A 240-seat theatre in the old net loft on Gull Street",
    address: "3 Gull Street, Wrenmouth",
    phone: "01632 960517",
    email: "boxoffice@gullstreet.example",
    hours: "Box office Tuesday to Saturday, 12:00 until the show starts.",
    fictional: true,
  };

  /**
   * The show now playing.
   */
  static SHOW = {
    title: "The Lighthouse Keeper's Daughter",
    about: "A new play about a storm, a lamp that must not go out, and the girl who keeps it lit. Two hours ten minutes, with an interval. Suitable for ages 10 and up.",
    prices: "Stalls £24–£32; circle £18. A wheelchair space is £18, and a companion sits beside you for free.",
    schedule: "Tuesday to Saturday at 19:30; Saturday matinee at 14:30.",
    access: "Wednesday evenings are audio described, Thursday evenings captioned, Saturday matinees relaxed, and the first Friday evening of each month sign language interpreted.",
  };

  /**
   * What the theatre cannot do, so its assistant says so plainly.
   */
  static NOT_OFFERED = "online payment, ticket sales through the assistant (the visitor sends an access request and the box office confirms it), refunds, exchanges, gift vouchers and food orders";

  /**
   * The theatre's access statement. Its sessions are the performances; the store adds the
   * wheelchair spaces left to each one.
   *
   * :return: The statement.
   */
  static statement() {
    return {
      kit: AccessFacts.KIT,
      venue: {
        id: VenueData.VENUE.id,
        name: VenueData.VENUE.name,
        kind: "theatre",
        address: VenueData.VENUE.address,
        page: new URL("../", import.meta.url).href,
        phone: VenueData.VENUE.phone,
        fictional: true,
      },
      verified: {date: "2026-11-20", by: "Measured by the front-of-house team with Wrenmouth Access Group"},
      sessionsRequired: true,
      opening: [{days: ["Tue", "Wed", "Thu", "Fri", "Sat"], from: "12:00", to: "22:30"}],
      closedDates: ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01", "2027-12-24", "2027-12-25", "2027-12-26"],
      entrance: {
        stepFree: true,
        route: "Main doors on Gull Street, level with the pavement",
        maxStepCm: 0,
        doorWidthCm: 120,
        automaticDoor: true,
        main: "The main doors are the step-free way in.",
      },
      floors: [
        {name: "Stalls", stepFree: true, what: "Seats, the four wheelchair spaces in row K, the bar and the accessible toilet"},
        {name: "Circle", stepFree: false, steps: 32, what: "Circle seats", note: "Wheelchair spaces are in the stalls"},
      ],
      toilets: {
        accessible: true,
        doorWidthCm: 85,
        transfer: "Right-hand transfer, grab rails, emergency cord; in the stalls foyer",
        transferSide: "right",
        changingPlaces: false,
        nearestChangingPlaces: "Wrenmouth Sea Museum, 400 m away, but it closes at 17:00, before evening shows",
      },
      hearing: {hearingLoop: true, loopWhere: "Box office and bar; free infrared headsets for the auditorium from the cloakroom", captionedMedia: null},
      sensory: {
        quietSpace: true,
        quietWhere: "The quiet room off the foyer, open during every performance",
        noise: "The bar is loud before the show and in the interval; the storm scene in act two has thunder and flashing light",
        quietTimes: [],
      },
      visual: {largePrint: true, audioGuide: null, braille: true},
      assistance: {assistanceDogs: true, wheelchairLoan: false, staff: "Tell us when you arrive and the front-of-house team meets you at the door"},
      seating: {restSeating: "Seats in the foyer and the bar", companionFree: true},
      travel: {blueBadgeBays: 2, bayDistanceM: 30, stop: {name: "Gull Street bus stop", distanceM: 60, stepFree: true}},
      sessions: [
        {
          id: "evening",
          title: VenueData.SHOW.title,
          time: "19:30",
          end: "21:40",
          where: "Main house",
          on: {days: ["Tue", "Wed", "Thu", "Fri", "Sat"]},
          features: [
            {feature: "audio_described", on: {days: ["Wed"]}},
            {feature: "captioned", on: {days: ["Thu"]}},
            {feature: "sign_language", on: {nth: 1, day: "Fri"}},
          ],
        },
        {
          id: "matinee",
          title: VenueData.SHOW.title,
          time: "14:30",
          end: "16:40",
          where: "Main house",
          on: {days: ["Sat"]},
          features: ["relaxed"],
        },
      ],
      notices: [],
    };
  }

  /**
   * The public facts other sites and the theatre's own assistant read.
   *
   * :return: Plain JSON data.
   */
  static publicState() {
    const today = AccessFacts.todayIso();
    return {
      today: today,
      todayText: AccessFacts.dateText(today),
      venue: {...VenueData.VENUE, page: new URL("../", import.meta.url).href},
      show: {...VenueData.SHOW},
      notOffered: VenueData.NOT_OFFERED,
      access: "Ask website_find_performances for dates, access features and wheelchair spaces left, and website_get_access_facts for the measured access facts on a date.",
    };
  }
}
