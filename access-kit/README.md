# Access Statement kit

Open source building blocks for publishing a venue's **measured access facts** on the open
agentic web, and for checking them against a visitor's needs **on the visitor's own device**.

- A venue describes itself once in an access statement (`access-statement/1`, a JSON
  document; see [`access-statement.schema.json`](access-statement.schema.json)).
- Its page shows a readable access guide for any date.
- Any agentic website can ask the venue's agent for its facts for a date, through a shared
  `get_access_facts` read. The request carries only the date.
- A planning site checks the facts against its visitor's needs in code. The needs never
  leave that site's page.

The kit has no dependencies. Every module is plain ES2022 and runs in a page, in an
action-bridge frame and in Node.

## Why

Most "accessible: yes" labels are useless to the people who need them. A wheelchair user
needs the width of the narrowest door. A hard-of-hearing visitor needs to know whether
tonight's performance is captioned. Someone who uses a Changing Places toilet needs to know
whether there is one, or where the nearest is and when it closes. Today the answer means
calling ahead, venue by venue, and often telling a stranger about your body.

The kit turns that phone call into a fact any agent can read, and keeps the visitor's
needs with the visitor.

## The modules

| File | What it does |
| --- | --- |
| `access-facts.js` | `AccessFacts.forDate(statement, date)` works out the facts for one date: opening hours, closed dates, recurring sessions and their date-dependent features (a captioned Thursday, a signed first Friday), quiet times, the next date of each feature, and dated notices, such as a lift out of service. `AccessFacts.sanitize(raw)` rebuilds facts received from another origin, keeping only known fields with the right types. `AccessFacts.problems(statement)` lists mistakes in a statement. |
| `access-match.js` | `AccessMatch.evaluate(needs, facts)` checks each need against the facts and returns one verdict per need: `fits`, `partial`, `no` or `unknown`. Each verdict comes with the measured reason ("The door is 85 cm wide; your chair is 68 cm."), and every `unknown` comes with the question to ask the venue. It also gives an overall result: works, works with care, check first, doesn't work, or not open that day. |
| `access-actions.js` | `AccessActions.factsAction({loadStatement, shared})` makes the `get_access_facts` action for the agentify-website runtime: a local read for the venue's own assistant, or (`shared: true`) a bridge read that every site may call. |
| `access-guide.js`, `access-guide.css` | `AccessGuide.render(container, facts)` renders the facts for people: headline marks, each section with measurements, notices, sessions and the date they were last checked. On a day the venue is open it also says **who it works for**: the facts checked for eight common kinds of visitor (`access-profiles.js`), each with the reason when it does not work; pass `{profiles: false}` to leave it out. DOM building only, so it works under a strict CSP and Trusted Types. |
| `access-page.js` | `AccessPage.mount(container, {loadStatement})` adds a date picker and the guide to a venue page in one call. |
| `access-statement.schema.json`, `street-network.schema.json` | The two formats as JSON Schemas (draft 2020-12): a venue's access statement (`access-statement/1`) and a street network (`street-network/1`). Every measurement is optional; a missing one is reported as not known. |
| `access-route.js` | Journeys between places. A town publishes its street network (`street-network/1`): places, bus stops, and paths with measured length, gradient, width, surface, kerbs and steps, plus dated works. `AccessRoute.forDate(network, date)` applies the day's works; `AccessRoute.leg(needs, net, from, to)` finds the best route this visitor can use, judging each path for the way it is walked (a path's `uphillTo` says which end is higher, so a slope too steep to climb can still be used going down) and, for a visitor who can go only so far without a rest, reaching somewhere to sit at least that often. It names any detour and why, offers a gentler way round steep or rough stretches, and when nothing works, suggests a bus stop reachable at each end. Each leg has `steps`: directions a person can follow or have read to them, one per street, with which way to set off ("Go south along Pier Lane") and which way to turn ("Then turn left along Harbour Road"), worked out from the map's coordinates and each path's `shape`, and its length, surface, slope, narrow widths, kerbs, steps, seats and that day's works (`AccessRoute.directions`). A path can be a `flight` of steps that were not counted: nobody who can manage no steps is routed along it. The search keeps its labels in a binary heap and each place's paths in an index, so a town centre of thousands of paths routes in milliseconds. `AccessRoute.sanitize(raw)` cleans a network from another origin, up to 10,000 places and 20,000 paths. |
| `access-osm.js` | A real town's street network from OpenStreetMap. `AccessOsm.toNetwork(text, {name, venues})` reads the `.osm` file from openstreetmap.org's Export, or Overpass JSON, on the device, and returns `{network, report}`: the network in the kit's format, and what the map gives and what to survey next. See [Import a town from OpenStreetMap](#import-a-town-from-openstreetmap). |
| `access-profiles.js` | A statement through its visitors' eyes. `AccessProfiles.views(facts)` checks the facts for a date against eight common kinds of visitor, each described by what they need, never by a diagnosis (uses a powered wheelchair, needs a Changing Places toilet, hard of hearing, finds noise and crowds hard, and so on). `AccessProfiles.gaps(views)` ranks the unanswered questions by how many kinds of visitor each leaves guessing: a venue owner's best next measurements. `AccessProfiles.summary(facts)` gives both in short, for an assistant. |
| `access-map.js` | `AccessMap.render(container, net, {limits, routes})` draws the network as an SVG map coloured for a visitor (usable, take care, not usable), with works marked and routes on top. DOM building only. |
| `access-schedule.js` | `AccessSchedule.plan(needs, stops, travel, options)` works out a day's times from each venue's facts for the date: the order of the stops and when to arrive at each, with the reasons. It keeps to opening hours and sessions, gets the visitor to a performance early, puts a visit in a quiet time or a captioned, signed or relaxed session when they need one, puts a café at lunch, leaves a rest between stops, avoids journeys that do not work when another order is possible, keeps times the visitor set, and keeps the day within the hours they can be out, leaving out as few stops as possible, each with why. For a visitor who needs a Changing Places or an accessible toilet, it spreads the stops that have one through the day and returns `toilets`: where they are, the longest time without one, and the nearest one each other venue names. A visit's length comes from the statement's `venue.visitMinutes`. |
| `tests/*.test.mjs` | Node tests: `node --test "access-kit/tests/*.test.mjs"`. |

