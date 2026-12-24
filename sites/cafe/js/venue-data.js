// Saltgrass Café's data: what the page shows, what its assistant reads, and its access
// statement. The page, its actions and its bridge all read this one module, so people and
// agents always get the same facts. Fictional venue for a demo.
import { AccessFacts } from "../kit/access-facts.js";

export class VenueData {
  static VENUE = {
    id: "saltgrass_cafe",
    name: "Saltgrass Café",
    tagline: "Breakfast, lunch and cake on Wrenmouth harbour",
    address: "14 Harbour Road, Wrenmouth",
    phone: "01632 960214",
    email: "hello@saltgrass.example",
    hours: "Tuesday to Sunday, 08:30–17:00. Closed on Mondays.",
    fictional: true,
  };

  /**
   * The menu, with dietary labels and the 14 allergens named as the kitchen lists them.
   */
  static MENU = [
    {id: "harbour_breakfast", section: "Breakfast", name: "Harbour breakfast", price: "£9.50",
      about: "Two eggs, smoked bacon or mushrooms, roast tomato, sourdough toast.", diet: [], allergens: ["eggs", "gluten"]},
    {id: "plum_porridge", section: "Breakfast", name: "Porridge with roast plums", price: "£6.00",
      about: "Oats cooked in oat milk, roast plums, toasted seeds.", diet: ["vegan"], allergens: ["oats (gluten)"]},
    {id: "mackerel_rye", section: "Lunch", name: "Smoked mackerel on rye", price: "£10.50",
      about: "Wrenmouth smoked mackerel, pickled cucumber, horseradish cream, rye bread.", diet: [], allergens: ["fish", "milk", "gluten", "mustard"]},
    {id: "leek_soup", section: "Lunch", name: "Leek and potato soup", price: "£7.00",
      about: "With a gluten-free seeded roll.", diet: ["vegetarian", "gluten-free"], allergens: ["milk", "celery"]},
    {id: "halloumi_flatbread", section: "Lunch", name: "Halloumi flatbread", price: "£9.00",
      about: "Grilled halloumi, harissa yoghurt, herbs, pickled onion.", diet: ["vegetarian"], allergens: ["milk", "gluten", "sesame"]},
    {id: "caramel_brownie", section: "Cakes", name: "Salted caramel brownie", price: "£3.80",
      about: "Made without flour.", diet: ["gluten-free"], allergens: ["eggs", "milk"]},
    {id: "lemon_loaf", section: "Cakes", name: "Lemon and thyme loaf", price: "£3.50",
      about: "A slice of lemon sponge with thyme syrup.", diet: ["vegetarian"], allergens: ["eggs", "milk", "gluten"]},
  ];

  /**
   * What the café cannot do, so its assistant says so plainly.
   */
  static NOT_OFFERED = "table bookings, delivery, takeaway orders by phone or online, and private hire";

  /**
   * The café's access statement, in the Access Statement kit's format.
   *
   * :return: The statement.
   */
  static statement() {
    return {
      kit: AccessFacts.KIT,
      venue: {
        id: VenueData.VENUE.id,
        name: VenueData.VENUE.name,
        kind: "cafe",
        address: VenueData.VENUE.address,
        page: new URL("../", import.meta.url).href,
        phone: VenueData.VENUE.phone,
        visitMinutes: 60,
        fictional: true,
      },
      verified: {date: "2026-11-28", by: "Measured by Mia and Tom, café staff, with a tape measure"},
      opening: [{days: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], from: "08:30", to: "17:00"}],
      closedDates: ["2026-12-25", "2026-12-26", "2027-01-01", "2027-12-25", "2027-12-26"],
      entrance: {
        stepFree: true,
        route: "Side door on Pier Lane, signposted from the front. Ring the bell and we open it",
        maxStepCm: 0,
        doorWidthCm: 85,
        automaticDoor: false,
        main: "The front door on Harbour Road has one 6 cm step.",
      },
      floors: [{name: "Café", stepFree: true, what: "The counter, every table and the accessible toilet are on one level"}],
      toilets: {
        accessible: true,
        doorWidthCm: 80,
        transfer: "Left-hand transfer, grab rails on both sides, emergency cord",
        transferSide: "left",
        changingPlaces: false,
        nearestChangingPlaces: "Wrenmouth Sea Museum, 350 m along the quay, open 10:00–17:00",
      },
      hearing: {hearingLoop: false, captionedMedia: null},
      sensory: {
        quietSpace: false,
        noise: "Busy and loud from 12:00 to 14:00",
        quietTimes: [{on: {days: ["Tue", "Thu"]}, from: "14:00", to: "16:00", what: "Quiet hour: music off and lights lowered"}],
      },
      visual: {largePrint: true, audioGuide: null, braille: false},
      assistance: {assistanceDogs: true, wheelchairLoan: false, staff: "We bring every order to your table, and read the menu aloud on request"},
      seating: {restSeating: "Chairs with backs and arms; two tables at 75 cm for wheelchairs", companionFree: null},
      travel: {blueBadgeBays: 1, bayDistanceM: 60, stop: {name: "Harbour Road bus stop", distanceM: 80, stepFree: true}},
      sessions: [],
      notices: [],
    };
  }

  /**
   * The public facts other sites and the café's own assistant read: the menu, hours,
   * contact details and what the café does not offer.
   *
   * :return: Plain JSON data.
   */
  static publicState() {
    const today = AccessFacts.todayIso();
    return {
      today: today,
      todayText: AccessFacts.dateText(today),
      venue: {...VenueData.VENUE, page: new URL("../", import.meta.url).href},
      menu: VenueData.MENU.map(item => ({...item})),
      notOffered: VenueData.NOT_OFFERED,
      access: "Ask website_get_access_facts with a date for the measured access facts.",
    };
  }
}
