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

Access Ahead is an open agentic website that plans an accessible day out, for you and
everyone coming with you, across other agentic websites in the made-up town of Wrenmouth:

- three venues it knows: Saltgrass Café, Wrenmouth Sea Museum and Gull Street Playhouse;
- the town's own streets service, Wrenmouth Streets;
- and any venue you add by its address, such as Wrenmouth Library, which it has never heard of.

In one minute, with no key: press **Show me an example day**. Every venue's verdict, every
journey, the best days of the next four weeks and the day's times fill in at once.

- **Tell it your needs once**, on a form or in your own words in the chat: a powered
  wheelchair 68 cm wide, no steps, a Changing Places toilet, captions, somewhere quiet.
  The needs stay on your device.
- **Plan for everyone coming.** Disabled people rarely go out alone, and a group's needs
  differ: a wheelchair user, a Deaf friend, an autistic child. Add each person under a name
  ("my son Sam needs somewhere quiet" works in the chat too). Every verdict, route, day and
  time is then for the whole group. Each card says how it works for each of you, and each
  check says who it is for. A route must suit everyone, at the slowest member's pace.
- **The planner asks each venue's own agent** for its access facts for the day, after a
  consent card that shows the exact request: "Access facts for 2026-12-19, please." That is
  all a venue ever receives.
- **Each venue answers from its own code**: measured door widths, floors and whether the
  lift works that day, toilets, hearing loop, quiet times, performances with captioned,
  relaxed, audio-described or signed sessions and wheelchair spaces left, and temporary
  notices. Its own access page, from the same kit, says who it works for that day.
- **Code, not the model, checks the match.** The page reads each venue's facts straight
  from the venue's answer, so no AI retypes a measurement and none can invent one. Every need
  gets works, with care, doesn't work, or not known, with the measured reason. Every "not
  known" comes with the exact question to ask the venue.
- **Real insight, not a yes/no.** The demo finds that the museum's lift is out of service
  this week, so the Upper Gallery is off the plan. It finds that the theatre has no
  Changing Places toilet and the nearest one closes at 17:00, before the evening show. And
  it finds that the café is step-free only through its side door.
- **The journeys between venues, checked too.** Wrenmouth Streets publishes its measured
  street network for the day: every path's length, gradient, width, surface, kerbs and
  steps, and that day's works. The planner finds, in code, the best route you can use
  between each pair of stops, and draws it on a map coloured for you.
  - It names any detour: "210 m longer, because Harbour Road east is narrowed to 70 cm this
    week."
  - It offers a gentler way round a steep hill.
  - When no route works, it suggests a bus stop you can reach at each end.
  - Every journey comes as steps to follow: each street's length, surface, slope in words,
    narrow widths, kerbs, seats and that day's works.
  - The town never learns who is asking.
- **Plan the times for me.** One button works out the order of the stops and when to arrive
  at each, in code on your device, with the reason for every time. It puts the museum in its
  quiet morning if you need quiet and chooses the relaxed matinee. It gets you to a
  performance 15 minutes early for your space and puts the café at lunch. It avoids a journey
  that doesn't work when another order exists, keeps any time you set, and keeps the day
  inside the hours you can be out, saying which stop it left out and why. If you need a
  Changing Places toilet, it spreads the stops that have one through the day and tells you
  the longest you'd be without one ("10:30–16:40, 6 h 10 min, at Saltgrass Café and Gull Street Playhouse") and
  the nearest to each stop. The assistant gets the same as a tool, `website_plan_times`, and
  is told never to work out times itself.
- **Any venue can join, by its address.** The planner is not a closed list. Paste any
  venue's address and, if its site shares the kit's `get_access_facts`, it gets a card like
  the others. It is checked against your needs, routed on the town's streets, planned into
  your times and asked with the others from then on. Wrenmouth Library, a seventh site, is
  the proof: the planner does not list it, and its own page has a link that fills in its
  address for you. Nothing is contacted until you press Add.
- **When can I go?** "Find days that work" reads each site's whole published statement once,
  sending nothing at all, not even a date, and checks the next four weeks on your device.
  It ranks the days by what gets in the way, and fills the plan for the day you pick.
