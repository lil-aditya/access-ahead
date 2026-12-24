// Access Statement kit: access-profiles.js
//
// A venue's statement, through its visitors' eyes: how the facts for a date work for common
// kinds of visitor, each described by what they need, never by a diagnosis. For venue
// owners: it shows what a statement already answers, what turns visitors away, and which
// unanswered questions leave the most kinds of visitor guessing, so the owner knows what
// to measure next.

import { AccessMatch } from "./access-match.js";

export class AccessProfiles {
  /**
   * Common kinds of visitor, each as the core needs a planner would hold for them. Each is
   * kept to what decides a visit for most such visitors, so an ordinary venue is judged
   * fairly: a hard-of-hearing visitor needs a hearing loop, not a captioned performance.
   */
  static PROFILES = [
    {id: "powered_chair", label: "Uses a powered wheelchair", needs: {mobility: "powered_wheelchair", chairWidthCm: 70, accessibleToilet: true}},
    {id: "manual_chair", label: "Uses a manual wheelchair", needs: {mobility: "manual_wheelchair", chairWidthCm: 64, accessibleToilet: true}},
    {id: "changing_places", label: "Needs a Changing Places toilet", needs: {mobility: "powered_wheelchair", chairWidthCm: 70, changingPlaces: true, companion: true}},
    {id: "walking_aid", label: "Walks with a stick, a few steps at most", needs: {mobility: "walking_aid", stairs: "few", restSeating: true}},
    {id: "hearing", label: "Hard of hearing", needs: {hearingLoop: true}},
    {id: "sign_language", label: "Deaf, uses sign language", needs: {signLanguage: true}},
    {id: "sight", label: "Blind or low vision, with a guide dog", needs: {largePrint: true, assistanceDog: true}},
    {id: "quiet", label: "Finds noise and crowds hard", needs: {quiet: true}},
  ];

  /**
   * Check a venue's facts for a date against each kind of visitor.
   *
   * :param facts: The venue's facts for the date, from AccessFacts.forDate or sanitize.
   * :return: [{id, label, overall, overallText, issues, unknown}]: issues are the checks
   *   that do not work or need care, unknown the questions it leaves open.
   */
  static views(facts) {
    return AccessProfiles.PROFILES.map(profile => {
      const result = AccessMatch.evaluate(profile.needs, facts);
      return {
        id: profile.id,
        label: profile.label,
        overall: result.overall,
        overallText: result.overallText,
        issues: result.checks.filter(c => c.verdict === "no" || c.verdict === "partial")
          .sort((a, b) => (a.verdict === "no" ? 0 : 1) - (b.verdict === "no" ? 0 : 1))
          .map(c => ({id: c.id, label: c.label, verdict: c.verdict, verdictText: c.verdictText, detail: c.detail})),
        unknown: result.checks.filter(c => c.verdict === "unknown").map(c => ({id: c.id, label: c.label, ask: c.ask})),
      };
    });
  }

  /**
   * The unanswered questions, by how many kinds of visitor each leaves guessing: the
   * owner's best next measurements, first.
   *
   * :param views: From views().
   * :return: [{id, label, ask, profiles: [labels]}], most visitors first.
   */
  static gaps(views) {
    const byCheck = new Map();
    for (const view of views) {
      for (const u of view.unknown) {
        const entry = byCheck.get(u.id) || {id: u.id, label: u.label, ask: u.ask, profiles: []};
        entry.profiles.push(view.label);
        byCheck.set(u.id, entry);
      }
    }
    return [...byCheck.values()].sort((a, b) => b.profiles.length - a.profiles.length || a.label.localeCompare(b.label));
  }

  /**
   * The views in short, for an assistant or another site: each kind of visitor's result
   * with its main reason, and the best next questions.
   *
   * :param facts: The venue's facts for a date.
   * :return: {date, visitors: [{who, result, because}], answerNext: [{question, helps}]}.
   */
  static summary(facts) {
    const views = AccessProfiles.views(facts);
    return {
      date: facts.date,
      visitors: views.map(v => ({
        who: v.label,
        result: v.overallText,
        because: v.issues[0] ? `${v.issues[0].label}: ${v.issues[0].detail}` : v.unknown[0] ? `Not known: ${v.unknown[0].label}` : null,
      })),
      answerNext: AccessProfiles.gaps(views).slice(0, 5).map(g => ({question: g.ask || g.label, helps: g.profiles.length})),
    };
  }
}
