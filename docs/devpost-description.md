# Access Ahead: Devpost submission text

Paste each section into the matching field on the Devpost "Enter a Submission" page. The
addresses below are the ones `tools/deploy.mjs` creates; when Cloudflare gives others, it
puts those in here and in `docs/listing.md`.

---

**Tagline:** Plan a day out that works for your body: venues and streets publish measured
access facts, and your needs never leave your device.

## Inspiration

"Wheelchair accessible: yes" tells a wheelchair user almost nothing. What matters is
whether a 68 cm chair fits through the narrowest door. Whether the lift works *on
Saturday*. Whether tonight's show is captioned. Whether the nearest Changing Places toilet
is still open after the evening performance. Today, disabled people find out by phoning
venue after venue, often explaining their body to a stranger, and trusting an answer nobody
wrote down.

And the venues are only half of it. A day out also fails between venues: a raised kerb, a
steep hill, cobbles, a pavement narrowed by roadworks this week.

An agent could make those calls. But the obvious design, a platform that collects
everyone's disability details and queries venues, is exactly what people don't want. The
open agentic web allows the opposite design: venues publish facts, and the visitor's own
browser does the matching.

## What it does

Access Ahead plans an accessible day out, for you and everyone coming with you, across other
agentic websites in the made-up town of Wrenmouth: three venues it knows (Saltgrass Café,
Wrenmouth Sea Museum, Gull Street Playhouse), the town's own streets service, and any venue
you add by its address, such as Wrenmouth Library, which it has never heard of.

**Try it in one press, with no key:** "Show me an example day" fills in example needs, reads
every site's published facts, finds the best day of the next four weeks, and fills in every
verdict, journey and time.

### Your needs stay with you

- **Tell it once**, on a form or in your own words in the chat: a powered wheelchair 68 cm
  wide, no steps, how far you can go before you need to sit down, an accessible toilet with
  room on its right side, a Changing Places toilet, captions, somewhere quiet.