- **Hear it.** "Your day in plain words" puts the plan in short sentences, and "Read my day
  aloud" speaks them with a voice installed on your device only, never a speech service.
- **Take it with you.** "Add to calendar" saves the day as an `.ics` file, one event per
  stop with its verdict, the questions to ask and the route in. "Print my day" gives a
  sheet to carry.
- **Plan it together.** "Copy a link to this day" shares the date and the times, and never
  the needs. A companion or carer who opens it adds their own needs and checks the same
  day for themselves.
- **Booking stays in your hands.** Ask for a wheelchair space and the theatre's own window
  opens. You type your name and email there; the planner only gets the reference back.
- **One press to see it all.** "Show me an example day" fills in example needs, reads every
  site's published facts, finds the best day of the next four weeks and plans its times, with
  no AI key.
- **Works without an AI key.** Set a time on each venue, press "Ask all four sites", and
  the page calls each site's bridge directly, still sending only the date.

**For venue owners: the Access Statement Builder.** Agents can only check what venues
publish, so we built the supply side too. The Builder is an agentic website where an owner
measures and fills in their statement, guided by a tip for each field ("measure the clear
width with the door fully open"). A completeness score counts the 20 questions disabled
visitors ask most, and a live preview shows the access guide visitors will see. The owner
downloads one file and pastes a few lines. **Through your visitors' eyes** shows the owner
how their statement works today for eight kinds of visitor, described by need (uses a
powered wheelchair, hard of hearing, finds noise and crowds hard...), and which unanswered
question leaves the most of them guessing. Measure that next. They can also just describe the venue to its
assistant ("our side door is 90 cm with no step"), which fills the form without ever
guessing a number. Any agent can ask the Builder to check a statement.

## How we built it

Seven static sites on seven origins, each a complete open agentic website built on the
reference runtime from the agentify-website skill, copied unchanged:

- a Neuro SAN HOCON network published as `.network.json`, and an `agent-manifest.json`;
- the browser runtime and a BYOK settings panel;
- site actions exposed as `website_*` tools;
- an action bridge that other sites load.

The planner's network has two agents. The front agent talks to the visitor, records the needs and sets the day; it
hands only the date to an internal scout agent, the one agent that lists the three venues and the streets service by
network URL. Each venue network runs in
the visitor's browser on the visitor's own model and key, and calls its venue's shared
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
  surfaces and steps, with dated works, gentler alternatives and bus fallbacks;
- a day scheduler: a branch-and-bound search over the order of the stops and their candidate
  times (opening, quiet times, sessions with a needed feature, lunch, as soon as you can get
  there), costed by what works, waiting, the length of the day and time away from the toilet
  the visitor needs, with the fewest stops left out when the day is too short;
- group needs: `AccessMatch.combine` for venues, and route limits that take the strictest of
  every member's and the slowest pace;
- an SVG map coloured for the visitor;
- a `get_access_facts` action for any venue's page and bridge;
- an accessible access guide that renders the same facts for people.

Each of the four venue sites adopts the kit in a few lines, which shows it is reusable. The
library was built from the kit alone, and joins the planner without the planner changing.

All seven sites send a strict Content Security Policy with Trusted Types. The planner uses
Atkinson Hyperlegible, a typeface designed for low-vision readers, shows every verdict
three ways (color, symbol and words), and has full keyboard focus styles. An automated
axe-core audit (WCAG 2.2 A and AA, plus best practices) finds nothing on any of the seven
sites, including the planner with every answer, map, worked-out day and added venue filled in.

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
  headless-Chrome check that drives the real runtime through two turns. It runs 32 checks:
  consent before any contact, what each model saw, that only the internal scout agent can
  reach other sites and it saw only the date, that a companion's name reached no other site, that the key reached only the router, that
  venues saw no needs, and that details typed in the theatre's window reached no model.
  Every push runs it on GitHub Actions, with 43 checks of the no-key path and the
  challenge's own conformance check, which all seven sites pass.

## Accomplishments that we're proud of

- A privacy model that is correct by construction: the needs never enter any message to a
  venue, and the venue servers' logs show only GET requests for their own public files.
- "Not known" as a first-class answer, with the question to ask.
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
- Live works fed from a council's own systems, and real survey data from a first town.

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