## Get it

The folder is a dependency-free package, `access-statement-kit`, with one export per file
(see [`package.json`](package.json)). Copy the folder into a site, or depend on it by path
from a checkout of this repository:

```shell
npm install ../access-ahead/access-kit
```

```js
import { AccessFacts } from "access-statement-kit/access-facts.js";
```

Run its tests from the folder with `npm test`. This is version 1.4.0; what each version added is
in [`CHANGELOG.md`](CHANGELOG.md). Statements and street networks stay valid across every 1.x
release.

## Add it to a venue's agentic website

The venue's site is made with the
[agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website),
so it already has `runtime/`, `site-actions.js` and `bridge/bridge-actions.js`.

1. Copy this folder into the site as `kit/`.
2. Write the statement. Measure things: door widths in cm, the highest step, the number of
   steps to each floor. Leave out anything you have not measured; the kit says "not known"
   for it. Add the date and who measured.
3. In `site-actions.js`, for the venue's own assistant:

   ```js
   import { AccessActions } from "./kit/access-actions.js";
   actions.register(AccessActions.factsAction({ loadStatement: async () => statement }));
   ```

4. In `bridge/bridge-actions.js`, for every other agentic website:

   ```js
   import { AccessActions } from "../kit/access-actions.js";
   actions.register(AccessActions.factsAction({ loadStatement: async () => statement, shared: true }));
   ```

5. List `get_access_facts` in `actions.agentTools` in `agent-manifest.json`, add
   `"website_get_access_facts"` to the `tools` of the agent that answers access questions
   (the agentify runtime gives an agent only the website actions it lists), and rebuild.
6. On the page, show the guide:

   ```js
   import { AccessPage } from "./kit/access-page.js";
   AccessPage.mount(document.querySelector("#access-guide"), { loadStatement: async () => statement });
   ```

A venue with live session data, such as wheelchair spaces left at each performance, passes
`enrich: session => ({wheelchairSpaces, wheelchairSpacesLeft})` to both calls.