- **Plan for everyone coming.** Disabled people rarely go out alone, and a group's needs
  differ: a wheelchair user, a Deaf friend, an autistic child. Add each person by name ("my
  son Sam needs somewhere quiet" works in the chat too). Every verdict, route, day and time
  is then for the whole group; each card says how it works for each of you, and each check
  who it is for. A route must suit everyone, at the slowest member's pace.
- **Every other site gets a date, nothing more, and you can check.** Before contacting
  anyone, a consent card shows the exact request: "Access facts for 2026-12-19, please."
  "What left this device" lists every request the page sent, with exactly what it carried,
  and checks its own record: each one a date, or nothing at all, and the seat request you
  asked for named as the one that carried more.

### Facts from the venues themselves, checked in code

- **Each venue answers from its own code**: measured door widths, floors and whether the
  lift works that day, toilets, hearing loop, quiet times, captioned, relaxed,
  audio-described or signed performances with wheelchair spaces left, and dated notices.
- **Code, not the model, checks the match.** The page reads the facts straight from the
  venue's answer, so no AI retypes a measurement and none can invent one. Every need gets
  works, with care, doesn't work, or not known, with the measured reason, and every "not
  known" comes with the exact question to ask.
- **Real insight, not a yes/no.** The museum's lift is out this week, so the Upper Gallery is
  off the plan. The theatre has no Changing Places toilet and the nearest one closes at
  17:00, before the evening show. The café is step-free only through its side door.

### The whole day, planned

- **The journeys between venues.** Wrenmouth Streets publishes every path's length,
  gradient, width, surface, kerbs, steps, which end is higher, and that day's works. The
  planner finds the best route you can use for the way you are going (a manual wheelchair
  climbs to the theatre the long way round and comes back down the steep street), with a
  bench, a bus shelter or a venue at least as often as you need to rest, draws it on a map coloured for you, names any detour ("210 m longer,
  because Harbour Road east is narrowed to 70 cm this week"), offers a gentler way round a
  hill, suggests a reachable bus stop when nothing works, and gives every journey as steps
  to follow, turn by turn ("Then bear right along Ropewalk… Then turn right along Gull
  Street"), worked out from the map. The town never learns who is asking.
- **Not just a demo town.** Most towns are on OpenStreetMap already. On Wrenmouth Streets,
  "Publish your own town's streets" turns an `.osm` export into a street network in the same
  open format, on the device, from the map's own slopes and which way they climb, widths,
  surfaces, kerbs at crossings, steps (counted or not), stiles, benches and bus stops, and
  lists what to survey next ("Check the kerbs at 40 crossings"). The kit does the same from
  the command line, and routes a real town centre's thousands of paths in milliseconds.
- **Plan the times for me.** One button works out the order of the stops and when to arrive
  at each, with the reason for every time: the museum's quiet morning if you need quiet, the
  relaxed matinee, 15 minutes early for your wheelchair space, the café at lunch, a rest
  between stops, journeys that work, the times you set, and the hours you can be out. If you
  need a Changing Places toilet, it spreads the stops that have one through the day and
  tells you the longest you'd be without one ("10:30–16:40, 6 h 10 min, at Saltgrass Café
  and Gull Street Playhouse"). The assistant gets the same as a tool and is told never to
  work out times itself.
- **When can I go?** "Find days that work" reads each site's whole published statement once,
  sending nothing at all, not even a date, checks the next four weeks on your device, and
  ranks the days by what gets in the way.

### Open, not a platform

- **Any venue can join by its address.** Paste a venue's address and, if its site shares the
  kit's `get_access_facts`, it gets a card like the others: checked, routed, planned into
  your times and asked with the others from then on. Wrenmouth Library, a seventh site, is
  the proof: the planner does not list it, and its own page has a link that fills in its
  address for you. Nothing is contacted until you press Add.
- **Every venue page built with the kit** says who it works for that day: eight common kinds
  of visitor, each described by need.

### Take it with you

- **Calendar, print, link.** An `.ics` file with one event per stop, its verdict, the
  questions to ask and the route in, step by step; a sheet to carry; and a link that shares
  the date and the times, never the needs, so a companion can check the day for themselves.
- **Hear it.** "Your day in plain words" puts the plan in short sentences, and "Read my day
  aloud" speaks them with a voice installed on your device only, never a speech service.
- **Booking stays in your hands.** Ask for a wheelchair space and the theatre's own window
  opens. You type your name and email there; the planner only gets the reference back.
- **No AI key needed for any of the checking.** The page calls each site's bridge directly,
  still sending only the date. The chat is there for people who prefer to talk.

### For venue owners: the Access Statement Builder

Agents can only check what venues publish, so we built the supply side too. The Builder is
an agentic website where an owner measures and fills in their statement, guided by a tip for
each field ("measure the clear width with the door fully open"), or just describes the venue
to its assistant ("our side door is 90 cm with no step"), which fills the form without ever
guessing a number. A completeness score counts the 19 questions disabled visitors ask most.
**Through your visitors' eyes** shows how the statement works today for eight kinds of
visitor, described by need, and which unanswered question leaves the most of them guessing:
measure that next. The owner downloads one file and pastes a few lines. Any agent can ask the
Builder to check a statement.

## How we built it

Seven static sites on seven origins, each a complete open agentic website built on the
reference runtime from the agentify-website skill, copied unchanged:

- a Neuro SAN HOCON network published as `.network.json`, and an `agent-manifest.json`;
- the browser runtime and a BYOK settings panel;
- site actions exposed as `website_*` tools;
- an action bridge that other sites load.

The planner's network has two agents. The front agent talks to the visitor, records the
needs and sets the day. It hands only the date to an internal scout agent, the one agent
that lists the three venues and the streets service by network URL. Each venue network runs
in the visitor's browser on the visitor's own model and key, and calls its venue's shared
`get_access_facts` read in a frame on the venue's origin. The planner's page watches the
runtime's action receipts, takes the venue's facts as the venue's code returned them, keeps
only known fields, and runs the matching engine. The agent then reads the verdicts back
through `website_get_plan_state` and explains them.

We packaged the reusable part as the **Access Statement kit**, open source and
dependency-free. It contains:

- a JSON Schema for measured, dated access statements, with recurring sessions,
  date-dependent features and temporary notices;
- the facts engine and the matching engine;
- a street routing engine: constraint-based shortest paths over kerbs, gradients, widths,
  surfaces and steps, on a binary heap and a path index, with dated works, gentler
  alternatives, bus fallbacks and turn-by-turn directions;
- an OpenStreetMap importer: an `.osm` export or Overpass JSON to a street network, with a
  report of what the map does not say yet, and a command-line tool;
- a day scheduler: a branch-and-bound search over the order of the stops and their candidate
  times (opening, quiet times, sessions with a needed feature, lunch, as soon as you can get
  there), costed by what works, waiting, the length of the day and time away from the toilet
  the visitor needs, with the fewest stops left out when the day is too short;
- group needs: `AccessMatch.combine` for venues, and route limits that take the strictest of
  every member's and the slowest pace;
- a statement through its visitors' eyes: eight common kinds of visitor, by need, and the
  unanswered questions ranked by how many of them each leaves guessing;
- an SVG map coloured for the visitor;
- a `get_access_facts` action for any venue's page and bridge;
- an accessible access guide that renders the same facts for people.

Each of the four venue sites adopts the kit in a few lines, which shows it is reusable. The
library was built from the kit alone, and joins the planner without the planner changing.

All seven sites send a strict Content Security Policy with Trusted Types. An accessibility
product has to be accessible itself, so:

- the planner uses Atkinson Hyperlegible, a typeface designed for low-vision readers, and
  shows every verdict three ways: colour, symbol and words;
- an axe-core audit (WCAG 2.2 A and AA, plus best practices) finds nothing on any of the
  seven sites, in every busy state: every answer, the map, the planned day, an added venue,
  a group, the steps and the plain words open;
- every site reflows at 320 px, WCAG's reflow width, with the planner at its busiest;
- buttons stay visible in Windows High Contrast mode;
- keyboard focus is never dropped: a busy button stays focusable, and a button that goes
  away hands focus to what it made;
- the day can be read in plain words or aloud, with a voice on the device;
- the planner publishes its own accessibility statement, with what is not perfect yet, and a
  privacy notice that says what is kept and sent, in plain words.

## Challenges we ran into

- **Getting structured facts across sites without a model in the middle.** A partner's
  answer reaches the caller as model text, and a model could quietly retype "80 cm" as
  "85 cm". We read the venue's tool receipts from the runtime instead. The runtime resolves
  their origin from the venue's network URL, so they can't be forged by a model.
- **Dates that change the answer.** A lift repair, a captioned Thursday, a signed first
  Friday that falls on New Year's Day: the facts engine works these out per date.
- **Days without dates.** Asking a venue about 28 dates would tell it when you are coming.
  Instead each venue also shares its whole statement, with live wheelchair spaces, and the
  planner works out every date itself.
- **Routes that need rests.** "Furthest you can go without a rest" was a warning; now it is
  a constraint. The router searches over (place, distance since the last rest), keeping only
  labels nothing else beats on both cost and distance, so it finds a route with somewhere to
  sit often enough, rests only where it must, and says where.
- **From a demo town to a real one.** OpenStreetMap often knows a staircase is there without
  counting its steps, and draws a kerb as a point where a crossing meets a pavement. Treating
  an uncounted staircase as "not known" would route a wheelchair down it with a question
  mark, so the street format gained an uncounted `flight`, which keeps out anyone who can
  manage no steps. A kerb at the end of a crossing belongs to the crossing, not to the
  pavement walked past it. And a real town is thousands of paths, so the search moved to a
  binary heap and a path index; a test proves it finds exactly the routes the plain search
  found, on 40 random towns.
- **Planning for a group without flattening it.** Merging everyone's needs into one
  "most restrictive" person works for venues, but not for streets: a powered chair and a
  walking frame have different gradient limits and different speeds. The kit keeps the
  members and builds the route limits from each of them.
- **A closed list or an open web?** A planner that only knows its own partners is just
  another platform. The page now reads any venue's shared facts by its address, through the
  same bridge client the runtime uses, and keeps only what passes the kit's checks. It costs
  one CSP change, frames from any https origin, and the assistant still never contacts a
  site the visitor did not approve on a card.
- **Routing without sending needs.** A town's routing service would normally take your
  needs as input. Instead the town publishes its network and the planner routes on your
  device; the town's page-only route check is deliberately not shared with other sites.
- **Testing without spending tokens.** We wrote a scripted, OpenAI-compatible router and a
  headless-Chrome check that drives the real runtime through two turns. It runs 33 checks:
  consent before any contact, what each model saw, that only the internal scout agent can
  reach other sites and it saw only the date, that a companion's name reached no other
  site, that the key reached only the router, that venues saw no needs, and that details
  typed in the theatre's window reached no model.
  Every push runs it on GitHub Actions, with 52 checks of the no-key path and the
  challenge's own conformance check, which all seven sites pass.

## Accomplishments that we're proud of

- A privacy model that is correct by construction: the needs never enter any message to a
  venue, and the venue servers' logs show only GET requests for their own public files.
- "Not known" as a first-class answer, with the question to ask.
- Planning for real groups, and for the toilet a person needs, which is how disabled people
  actually plan a day out.
- An accessibility tool that passes its own bar: no axe findings, 320 px reflow, High
  Contrast and keyboard checks on every push.
- A reusable kit that any venue or town can adopt in a few lines, and any planner can use,
  plus a Builder that makes adoption an afternoon's work.

## What we learned

The most useful thing an agent can do for accessibility is to stop guessing. Measured,
dated facts and an honest "not known" are worth more than a confident summary. The open
agentic web's split between public, inspectable agent networks and private, local data
fits this problem well.

## What's next

- Venue owners publish real statements with the Builder, starting with one town.
- A shared, opt-in index of venues that publish the kit, so a visitor can find them by town
  as well as by address.
- More functional needs and fact types, such as ramp gradients, bed heights for hotels,
  and allergen-free kitchens.
- Live notices fed from a venue's own systems.
- Live works fed from a council's own systems, and a first real town imported from
  OpenStreetMap, with its access group surveying what the map does not say yet.

## Built with

`javascript` · `html` · `css` · `json-schema` · `neuro-san-hocon` · `open-agentic-web` ·
`agentify-website-runtime` · `byok` · `otari` · `openrouter` · `chrome-devtools-protocol` ·
`axe-core` · `github-actions` · `cloudflare-pages`

## Try it

- Access Ahead: https://access-ahead.pages.dev/ (start here)
- Saltgrass Café: https://saltgrass-cafe.pages.dev/ · Wrenmouth Sea Museum:
  https://wrenmouth-sea-museum.pages.dev/ · Gull Street Playhouse:
  https://gull-street-playhouse.pages.dev/ · Wrenmouth Streets: https://wrenmouth-streets.pages.dev/ ·
  Access Statement Builder: https://access-statement-builder.pages.dev/ · Wrenmouth Library
  (not listed by the planner: add it by its address): https://wrenmouth-library.pages.dev/
- Network files: https://access-ahead.pages.dev/access_ahead.network.json, and one on each site
- Source: https://github.com/lil-aditya/access-ahead

**No key?** On Access Ahead, press **Show me an example day**. Or tick a few needs, add
someone under **Who's coming**, press **Ask all four sites**, then **Plan the times for me**. Then add https://wrenmouth-library.pages.dev under **Add a venue by its address**.
**With a key:** open ⚙ AI model settings, connect Otari or OpenRouter, and ask: "I use a
powered wheelchair, 68 cm wide, and need a Changing Places toilet. Plan this Saturday: lunch
at Saltgrass at 12:30, the museum at 14:00 and the 19:30 show at Gull Street, and check the
routes between them."

**Created during the Submission Period:** this is a new project, started in December 2026.
