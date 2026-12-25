# Access Ahead

**Plan a day out that works for your body, before you leave home.**

[![Checks](https://github.com/lil-aditya/access-ahead/actions/workflows/checks.yml/badge.svg)](https://github.com/lil-aditya/access-ahead/actions/workflows/checks.yml)

Access Ahead is an open agentic website for disabled people and their companions. You tell
it what you need once: a 68 cm powered wheelchair, a Changing Places toilet, captions,
somewhere quiet. It asks each venue's *own* agentic website for its measured access facts
for the day, and the town's streets service for its kerbs, slopes, widths and roadworks.
Then it checks every venue, and every journey between them, against your needs **in code,
on your device**. Nobody learns anything about you: each site is only asked "Access facts
for 2026-12-19, please." or "Street network for 2026-12-19, please."

Then it plans the day for you: the order of your stops and when to arrive at each, in a quiet
time if you need quiet, at a relaxed or captioned session if there is one, with the journeys
at your pace, a rest between stops, and the longest you would be without the toilet you need.
It plans for **everyone coming**: a wheelchair user, a Deaf friend and an autistic child each
keep their own needs, and the day has to work for all of them. And it is not limited to the
venues it knows: **any venue on the web that publishes its facts with the kit can join your day
by its address.**

### At a glance

- **Seven agentic websites on seven origins:** the planner, three venues, the town's streets
  service, a library the planner does not list, and a Builder for venue owners.
- **Your needs never leave your browser, and you can check.** Every other site is sent a date,
  nothing more, and the planner's "What left this device" panel lists every request it sent,
  with exactly what was in it and its own check of the record.
- **Code decides, not the model:** every verdict, route and time comes from the open
  Access Statement kit, with the measured reason. "Not known" comes with the question to ask.
- **Not just a demo town:** any town already on OpenStreetMap can publish its streets in the
  kit's format, from the map's own slopes, widths, kerbs, steps and benches, with a list of
  what to survey next; routes run on a real town centre's thousands of paths in milliseconds.
- **Checked on every push:** 116 unit tests, 94 checks in a real browser, zero
  accessibility findings (axe-core, WCAG 2.2 A and AA, plus 320 px reflow and High Contrast),
  and the challenge's own conformance check on all seven sites.

### Try it in a minute

1. Open **[Access Ahead](https://access-ahead.pages.dev/)** and press **Show me an example
   day**. No AI key, no sign-up: the verdicts, the routes, the best days and the planned times
   fill in at once.
2. Under **Who's coming**, add someone and tick what they need. Every card now says how it
   works for each of you.
3. Under **Add a venue by its address**, add `https://wrenmouth-library.pages.dev`, a venue the
   planner has never heard of.
4. With a key (⚙ AI model settings, then Connect with Otari or OpenRouter), say: *"I use a
   powered wheelchair, 68 cm wide, and need a Changing Places toilet. My son Sam needs
   somewhere quiet. Plan this Saturday: lunch at Saltgrass at 12:30, the museum at 14:00 and
   the 19:30 show at Gull Street."* Watch the consent cards: each site is sent only a date.
5. On **[Wrenmouth Streets](https://wrenmouth-streets.pages.dev/#import)**, under **Publish your
   own town's streets**, press **Try a sample export**, or load your own town's `.osm` file from
   openstreetmap.org: the page makes it a street network, says what to survey next, and
   routes on it.

It ships with the **Access Statement kit**, an open, reusable format and set of modules
that lets any venue publish measured, dated access facts that people and every agent on
the open agentic web can read ([`access-kit/`](access-kit/README.md)). The kit comes with
the **Access Statement Builder**, an agentic website where a venue owner measures, fills
in (or just describes their venue to its assistant) and downloads their statement in an
afternoon.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) on the
[open agentic web specification](https://github.com/cognizant-ai-labs/agentic-web)
(MVP Profile 0.3).

**Contents:** [What it looks like](#what-it-looks-like) · [The problem](#the-problem) ·
[How it works](#how-it-works) · [What's in this repository](#whats-in-this-repository) ·
[Conformance](#conformance-to-the-open-agentic-web-specification) ·
[Run it locally](#run-it-locally) · [Tests](#tests) · [Hosting](#hosting) ·
[Limits, honestly](#limits-honestly) · [Credits](#credits-and-licenses)

## What it looks like

| | |
| --- | --- |
| ![The planner's opening: needs stay on your device, venues and streets publish facts, code checks the match](docs/screenshots/gallery-hero.png) | ![Saltgrass Café's card for a 68 cm powered wheelchair user: no Changing Places toilet, with the nearest one named, and the questions to ask](docs/screenshots/gallery-cafe-verdict.png) |
| **Access Ahead**, the planner. Your needs never leave the page. | Each venue's own facts, checked against your needs, with the reason for every verdict. |
| ![The route panel: a map of Wrenmouth with the day's route, a street closed for resurfacing, and the suggestion to take the bus](docs/screenshots/gallery-route.png) | ![Find days that work: the next four weeks worked out on the device, with the best days first](docs/screenshots/gallery-days.png) |
| The journeys between stops, from the town's measured streets and that day's works. | **Find days that work**: four weeks worked out on your device, sending nothing. |
| ![Plan the times for me: the museum at 09:00 in its quiet morning, the café at lunch, the relaxed 14:30 performance, with the journeys between them and a warning that one journey has no usable way that day](docs/screenshots/gallery-times.png) | ![Wrenmouth Library, a venue the planner does not list, added by its address and checked like the others](docs/screenshots/gallery-added.png) |
| **Plan the times for me**: the order and times worked out on your device, with a reason for each. | **Add a venue by its address**: any venue that publishes the kit's facts can join your day. |
| ![Step by step directions for two journeys: each street with its length, surface, slope and seats](docs/screenshots/gallery-steps.png) | ![The Builder's Through your visitors' eyes panel: eight kinds of visitor, each with a result and the reason, and the questions to measure next](docs/screenshots/gallery-eyes.png) |
| **Step by step**: every journey as directions you can follow or have read aloud. | **Through your visitors' eyes**: a venue owner sees who their statement works for, and what to measure next. |
| ![Wrenmouth Streets' map of measured streets, steps and bus stops](docs/screenshots/gallery-streets.png) | ![The Access Statement Builder with its example venue and completeness score](docs/screenshots/gallery-builder.png) |
| **Wrenmouth Streets**, the town's streets service. | **The Access Statement Builder**, for venue owners. |
| ![Publish your own town's streets: a sample OpenStreetMap export read on the device, with what the map gives and what to survey next](docs/screenshots/gallery-import.png) | ![The imported town on a map, and a manual wheelchair's route on it, turn by turn, kept off the steps and a raised kerb](docs/screenshots/gallery-import-route.png) |
| **Publish your own town's streets**: an OpenStreetMap export becomes a street network, with what to survey next. | Routes on the imported town, **turn by turn**: off the uncounted steps, round the raised kerb. |

## The problem

"Wheelchair accessible: yes" tells a wheelchair user almost nothing. What they need is the
width of the narrowest door, whether the lift is working *on Saturday*, and whether the
accessible toilet has room to transfer. A Deaf visitor needs to know whether tonight's
performance is signed or captioned. Someone who needs a Changing Places toilet needs to
know where the nearest one is, and whether it is still open after the evening show.

And the venues are only half of it. A day out also fails between venues: a raised kerb, a
steep hill, cobbles, a pavement narrowed by roadworks this week.

Today, finding out means phoning each venue, often telling a stranger about your body, and
trusting an answer nobody wrote down. Agents could do the calling, but a central platform
that collects everyone's disability details is the last thing anyone needs.

## How it works

![How Access Ahead works: the visitor's browser holds everyone's needs and runs both agents on the visitor's own key; the scout sends only a date to five other agentic websites, each answering with measured, dated facts; code on the page checks each venue per person, every journey at the group's pace, and plans the day's times](docs/screenshots/gallery-architecture.png)

```text
 Your browser, on Access Ahead                        Each venue's own website
 ┌──────────────────────────────────────────┐         ┌───────────────────────────────┐
 │ Your needs (form or chat): stay here     │  date   │ access statement: measured,   │
 │                                          │ ──────► │ dated, with notices           │
 │ Planner agent → scout agent ──card──►    │ ◄────── │ get_access_facts (shared read)│
 │ each partner's network, run here on YOUR │  facts  └───────────────────────────────┘
 │ model and key                            │         The town's streets service
 │                                          │  date   ┌───────────────────────────────┐
 │ Facts arrive from the partners' own code │ ──────► │ street network: kerbs, slopes,│
 │ AccessMatch (code): each venue           │ ◄────── │ widths, surfaces, dated works │
 │ AccessRoute (code): each journey between │ streets │ get_street_network (shared)   │
 │ → works / with care / doesn't work /     │         └───────────────────────────────┘
 │   not known, with reasons and questions  │
 └──────────────────────────────────────────┘
```

1. **Your needs stay here.** In the page and, if you choose, this site's own storage. Add
   **who's coming** and each person keeps their own needs: every verdict, route, day and time
   is then for the whole group (the kit's `AccessMatch.combine`), each card says how it works
   for each of you, and each check says who it is for. A route must suit everyone, at the
   slowest member's pace. Tell the assistant "my son Sam needs somewhere quiet" and it adds Sam.
   Needs go as far as the side of the accessible toilet you move onto it from, since many
   accessible toilets have room for a wheelchair on one side only.
2. **Venues publish facts.** Café, museum and theatre are each a separate agentic website
   on its own origin. Each publishes its access statement through a shared
   `get_access_facts` read in its action bridge: door widths, floors, lift status on the
   date, toilets, hearing loop, quiet times, sessions with their access features, and
   temporary notices. Each venue's own access page, from the same kit, also says who it works
   for that day: eight common kinds of visitor, each described by need.
3. **Code checks the match.** The planner page receives each venue's facts straight from
   the venue's own code, as the runtime delivers them. No model ever retypes a
   measurement, so no model can invent one. The kit's matching engine gives one verdict
   per need, with the measured reason and the question to ask for anything not known.
4. **The journeys too, step by step.** Wrenmouth Streets, the town's own agentic website, publishes its
   street network for the date: every path's length, gradient, width, surface, kerbs and
   steps, and that day's works. The planner finds, in code, the best route this visitor
   can use between each pair of stops, judging each street for the way you go along it: a
   manual wheelchair goes round by Ropewalk to climb to the theatre, and can come back down
   steep Gull Street, slowly. If you can go only so far without sitting down, the route
   reaches a bench, a bus shelter or a venue at least that often, and says where to rest.
   It names any detour ("210 m longer, because Harbour
   Road east is narrowed to 70 cm this week"), offers a gentler way round a steep hill, and
   when there is no usable route, suggests a bus stop near each end that the visitor can
   reach. Each journey also comes as steps to follow, with which way to set off and turn,
   worked out from the map: "Then bear right along Ropewalk for 320 m to Gull Street, halfway
   up: smooth, gently uphill (3%), with seats." The town never learns who is asking or what
   they need.

   **Any mapped town can publish its streets.** Wrenmouth is surveyed by hand, but most towns
   are on OpenStreetMap, which often records slopes and which way they climb, widths,
   surfaces, kerbs at crossings, steps (counted or not), stiles, benches and bus stops. The
   kit's `AccessOsm` turns an export into a street network in the same format, on the device,
   and reports what the map does not say yet ("Check the kerbs at 40 crossings"), so a council
   knows what to survey. Wrenmouth Streets has it as **Publish your own town's streets**, with
   a sample export, and the kit has it as a command-line tool. The route search keeps its
   labels in a binary heap and each place's paths in an index, so a 3,600-place town routes
   corner to corner, with rests, in well under a second, finding exactly the routes the plain
   search found.
5. **When can I go?** "Find days that work" reads each site's whole published statement
   or survey once, sending nothing at all, not even a date. Then it checks the next four
   weeks on your device: every venue and every journey for each day. It ranks the days by
   what gets in the way, shows problems that every listed day shares once, and fills the
   plan for the day you pick.
6. **Plan the times for me.** One button works out the order of the stops and when to arrive
   at each, from the venues' hours and performances and the journeys at your pace. It puts a
   visit in a quiet time when you need quiet, picks a relaxed, captioned or signed session when
   you need one, gets you to a performance 15 minutes early, puts the café at lunch, avoids a
   journey that does not work when another order is possible, keeps any time you set, and
   keeps the day inside the hours you can be out, leaving out as few stops as it must, each
   with why. If you need a Changing Places or an accessible toilet, it spreads the stops that
   have one through the day and tells you the longest time without one, and the nearest one to
   every other stop. Every time comes with its reason. It is the kit's `AccessSchedule`, run on your
   device; the assistant gets the same as `website_plan_times` and is told never to work out
   times itself.
7. **Any venue can join.** Paste a venue's address into "Add a venue by its address". If its
   site shares `get_access_facts`, as every site built with the kit does, it gets a card like
   the others: checked against your needs, routed on the town's streets, planned into your
   times, and asked with the others from then on. Wrenmouth Library is the demo: the planner
   does not list it, and its own page has a link that fills in its address for you.
8. **Take it with you, or hear it.** "Your day in plain words" gives the plan in short
   sentences, and "Read my day aloud" speaks them with a voice installed on your device only,
   so the words go to no speech service. "Add to calendar" saves the day as an `.ics` file. Each stop is
   an event with its verdict, what does not work, the questions to ask and the route in
   from the previous stop, step by step. "Print my day" gives a clean sheet to carry. Both are made on
   your device.
9. **Plan it together.** "Copy a link to this day" puts the date and the stops' times in the
   address, and never the needs. A companion or carer who opens it adds their own needs and
   checks the same day; opening a link contacts no one.
10. **You stay in charge of anything binding.** Gull Street Playhouse shares one write with
   the planner: an access-seat request. It opens in the theatre's own window, where you type
    your name and email. The planner only gets the reference back.

It works **with no AI key too**: set a time on each venue's card, press "Ask all four
sites", and the page calls each site's bridge directly, sending only the date.

## What's in this repository

| Path | What it is |
| --- | --- |
| [`sites/planner/`](sites/planner/) | **Access Ahead**, the planner (network `access_ahead`). Calls the three venues. With its own [accessibility statement](sites/planner/accessibility.html) and [privacy notice](sites/planner/privacy.html), in plain words. |
| [`sites/cafe/`](sites/cafe/) | **Saltgrass Café**, a venue site (network `saltgrass_cafe`). |
| [`sites/museum/`](sites/museum/) | **Wrenmouth Sea Museum**, a venue site (network `wrenmouth_sea_museum`), with a lift repair notice. |
| [`sites/theatre/`](sites/theatre/) | **Gull Street Playhouse**, a venue site (network `gull_street_playhouse`) with performances, wheelchair spaces and a shared access-request write. |
| [`sites/streets/`](sites/streets/) | **Wrenmouth Streets**, the town's step-free streets service (network `wrenmouth_streets`): map, dated works, a route checker and the measured street network, and **Publish your own town's streets**, which turns another town's OpenStreetMap export into a network on the device. |
| [`sites/library/`](sites/library/) | **Wrenmouth Library**, a venue site (network `wrenmouth_library`) that Access Ahead does **not** list. Built only from the kit, it joins a visitor's day when they add it by its address. |
| [`sites/builder/`](sites/builder/) | **The Access Statement Builder** (network `statement_builder`), for venue owners: measuring tips, a completeness score against the questions visitors ask most, the statement through eight kinds of visitor's eyes with what to measure next, a live preview, import and download; its assistant fills the form from the owner's own words. Shares `check_statement` and `get_measuring_tips` with every site. |
| [`access-kit/`](access-kit/) | **The Access Statement kit**: schemas, facts engine, matching engine, street routing engine, OpenStreetMap importer, day scheduler, SVG map, actions, access guide. Reusable by any venue, town or planner. |
| [`tools/`](tools/) | Sync, origin switching, build, a local server that applies `_headers` like a static host, the headless-Chrome checks, and a runner for the challenge's own conformance check. |
| [`tests/`](tests/) | Node tests for the planner's day logic and the theatre's booking rules. |
| [`vendor/agentify-website/`](vendor/agentify-website/) | The agentify-website skill from cognizant-ai-labs/agentic-web (Apache-2.0), unmodified: browser runtime and build scripts. |
| [`docs/`](docs/) | Submission text, video script, hosting guide, screenshots. |

The venues, the council and the town of Wrenmouth are fictional, and each site says so.

## Conformance to the open agentic web specification

Each of the seven sites is a complete open agentic website:

| Requirement | Where |
| --- | --- |
| Public `.json` file describing the agent network | `<site>/<network>.network.json`, built from `<network>.hocon` (Neuro SAN HOCON data model) by the skill's `build_network.mjs`, and `agent-manifest.json` (`name`, `front_man`, `hocon`, router, peer policy, actions). Served with `Access-Control-Allow-Origin: *` (see each `_headers`). |
| Runtime that runs the network in the browser | `<site>/runtime/`, the skill's runtime copied unchanged (`tools/sync.mjs`), booted by `site.js`. No server-side agent code. |
| Interface for users and agents | Each site's chat section; venue networks are called by the planner; every site has an action bridge other sites load. |
| Interface to configure LLM and keys (BYOK) | ⚙ AI model settings on every site: Otari, OpenRouter, any OpenAI-compatible provider. The key stays in the visitor's browser and goes only to their router. |
| The network interacts with the website | `website_*` tools from each site's `site-actions.js`: the planner's needs form and day plan, the theatre's access-request form, every venue's facts, the streets service's network and route check. |
| Calls, and is called by, other agentic websites | The planner's internal scout agent calls four networks on four other origins, after a consent card each. Each venue's and the streets service's bridge shares reads with every site; the theatre shares a write with the planner. The planner shares `list_access_venues`. |

The [spec's MVP interoperability checks (§6)](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md#6-mvp-interoperability-checks)
that `tools/e2e/agent-check.mjs` demonstrates in a real browser: a two-agent network whose
front agent calls an internal agent and grounded local site actions; after approval, an exact named network loaded from a second
origin and run in the caller's browser; the user's key never reaching the second site;
and the second site never seeing anything about the visitor. Privacy here goes beyond
`sly_data` filtering: the needs never enter any message to a venue at all.

The planner's network has two agents. `access_ahead_planner` talks to the visitor, records
the needs, sets the day and reads the page's verdicts. `access_ahead_scout`, an internal
agent, is the only one that may contact other sites: it gets only the date from the front
agent, never the chat or the needs, and cannot change the plan.

All seven sites pass the challenge's own conformance check (Stage 1), which opens each page
in headless Chrome and drives it with a scripted model:

```shell
git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web ../agentic-web
node tools/serve.mjs &
node tools/conformance.mjs --checker ../agentic-web            # or --env production once hosted
```

## Run it locally

Needs Node.js 22 or newer. No packages to install.

```shell
node tools/origins.mjs --env local   # point every site at its local origin
node tools/sync.mjs                  # copy runtime/ and kit/ into every site
node tools/build-all.mjs             # build every network with the skill's build script
node tools/serve.mjs                 # serve all seven sites with their hosted headers
```

Then open:

| Site | Address |
| --- | --- |
| Access Ahead | http://127.0.0.1:8090/ |
| Saltgrass Café | http://localhost:8091/ |
| Wrenmouth Sea Museum | http://localhost:8092/ |
| Gull Street Playhouse | http://localhost:8093/ |
| Wrenmouth Streets | http://localhost:8094/ |
| Access Statement Builder | http://localhost:8095/ |
| Wrenmouth Library | http://localhost:8096/ |

Try the no-key path first: press **Show me an example day**, or fill in a few needs, press
**Ask all four sites** and **Plan the times for me**. Add someone under **Who's coming**, then
add `localhost:8096` under **Add a venue by its address**. For the
assistant, open **⚙ AI model settings**, then **Connect with Otari** or **Connect with
OpenRouter**, or paste a key. The default model is `alibaba/qwen3.8-flash` on hosted Otari.
On loopback addresses the runtime also keeps the key in a cookie other local pages can read,
so use a key with a low spending limit, and delete the setup afterwards.

Try: *"I use a powered wheelchair, 68 cm wide, and need a Changing Places toilet. Plan this
Saturday: lunch at Saltgrass at 12:30, the museum at 14:00 and the 19:30 show at Gull
Street."* Then: *"Book a wheelchair space and a companion seat for the 19:30 show."*

## Tests

```shell
node --test "tests/*.test.mjs" "access-kit/tests/*.test.mjs"   # 116 unit tests
node tools/build-all.mjs --check                                 # the skill's checks, all seven sites
node tools/serve.mjs &                                           # then, in headless Chrome:
node tools/e2e/smoke.mjs          # every page loads under its CSP with no console errors
node tools/e2e/manual-check.mjs   # no-key path: the example day, bridge reads, verdicts, routes, days that work, times, the scheduler and its toilets, calendar, print, share links, adding a venue, a group, steps and plain words, a venue's Who it works for, keyboard focus, what left the device, the toilet's transfer side, a town imported from OpenStreetMap (52 checks)
node tools/e2e/builder-check.mjs  # the Builder: example, filling fields, the visitors' view, refusals, rows, export and import, its bridge (9 checks)
node tools/e2e/mobile.mjs         # every site at 320 px (WCAG reflow), the planner and the streets import at their busiest, with nothing wider than the screen
node tools/e2e/a11y.mjs           # axe-core, WCAG 2.2 A and AA: every site and the planner's and the streets site's busiest states
# stop the server, then:
node tools/e2e/agent-check.mjs    # agent path with a scripted model router (33 checks)
```

Every push runs all of these, and the challenge's conformance check, on GitHub Actions
([`.github/workflows/checks.yml`](.github/workflows/checks.yml)), with no secrets.

`agent-check.mjs` drives the real runtime with a scripted, OpenAI-compatible router, so it
needs no key and calls no model. It checks that:

- every site gets a consent card naming it, its host and the exact request before any contact;
- only the internal scout agent can contact other sites, and it sees only the date;
- the front agent's `website_plan_times` has the page's code work out the times, keeping the
  visitor's own;
- a companion the visitor names is recorded under their name on the page, the plan is for
  the group, and the name reaches no partner and not the scout;
- each partner network runs in the planner's browser on the visitor's router and key;
- the venues' facts and the street network reach the plan from their own code, and the
  routes between the stops are worked out on the page;
- the streets network is offered only its shared read, never its page-only route check;
- no partner model or partner server ever sees the needs or the key;
- the theatre's request opens in the theatre's own window;
- the name and email typed there reach no model.

## Hosting

Each folder in `sites/` is a static site and must be on **its own origin**. On Cloudflare
Pages it is one command after signing in once:

```shell
npx --yes wrangler login
node tools/deploy.mjs            # or --dry-run to see every step first
```

`tools/deploy.mjs` creates the seven projects, reads back their addresses, rebuilds every
site for them, runs the build checks and tests, uploads each folder, and checks each live
site the way another agentic website would. Other hosts: see
[`docs/hosting.md`](docs/hosting.md). To get listed: [`docs/listing.md`](docs/listing.md).

## Limits, honestly

- The venues are fictional, and their "booked" wheelchair spaces are seeded. A real venue's
  bridge would read its own booking system.
- Wrenmouth's streets are a small made-up network of 15 places and 19 paths. The routing
  engine works on any network in the same format, and a real town can start from its
  OpenStreetMap data. The map is only as good as its mappers: where it does not say, the
  importer says "not known" rather than guess, except that a path with no kerb on it is taken
  to have none, and a lowered or raised kerb with no height counts as 2 or 10 cm, with a note.
  Kerbs are read from kerb nodes and crossing ways, not from a crossing drawn only as a point
  on a road. An area must be under 10 km across.
- The theatre keeps access requests in its own site storage; a real box office would
  receive them on its server.
- Write actions on the planner (`update_needs`, `set_day`, `plan_times`, `clear_plan`) run without a
  dialog, as the skill's runtime does for `write` effects. They only change what the
  visitor sees on the page and can change back there. The one binding action, the seat
  request, is confirmed in the theatre's own window.
- A venue added by its address is read by the page, not by the assistant's scout, whose
  partners are fixed in its network file. To reach any venue's bridge, the planner's CSP
  allows frames from any https origin. What comes back passes the kit's `AccessFacts.sanitize`
  and is shown as text, as every venue's facts are.
- The scheduler's visit lengths come from each statement's `visitMinutes`, or a usual length
  for the kind of venue, and it says when it assumed one.
- A route assumes you can rest at any venue, at any place the survey marks with seats, and
  halfway along a path with seats. A slope the survey gives no direction for is judged as a
  climb both ways, and going down is allowed up to 1.5 times the steepest you can climb.
- Step-by-step directions are only as good as the town's survey. Turns come from the map's
  coordinates and each path's shape; a survey drawn roughly, as Wrenmouth's schematic map is,
  gives turns as rough as its drawing.
- "Who it works for" and "Through your visitors' eyes" check eight common kinds of visitor,
  each by core needs. They are a quick guide, not a verdict on any one person: everyone's
  needs differ, and the planner checks each visitor's own.
- "Read my day aloud" needs a voice installed on the device; without one it shows the words
  and says so, rather than sending them to an online voice.
- The facts observer wraps the runtime's action registry (`engine.actions.execute`) from
  `site.js`. It reads receipts and never changes them, but it depends on that runtime
  interface.
- Access Ahead gives information, not a promise. Every card links to the venue's own guide.

## Credits and licenses

- Access Ahead and the Access Statement kit: Apache License 2.0 ([`LICENSE`](LICENSE)).
- Browser runtime and build scripts: the agentify-website skill from
  [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), itself
  based on [nsdeploy](https://github.com/cognizant-ai-lab/nsdeploy), Apache License 2.0
  ([`vendor/agentify-website/`](vendor/agentify-website/NOTICE.md)). The headless-Chrome
  helpers in `tools/e2e/vendor/` come from the same repository.
- The kit's importer reads [OpenStreetMap](https://www.openstreetmap.org/copyright) data, which
  is © OpenStreetMap contributors under the Open Database Licence; a network made from it says
  so. The sample export in `access-kit/examples/` is hand-written and fictional, not
  OpenStreetMap data.
- The accessibility audit downloads [axe-core](https://github.com/dequelabs/axe-core)
  (Deque Systems, Mozilla Public License 2.0) when it runs; it is not part of this
  repository.
- Fonts: Atkinson Hyperlegible (Braille Institute), Fredoka and Nunito, all under the SIL
  Open Font License (licenses next to each font file).