A venue can also share its whole statement, so a planning page can work out many dates
without telling the venue which ones (`AccessFacts.fromStatement(payload, date)` on the
caller's side):

```js
actions.register(AccessActions.statementAction({ loadStatement: async () => statement, shared: true }));
```

## Publish a street network (a town, a campus, a park)

```js
import { AccessActions } from "../kit/access-actions.js";
actions.register(AccessActions.streetNetworkAction({ loadNetwork: async () => network, shared: true }));
```

A planning site fetches it for a date and works out routes for its own visitor:

```js
import { AccessRoute } from "./kit/access-route.js";
const net = AccessRoute.sanitize(rawNetworkFromTheTown);
const leg = AccessRoute.leg({ mobility: "manual_wheelchair", chairWidthCm: 64 }, net, "cafe", "theatre");
// leg.verdict, leg.detail ("710 m, about 15 min, by ..."), leg.warnings, leg.gentler, leg.bus
```

The town's route check on its own page can take the visitor's needs there; the shared read
never needs them.

## Import a town from OpenStreetMap

Most towns are mapped on OpenStreetMap already, and the map often records what a wheelchair
user needs. The importer reads it:

| OpenStreetMap | Street network |
| --- | --- |
| `incline=5%`, `-5%`, `10°`, `up`, `down` | `gradientPct`, and `uphillTo` from the way's direction |
| `width`, `est_width`; a road's `sidewalk:*:width` | `widthCm` |
| `surface` (a road's `sidewalk:surface` first) | `surface`: smooth, paved, cobbles, gravel, or grass for soft ground |
| `barrier=kerb` with `kerb:height`, or `kerb=flush`, `lowered`, `raised` | `kerbCm` on the crossing it belongs to; a lowered kerb counts as 2 cm and a raised one as 10 cm when no height is given, and the path's note says so |
| `highway=steps` with `step_count`, or without | `steps`, or `flight: true` |
| `barrier=stile`; a kissing gate, turnstile or cycle barrier with `maxwidth` | a flight; the gate's width, or not known |
| `amenity=bench` within 15 m | `seats: true` |
| `highway=bus_stop` within 30 m, with `bench=yes` | a place with `stop` and `seats` |
| the venue nodes you name | a place with `venue` |
| `wheelchair=no` or `limited` | a note |

Paths are split where they meet and keep their bends as `shape`; places are named after what
is there ("Foot of Chapel Lane", where the map says which way it climbs, or "Harbour Street,
at the crossing"). A path with no kerb on it is taken to have none, and a crossing with no kerb
mapped is not known. Private paths and areas are left out.

```js
import { AccessOsm } from "./kit/access-osm.js";
const { network, report } = AccessOsm.toNetwork(osmText, { name: "Wrenmouth town centre", venues: { 123456789: "saltgrass_cafe" } });
// report.known: {gradientPct: 80, widthCm: 90, surface: 100, kerbCm: 100}, in percent;
// report.next: ["Measure the slope of 2 paths, and which way each climbs", ...]
```

Or from the command line, with the network written to a file and the report printed:

```shell
node access-kit/tools/osm-import.mjs export.osm --name "Wrenmouth town centre" --venue 123456789=saltgrass_cafe --out street-network.json
```

[`examples/harbour-sample.osm`](examples/harbour-sample.osm) is a small hand-written export to
try it on. Map data from OpenStreetMap is © OpenStreetMap contributors, under the Open Database
Licence; a network made from it says so in `verified.by`, and so should a site that publishes it.

## Check a visitor's needs on a planning site

```js
import { AccessFacts } from "./kit/access-facts.js";
import { AccessMatch } from "./kit/access-match.js";

const facts = AccessFacts.sanitize(rawFactsFromTheVenue);
const result = AccessMatch.evaluate({ mobility: "powered_wheelchair", chairWidthCm: 68, changingPlaces: true }, facts);
// result.overallText: "Works, with care"; result.checks: one verdict per need, with reasons;
// result.questions: what to ask the venue for anything it has not measured.
```

To plan the day's times from the facts and the journeys between the stops:

```js
import { AccessSchedule } from "./kit/access-schedule.js";

const day = AccessSchedule.plan(needs, [
  { id: "cafe", name: "Saltgrass Café", facts: cafeFacts, fixed: null },
  { id: "theatre", name: "Gull Street Playhouse", facts: theatreFacts, fixed: "19:30" },  // a time the visitor set is kept
], (from, to) => ({ minutes: 9, verdict: "fits" }),  // the journey at the visitor's pace, such as AccessRoute.leg's
{ startAfter: "10:00", doneBy: "22:00", restMinutes: 15, maxOutHours: 8 });
// day.visits: [{id, arrive, start, end, why: ["At lunch time."]}, ...]; day.left: stops that
// could not fit, each with why; day.notes, such as a quiet time before the day starts.
```

Access Ahead (`sites/planner/`) shows two ways to get the raw facts without any model
retyping them: it calls a venue's bridge directly when the visitor presses "Ask", and it
reads the venue's own `get_access_facts` receipts while its assistant runs the venue's
network (`sites/planner/js/facts-observer.js`).

## Needs

`AccessMatch.normalize()` accepts: `mobility` (`none`, `walking_aid`, `manual_wheelchair`,
`powered_wheelchair`, `scooter`), `chairWidthCm`, `maxStepCm`, `stairs` (`yes`, `few`, `no`),
`maxWalkM`, and the booleans `accessibleToilet`, `changingPlaces`, `hearingLoop`,
`captions`, `signLanguage`, `audioDescription`, `largePrint`, `quiet`, `assistanceDog`,
`restSeating`, `companion` and `blueBadge`. They are functional needs, never diagnoses.

For a group going together, `AccessMatch.combine([needsA, needsB, ...])` gives the most any of
them needs: every flag anyone sets, the widest chair, the lowest step, the fewest stairs and
the shortest walk. A venue that works for the combined needs works for each of them. The
result keeps the members in `group`, and `AccessRoute.limits` reads it: a route must suit every
member, so each limit is the strictest of theirs, and journey times go at the slowest pace.
Pass the combined needs to `AccessMatch.evaluate`, `AccessRoute.leg` and
`AccessSchedule.plan` as you would one person's.

## License

Apache License 2.0, like the agentic-web runtime it plugs into.
