// Unit tests for a statement through its visitors' eyes. Run: node --test "access-kit/tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccessFacts } from "../access-facts.js";
import { AccessProfiles } from "../access-profiles.js";

const TODAY = "2026-12-14";
const facts = statement => AccessFacts.forDate({kit: "access-statement/1", venue: {name: "Test"}, verified: {date: "2026-12-01"},
  opening: [{days: ["Sat"], from: "09:00", to: "17:00"}], ...statement}, "2026-12-19", {today: TODAY});

test("every kind of visitor gets a result, described by need", () => {
  const views = AccessProfiles.views(facts({entrance: {stepFree: true, maxStepCm: 0, doorWidthCm: 90}}));
  assert.equal(views.length, AccessProfiles.PROFILES.length);
  for (const v of views) {
    assert.ok(v.label && v.overallText, v.id);
    assert.ok(!/autis|disorder|condition|suffer/i.test(v.label), "labels name needs, not diagnoses");
  }
});

test("a narrow door turns wheelchair users away, and the unanswered questions are ranked", () => {
  const views = AccessProfiles.views(facts({
    entrance: {stepFree: true, maxStepCm: 0, doorWidthCm: 60},
    toilets: {accessible: true, changingPlaces: false},
    hearing: {hearingLoop: true},
  }));
  const chair = views.find(v => v.id === "powered_chair");
  assert.equal(chair.overall, "no");
  assert.ok(chair.issues[0].verdict === "no");
  const hearing = views.find(v => v.id === "hearing");
  assert.notEqual(hearing.overall, "no");
  const gaps = AccessProfiles.gaps(views);
  assert.ok(gaps.length > 0);
  for (let i = 1; i < gaps.length; i++) {
    assert.ok(gaps[i - 1].profiles.length >= gaps[i].profiles.length, "most visitors first");
  }
  const summary = AccessProfiles.summary(facts({entrance: {stepFree: true, maxStepCm: 0, doorWidthCm: 60}}));
  assert.equal(summary.visitors.length, AccessProfiles.PROFILES.length);
  assert.ok(summary.answerNext.every(a => a.question && a.helps >= 1));
});

test("a well-measured statement leaves fewer questions than a sparse one", () => {
  const sparse = AccessProfiles.gaps(AccessProfiles.views(facts({})));
  const full = AccessProfiles.gaps(AccessProfiles.views(facts({
    entrance: {stepFree: true, maxStepCm: 0, doorWidthCm: 110}, toilets: {accessible: true, doorWidthCm: 95, changingPlaces: true},
    hearing: {hearingLoop: true, captionedMedia: true}, sensory: {quietSpace: true}, visual: {largePrint: true, audioGuide: true},
    assistance: {assistanceDogs: true}, seating: {restSeating: "Benches", companionFree: true}, floors: [{name: "Ground", stepFree: true}],
  })));
  assert.ok(full.length < sparse.length, `${full.length} < ${sparse.length}`);
});
