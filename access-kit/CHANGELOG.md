# Changelog

The Access Statement kit follows semantic versioning. Statements in the `access-statement/1`
format and networks in the `street-network/1` format stay valid across every 1.x release:
new fields are optional, and a field a version does not know is ignored.

## 1.3.0

- Direction on slopes: a path can say which end it climbs towards (`uphillTo`), and
  `AccessRoute.assess(path, limits, towards)` judges it for the way it is walked. A slope too
  steep to climb is usable going down, up to `DOWNHILL_FACTOR` (1.5) times the climbing
  limit, with care; the way back can differ from the way there; directions say uphill or
  downhill. Without `uphillTo`, every slope is judged as a climb, as before.
- Rests on the way: for a visitor with `maxWalkM`, `AccessRoute.shortest` is now a
  resource-constrained search over (place, distance since the last rest). The route must
  reach a venue, a place with `seats` or the middle of a path with seats at least that often;
  it rests only where it must, and `leg` names each rest and adds `REST_MINUTES` for it. Only
  when no such route exists does it fall back to the best one, with the reason.
- `AccessRoute.walk(paths, from)` pairs each path of a route with the place it goes towards.
- The map judges paths both ways: usable one way only is amber.
- The side of an accessible toilet with room to transfer, as you face it:
  `toilets.transferSide` (`left`, `right` or `both`) in the statement, `transferSide` in the
  needs (`either`, `left`, `right`, or `both` for a group), a `transferSide` check in
  `AccessMatch.evaluate`, and a row in the guide.

## 1.2.0

- `street-network.schema.json`: the street network format, `street-network/1`, as a JSON
  Schema, like the statement's. The project's tests check every statement and network the
  demo sites publish against both schemas.
- `access-profiles.js`: a statement through its visitors' eyes. `AccessProfiles.views(facts)`
  checks the facts for a date against eight common kinds of visitor, each described by core
  needs, never a diagnosis; `AccessProfiles.gaps(views)` ranks the unanswered questions by
  how many of them each leaves guessing; `AccessProfiles.summary(facts)` gives both in short.
- `AccessGuide.render` says who the venue works for on a day it is open. Pass
  `{profiles: false}` to leave it out.
- `AccessRoute.directions` turns a route into steps to follow, one per street, with its
  length, surface, slope in words, narrow widths, kerbs, steps, seats, notes and works.
  `AccessRoute.leg` returns them as `steps`. `AccessRoute.slopeText` describes a slope.
- `AccessMatch.combine` gives a group's needs; `AccessRoute.limits` reads its members and
  takes the strictest limit of each kind and the slowest pace (`AccessRoute.groupLimits`).
- `AccessSchedule.plan` plans around the toilet a visitor needs, a Changing Places or an
  accessible one, and returns `toilets`: where they are, the longest time without one, and
  the nearest one each other venue names.

## 1.1.0

- `access-schedule.js`: `AccessSchedule.plan(needs, stops, travel, options)` works out the
  order of a day's stops and when to arrive at each, with the reason for every time.
- The statement's `venue.visitMinutes`: how long a visit usually takes.

## 1.0.0

- The `access-statement/1` schema; `AccessFacts` for any date, with sessions and notices;
  `AccessMatch` for one verdict per need with the measured reason and the question to ask;
  `AccessRoute` and the `street-network/1` format; `AccessMap`; `AccessActions` for a
  venue's or a town's page and action bridge; `AccessGuide` and `AccessPage` for people.
