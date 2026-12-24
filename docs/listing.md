# Getting listed

Once the sites are hosted, two places help other builders and agents find them. Both are
public, so do this only when you are happy for the sites to be found. Replace each
`https://...pages.dev` with the real address if Cloudflare gave another one, and
`<your Devpost name>` with yours.

## 1. The Agentic Websites list (a pull request)

The list is `docs/agentic_websites.md` in
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web). Fork it,
add these rows at the end of the table, and open a pull request titled
"Add Access Ahead, the Wrenmouth sites and the Access Statement Builder".

```markdown
|https://access-ahead.pages.dev/|Access Ahead| Plan a day out that works for your body. Your access needs stay on your device; the planner asks each venue's own agentic website for its measured access facts (door widths, lift status that day, toilets, captioned or relaxed sessions) and the town's streets service for kerbs, slopes and roadworks, then checks every venue and every journey between them in code. Plans the times of the day on the device, finds the days that work in the next four weeks without sending even a date, and adds any venue that publishes the kit by its address. Ships the open Access Statement kit. Callable by peers: its bridge shares list_access_venues.| <your Devpost name> | [Link](https://access-ahead.pages.dev/access_ahead.network.json) |
|https://saltgrass-cafe.pages.dev/|Saltgrass Café (Access Ahead)| A harbour café that publishes its menu and measured, dated access facts with the Access Statement kit. Callable by peers: its bridge shares get_access_facts (one date), get_access_statement (the whole statement) and get_venue_state with every site. Fictional demo venue.| <your Devpost name> | [Link](https://saltgrass-cafe.pages.dev/saltgrass_cafe.network.json) |
|https://wrenmouth-sea-museum.pages.dev/|Wrenmouth Sea Museum (Access Ahead)| A museum with a Changing Places toilet, quiet mornings, touch and sign language tours, and a dated lift repair notice, all as measured access facts. Callable by peers: its bridge shares get_access_facts, get_access_statement and get_venue_state with every site. Fictional demo venue.| <your Devpost name> | [Link](https://wrenmouth-sea-museum.pages.dev/wrenmouth_sea_museum.network.json) |
|https://gull-street-playhouse.pages.dev/|Gull Street Playhouse (Access Ahead)| A theatre with captioned, audio-described, relaxed and signed performances and live wheelchair spaces. Callable by peers: its bridge shares get_access_facts, get_access_statement, find_performances and get_venue_state with every site, and an access-seat request with Access Ahead that the visitor completes in the theatre's own window. Fictional demo venue.| <your Devpost name> | [Link](https://gull-street-playhouse.pages.dev/gull_street_playhouse.network.json) |
|https://wrenmouth-streets.pages.dev/|Wrenmouth Streets (Access Ahead)| A town's step-free streets service: every path's measured length, gradient, width, surface, kerbs and steps, with dated works, a map and a route checker that runs in the page. Callable by peers: its bridge shares get_street_network (one date), get_street_survey (everything) and get_service_state with every site, so callers route on their own visitor's device. Fictional demo town.| <your Devpost name> | [Link](https://wrenmouth-streets.pages.dev/wrenmouth_streets.network.json) |
|https://wrenmouth-library.pages.dev/|Wrenmouth Library (Access Ahead)| A library built only from the open Access Statement kit, with computers with screen readers, a quiet study room, a relaxed storytime, a captioned history talk and a Changing Places toilet open to everyone. Access Ahead does not list it: a visitor adds it by its address. Callable by peers: its bridge shares get_access_facts, get_access_statement and get_venue_state with every site. Fictional demo venue.| <your Devpost name> | [Link](https://wrenmouth-library.pages.dev/wrenmouth_library.network.json) |
|https://access-statement-builder.pages.dev/|Access Statement Builder| For venue owners: measure and publish your venue's access facts in an afternoon. A tip for each measurement, a completeness score against the 19 questions disabled visitors ask most, a live preview of your access guide, and a download ready for any agentic website. Its assistant fills the form from your own words and never guesses a number. Callable by peers: its bridge shares check_statement and get_measuring_tips with every site.| <your Devpost name> | [Link](https://access-statement-builder.pages.dev/statement_builder.network.json) |
```

With the GitHub CLI, after editing your fork's copy of the file:

```shell
gh repo fork cognizant-ai-labs/agentic-web --clone
# add the rows to agentic-web/docs/agentic_websites.md, then:
cd agentic-web
git checkout -b add-access-ahead
git commit -am "Add Access Ahead, the Wrenmouth sites and the Access Statement Builder"
git push -u origin add-access-ahead
gh pr create --title "Add Access Ahead, the Wrenmouth sites and the Access Statement Builder" --body "Seven linked open agentic websites: a planner, five partners and a builder for venues, built with the agentify-website runtime and the open Access Statement kit."
```

## 2. The NANDA Index (optional)

Register at [nandaindex.org](https://nandaindex.org/) with:

- **Name:** Access Ahead
- **Agent URL:** `https://access-ahead.pages.dev/access_ahead`
- **Description:** Plans an accessible day out: checks venues' measured access facts and
  the journeys between them against a visitor's needs on the visitor's own device.
- **Capabilities:** accessibility, day planning, access facts, step-free routes.
