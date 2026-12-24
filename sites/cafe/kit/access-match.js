// Access Statement kit: access-match.js
//
// Checks a visitor's access needs against a venue's access facts for a date, in code.
// Each need gets one verdict, "fits", "partial", "no" or "unknown", with the measured
// reason, and every "unknown" comes with the question to ask the venue. The needs never
// leave the page that runs this: venues only publish facts, and the match happens here.

/**
 * Matches access needs against access facts.
 */
export class AccessMatch {
  /**
   * How the visitor gets around.
   */
  static MOBILITY = {
    none: "No mobility aid",
    walking_aid: "Walking stick, frame or crutches",
    manual_wheelchair: "Manual wheelchair",
    powered_wheelchair: "Powered wheelchair",
    scooter: "Mobility scooter",
  };

  /**
   * Whether the visitor can use stairs.
   */
  static STAIRS = {
    yes: "Can use stairs",
    few: "Can manage a few steps",
    no: "Cannot use stairs",
  };

  /**
   * The side of the toilet a visitor moves onto it from, as they face it. Accessible
   * toilets often have room for a wheelchair beside them on one side only. "both" arises
   * when a group has members who need each side.
   */
  static TRANSFER = {
    either: "Either side",
    left: "The toilet's left side",
    right: "The toilet's right side",
    both: "Both sides of the toilet",
  };

  /**
   * The needs a visitor can switch on, with how each is described.
   */
  static FLAGS = {
    accessibleToilet: "Accessible toilet",
    changingPlaces: "Changing Places toilet (hoist and adult changing bench)",
    hearingLoop: "Hearing loop",
    captions: "Captions",
    signLanguage: "Sign language interpretation",
    audioDescription: "Audio description or audio guide",
    largePrint: "Large print",
    quiet: "Somewhere quiet, or a quiet or relaxed session",
    assistanceDog: "Assistance dog",
    restSeating: "Seats to rest on",
    companion: "Free seat for a companion",
    blueBadge: "Blue Badge parking",
  };

  /**
   * A typical wheelchair width, used when the visitor has not given theirs.
   */
  static TYPICAL_CHAIR_CM = 70;

  /**
   * Below this many centimetres of spare width, a door is called tight.
   */
  static TIGHT_MARGIN_CM = 5;

  /**
   * The readable name of each verdict.
   */
  static VERDICTS = {
    fits: "Works",
    partial: "With care",
    no: "Doesn't work",
    unknown: "Not known",
  };

  /**
   * The readable name of each overall result.
   */
  static OVERALL = {
    works: "Works for you",
    care: "Works, with care",
    check: "Check first",
    no: "Doesn't work for you",
    closed: "Not open that day",
  };

  /**
   * Give a complete, checked needs object from whatever the page or the assistant gave.
   * Unknown keys are dropped and values out of range are cut back to the range.
   *
   * :param raw: The needs as given.
   * :return: The needs, with every key present.
   */
  static normalize(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const number = (value, min, max) => {
      const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
    };
    const needs = {
      mobility: Object.hasOwn(AccessMatch.MOBILITY, r.mobility) ? r.mobility : "none",
      chairWidthCm: number(r.chairWidthCm, 40, 150),
      maxStepCm: number(r.maxStepCm, 0, 50),
      stairs: Object.hasOwn(AccessMatch.STAIRS, r.stairs) ? r.stairs : "yes",
      maxWalkM: number(r.maxWalkM, 0, 5000),
      transferSide: Object.hasOwn(AccessMatch.TRANSFER, r.transferSide) ? r.transferSide : "either",
    };
    for (const flag of Object.keys(AccessMatch.FLAGS)) {
      needs[flag] = r[flag] === true;
    }
    if (!AccessMatch.usesWheels(needs)) {
      needs.chairWidthCm = null;
    }
    return needs;
  }

  /**
   * Give the needs of a group going together: the most any of them needs, so a venue that
   * works for the group works for each of them. Every flag anyone sets is set; the widest
   * chair, the lowest step, the shortest walk and the fewest stairs count. The journeys go
   * further: AccessRoute.limits reads the members kept in "group" and takes the strictest
   * limit of each kind, and the slowest pace.
   *
   * :param list: Each member's needs.
   * :return: Normalized needs, with group: the members' normalized needs when there is more
   *   than one.
   */
  static combine(list) {
    const members = (Array.isArray(list) ? list : []).map(n => AccessMatch.normalize(n));
    if (members.length <= 1) {
      return members[0] || AccessMatch.normalize({});
    }
    const min = values => {
      const known = values.filter(v => v !== null);
      return known.length ? Math.min(...known) : null;
    };
    const wheeled = members.filter(m => AccessMatch.usesWheels(m));
    // Door widths and lifts are checked for the widest chair in the group.
    const widest = wheeled.slice().sort((a, b) => (b.chairWidthCm || AccessMatch.TYPICAL_CHAIR_CM) - (a.chairWidthCm || AccessMatch.TYPICAL_CHAIR_CM))[0];
    const combined = {
      mobility: widest ? widest.mobility : members.some(m => m.mobility === "walking_aid") ? "walking_aid" : "none",
      chairWidthCm: wheeled.length ? Math.max(...wheeled.map(m => m.chairWidthCm || 0)) || null : null,
      maxStepCm: min(members.map(m => m.maxStepCm)),
      stairs: ["no", "few", "yes"].find(level => members.some(m => m.stairs === level)),
      maxWalkM: min(members.map(m => m.maxWalkM)),
    };
    for (const flag of Object.keys(AccessMatch.FLAGS)) {
      combined[flag] = members.some(m => m[flag]);
    }
    // Members who transfer from different sides need room on both.
    const sides = new Set(members.map(m => m.transferSide).flatMap(side => (side === "both" ? ["left", "right"] : side === "either" ? [] : [side])));
    combined.transferSide = sides.size === 2 ? "both" : sides.size === 1 ? [...sides][0] : "either";
    return {...AccessMatch.normalize(combined), group: members};
  }

  /**
   * Tell whether the visitor uses a wheelchair or a scooter.
   *
   * :param needs: Normalized needs.
   * :return: True for a wheelchair or scooter.
   */
  static usesWheels(needs) {
    return ["manual_wheelchair", "powered_wheelchair", "scooter"].includes(needs.mobility);
  }

  /**
   * Give the highest step the visitor can manage, or null when steps do not matter.
   *
   * :param needs: Normalized needs.
   * :return: Centimetres, or null.
   */
  static stepTolerance(needs) {
    if (needs.maxStepCm !== null) {
      return needs.maxStepCm;
    }
    if (AccessMatch.usesWheels(needs) || needs.stairs === "no") {
      // A threshold of about 2 cm is the most most wheelchairs roll over without help.
      return 2;
    }
    return null;
  }

  /**
   * Tell whether the visitor needs a lift or a step-free route between floors.
   *
   * :param needs: Normalized needs.
   * :return: True when stairs are not an option.
   */
  static needsStepFreeFloors(needs) {
    return AccessMatch.usesWheels(needs) || needs.stairs === "no";
  }

  /**
   * Tell whether the visitor has set any need at all.
   *
   * :param needs: Normalized needs.
   * :return: True when nothing is set.
   */
  static isEmpty(needs) {
    return needs.mobility === "none" && needs.stairs === "yes" && needs.maxStepCm === null
      && needs.maxWalkM === null && needs.transferSide === "either" && Object.keys(AccessMatch.FLAGS).every(flag => !needs[flag]);
  }

  /**
   * Describe the needs in plain words, one line each.
   *
   * :param needs: Normalized needs.
   * :return: The lines.
   */
  static describe(needs) {
    const lines = [];
    if (needs.mobility !== "none") {
      const width = needs.chairWidthCm ? `, ${needs.chairWidthCm} cm wide` : "";
      lines.push(`${AccessMatch.MOBILITY[needs.mobility]}${width}`);
    }
    if (needs.stairs !== "yes") {
      lines.push(AccessMatch.STAIRS[needs.stairs]);
    }
    const tolerance = AccessMatch.stepTolerance(needs);
    if (tolerance !== null) {
      lines.push(tolerance === 0 ? "No steps at all" : `Steps up to ${tolerance} cm`);
    }
    if (needs.maxWalkM !== null) {
      lines.push(`Walks up to ${needs.maxWalkM} m`);
    }
    for (const [flag, label] of Object.entries(AccessMatch.FLAGS)) {
      if (needs[flag]) {
        lines.push(label);
      }
    }
    if (needs.transferSide !== "either") {
      lines.push(`Transfers onto the toilet from ${AccessMatch.TRANSFER[needs.transferSide].toLowerCase().replace("the toilet's ", "its ")}`);
    }
    return lines;
  }

  /**
   * Check needs against a venue's facts for a date.
   *
   * :param rawNeeds: The visitor's needs.
   * :param facts: The venue's facts for the date, from AccessFacts.forDate or sanitize.
   * :return: {overall, overallText, checks, questions, notices, needsEmpty}.
   */
  static evaluate(rawNeeds, facts) {
    const needs = AccessMatch.normalize(rawNeeds);
    const checks = [];
    const add = check => {
      if (check) {
        check.verdictText = AccessMatch.VERDICTS[check.verdict];
        checks.push(check);
      }
    };
    add(AccessMatch.checkOpen(facts));
    add(AccessMatch.checkEntranceSteps(needs, facts));
    add(AccessMatch.checkEntranceDoor(needs, facts));
    add(AccessMatch.checkFloors(needs, facts));
    add(AccessMatch.checkToilet(needs, facts));
    add(AccessMatch.checkTransferSide(needs, facts));
    add(AccessMatch.checkChangingPlaces(needs, facts));
    add(AccessMatch.checkHearingLoop(needs, facts));
    add(AccessMatch.checkSessionFeature(needs.captions, facts, "captions", "Captions", "captioned", "captioned session",
      facts.hearing?.captionedMedia, "Videos and screens are captioned."));
    add(AccessMatch.checkSessionFeature(needs.signLanguage, facts, "signLanguage", "Sign language", "sign_language",
      "sign-language-interpreted session", null, ""));
    add(AccessMatch.checkAudioDescription(needs, facts));
    add(AccessMatch.checkFlag(needs.largePrint, "largePrint", "Large print", facts.visual?.largePrint,
      "Large-print menus or guides are available.", "No large-print menus or guides.", "Do you have large-print menus or guides?"));
    add(AccessMatch.checkQuiet(needs, facts));
    add(AccessMatch.checkFlag(needs.assistanceDog, "assistanceDog", "Assistance dog", facts.assistance?.assistanceDogs,
      "Assistance dogs are welcome.", "Assistance dogs are not allowed.", "Are assistance dogs welcome?"));
    add(AccessMatch.checkRestSeating(needs, facts));
    add(AccessMatch.checkWheelchairSpace(needs, facts));
    add(AccessMatch.checkFlag(needs.companion, "companion", "Companion seat", facts.seating?.companionFree,
      "A companion or carer goes free.", "A companion or carer pays the full price.", "Does a companion or carer go free?"));
    add(AccessMatch.checkParking(needs, facts));
    add(AccessMatch.checkWalk(needs, facts));
    const overall = AccessMatch.overallOf(checks);
    return {
      overall: overall,
      overallText: AccessMatch.OVERALL[overall],
      needsEmpty: AccessMatch.isEmpty(needs),
      checks: checks,
      questions: checks.filter(c => c.verdict === "unknown" && c.ask).map(c => c.ask),
      notices: (facts.notices || []).map(n => n.text),
    };
  }

  /**
   * Work out the overall result from the checks.
   *
   * :param checks: The checks.
   * :return: "closed", "no", "check", "care" or "works".
   */
  static overallOf(checks) {
    const open = checks.find(c => c.id === "open");
    if (open && open.verdict === "no") {
      return "closed";
    }
    if (checks.some(c => c.verdict === "no")) {
      return "no";
    }
    if (checks.some(c => c.verdict === "unknown")) {
      return "check";
    }
    if (checks.some(c => c.verdict === "partial")) {
      return "care";
    }
    return "works";
  }

  /**
   * Make one check.
   *
   * :param id: The check's id.
   * :param label: What is checked, in a few words.
   * :param verdict: "fits", "partial", "no" or "unknown".
   * :param detail: The reason, with the measured facts.
   * :param ask: For "unknown", the question to ask the venue.
   * :return: The check.
   */
  static make(id, label, verdict, detail, ask = null) {
    return {id: id, label: label, verdict: verdict, detail: detail, ask: verdict === "unknown" ? ask : null};
  }

  /**
   * Whether the venue is open, or has a session, on the date.
   */
  static checkOpen(facts) {
    const open = facts.open || {};
    if (open.isOpen === false) {
      return AccessMatch.make("open", "Open that day", "no", open.note || `Closed on ${facts.dateText}.`);
    }
    if (facts.sessionsRequired && !(facts.sessions || []).length) {
      return AccessMatch.make("open", "Open that day", "no", `No performances on ${facts.dateText}.`);
    }
    if (open.isOpen === true) {
      return AccessMatch.make("open", "Open that day", "fits", `Open ${open.hours} on ${facts.dateText}.`);
    }
    return AccessMatch.make("open", "Open that day", "unknown", "The venue does not publish its opening hours.",
      `What are your opening hours on ${facts.dateText}?`);
  }

  static checkEntranceSteps(needs, facts) {
    const tolerance = AccessMatch.stepTolerance(needs);
    if (tolerance === null) {
      return null;
    }
    const e = facts.entrance || {};
    const label = "Getting in";
    const main = e.main ? ` ${e.main}` : "";
    if (e.maxStepCm !== null && e.maxStepCm !== undefined && e.maxStepCm > tolerance) {
      return AccessMatch.make("entrance", label, "no", `The way in has a ${e.maxStepCm} cm step; you can manage up to ${tolerance} cm.${main}`);
    }
    if (e.stepFree === true) {
      const door = e.automaticDoor ? " Automatic door." : "";
      return AccessMatch.make("entrance", label, "fits", `Step-free way in: ${e.route || "yes"}.${door}`);
    }
    if (e.maxStepCm !== null && e.maxStepCm !== undefined) {
      return AccessMatch.make("entrance", label, "fits", `The highest step on the way in is ${e.maxStepCm} cm; you can manage up to ${tolerance} cm.`);
    }
    if (e.stepFree === false) {
      return AccessMatch.make("entrance", label, "no", `No step-free way in.${e.route ? ` ${e.route}` : main}`);
    }
    return AccessMatch.make("entrance", label, "unknown", "The venue does not say whether the way in is step-free.",
      "Is there a step-free way in, and how high is the highest step on it?");
  }

  static checkEntranceDoor(needs, facts) {
    if (!AccessMatch.usesWheels(needs)) {
      return null;
    }
    const chair = needs.chairWidthCm || AccessMatch.TYPICAL_CHAIR_CM;
    const assumed = needs.chairWidthCm ? "" : ` (Assuming a ${chair} cm wide chair: add yours for an exact check.)`;
    const door = facts.entrance?.doorWidthCm;
    if (door === null || door === undefined) {
      return AccessMatch.make("door", "Door width", "unknown", "The venue does not give the door width on its step-free way in.",
        "How wide is the narrowest door on the step-free way in, in centimetres?");
    }
    return AccessMatch.widthCheck("door", "Door width", "The door", door, chair, assumed);
  }

  /**
   * Compare a measured width with the chair's width.
   */
  static widthCheck(id, label, what, width, chair, assumed) {
    if (width < chair) {
      return AccessMatch.make(id, label, "no", `${what} is ${width} cm wide; your chair is ${chair} cm.${assumed}`);
    }
    if (width < chair + AccessMatch.TIGHT_MARGIN_CM) {
      return AccessMatch.make(id, label, "partial", `${what} is ${width} cm wide: only ${width - chair} cm wider than your ${chair} cm chair.${assumed}`);
    }
    return AccessMatch.make(id, label, "fits", `${what} is ${width} cm wide; your chair is ${chair} cm.${assumed}`);
  }

  static checkFloors(needs, facts) {
    const floors = facts.floors || [];
    if (!AccessMatch.needsStepFreeFloors(needs) || !floors.length) {
      return null;
    }
    const label = "Getting around inside";
    if (floors.length === 1 && floors[0].reachableStepFree === true) {
      return AccessMatch.make("floors", label, "fits", `Everything is on one step-free level: ${floors[0].what || floors[0].name}.`);
    }
    const chair = needs.chairWidthCm || AccessMatch.TYPICAL_CHAIR_CM;
    const liftTooNarrow = AccessMatch.usesWheels(needs) && facts.lift?.doorWidthCm && facts.lift.doorWidthCm < chair;
    const reach = [];
    const blocked = [];
    const unknown = [];
    for (const floor of floors) {
      let ok = floor.reachableStepFree;
      let why = "";
      if (ok === true && floor.viaLift && liftTooNarrow) {
        ok = false;
        why = `the lift door is ${facts.lift.doorWidthCm} cm, narrower than your ${chair} cm chair`;
      } else if (ok === false && floor.viaLift && facts.lift && facts.lift.inService === false) {
        why = `${facts.lift.note || "the lift is out of service"}`;
      } else if (ok === false) {
        why = floor.steps ? `${floor.steps} steps and no lift` : "not step-free";
        if (floor.note) {
          why += ` (${floor.note})`;
        }
      }
      if (ok === true) {
        reach.push(floor.viaLift ? `${floor.name} (by lift)` : floor.name);
      } else if (ok === false) {
        blocked.push(`${floor.name}: ${why}`);
      } else {
        unknown.push(floor.name);
      }
    }
    if (unknown.length) {
      return AccessMatch.make("floors", label, "unknown", `Not known whether these can be reached without steps: ${unknown.join(", ")}.`,
        `Can ${unknown.join(" and ")} be reached without steps on ${facts.dateText}?`);
    }
    if (!blocked.length) {
      return AccessMatch.make("floors", label, "fits", `Every public area is step-free: ${reach.join(", ")}.`);
    }
    if (!reach.length) {
      return AccessMatch.make("floors", label, "no", `No public area can be reached without steps. ${blocked.join(". ")}.`);
    }
    return AccessMatch.make("floors", label, "partial", `You can reach ${reach.join(", ")}. Not without steps: ${blocked.join("; ")}.`);
  }

  static checkToilet(needs, facts) {
    if (!needs.accessibleToilet) {
      return null;
    }
    const t = facts.toilets || {};
    const label = "Accessible toilet";
    if (t.accessible === true) {
      const transfer = t.transfer ? ` ${t.transfer}.` : "";
      if (AccessMatch.usesWheels(needs) && t.doorWidthCm) {
        const chair = needs.chairWidthCm || AccessMatch.TYPICAL_CHAIR_CM;
        const assumed = needs.chairWidthCm ? "" : ` (Assuming a ${chair} cm wide chair.)`;
        const width = AccessMatch.widthCheck("toilet", label, "The accessible toilet's door", t.doorWidthCm, chair, assumed);
        width.detail += transfer;
        return width;
      }
      return AccessMatch.make("toilet", label, "fits", `There is an accessible toilet.${transfer}`);
    }
    if (t.accessible === false) {
      return AccessMatch.make("toilet", label, "no", `No accessible toilet on ${facts.dateText}.${t.transfer ? ` ${t.transfer}` : ""}`);
    }
    return AccessMatch.make("toilet", label, "unknown", "The venue does not say whether it has an accessible toilet.",
      "Do you have an accessible toilet, and how wide is its door?");
  }

  static checkTransferSide(needs, facts) {
    if (!needs.accessibleToilet || needs.transferSide === "either" || facts.toilets?.accessible === false) {
      return null;
    }
    const label = "Room to transfer";
    const has = facts.toilets?.transferSide ?? null;
    const words = {left: "left side", right: "right side", both: "both sides"};
    if (has === null) {
      return AccessMatch.make("transferSide", label, "unknown", "The venue does not say which side of the accessible toilet has room to transfer from.",
        "Which side of the accessible toilet has room for a wheelchair, as you face the toilet?");
    }
    const fits = has === "both" || has === needs.transferSide;
    return fits
      ? AccessMatch.make("transferSide", label, "fits", `There is room to transfer on the toilet's ${words[needs.transferSide]}, as you face it.`)
      : AccessMatch.make("transferSide", label, "no", `There is room to transfer only on the toilet's ${words[has]}; you need its ${words[needs.transferSide]}.`);
  }

  static checkChangingPlaces(needs, facts) {
    if (!needs.changingPlaces) {
      return null;
    }
    const t = facts.toilets || {};
    const label = "Changing Places toilet";
    if (t.changingPlaces === true) {
      return AccessMatch.make("changingPlaces", label, "fits", "There is a Changing Places toilet, with a hoist and an adult changing bench.");
    }
    if (t.changingPlaces === false) {
      const nearest = t.nearestChangingPlaces ? ` Nearest: ${t.nearestChangingPlaces}.` : "";
      return AccessMatch.make("changingPlaces", label, "no", `No Changing Places toilet here.${nearest}`);
    }
    return AccessMatch.make("changingPlaces", label, "unknown", "The venue does not say whether it has a Changing Places toilet.",
      "Do you have a Changing Places toilet, with a hoist and an adult changing bench?");
  }

  static checkHearingLoop(needs, facts) {
    if (!needs.hearingLoop) {
      return null;
    }
    const h = facts.hearing || {};
    if (h.hearingLoop === true) {
      return AccessMatch.make("hearingLoop", "Hearing loop", "fits", `Hearing loop: ${h.loopWhere || "yes"}.`);
    }
    if (h.hearingLoop === false) {
      return AccessMatch.make("hearingLoop", "Hearing loop", "no", h.loopWhere ? `No working hearing loop: ${h.loopWhere}.` : "No hearing loop.");
    }
    return AccessMatch.make("hearingLoop", "Hearing loop", "unknown", "The venue does not say whether it has a hearing loop.",
      "Is there a hearing loop, and where does it work?");
  }

  /**
   * A need met by a session with one feature on the date, such as a captioned performance.
   *
   * :param wanted: Whether the visitor needs it.
   * :param facts: The facts.
   * :param id: The check's id.
   * :param label: The check's label.
   * :param feature: The session feature, such as "captioned".
   * :param noun: The session in words, such as "captioned session".
   * :param always: A fact that meets the need at all times, such as captioned videos.
   * :param alwaysText: What to say when that fact meets it.
   */
  static checkSessionFeature(wanted, facts, id, label, feature, noun, always, alwaysText) {
    if (!wanted) {
      return null;
    }
    if (always === true) {
      return AccessMatch.make(id, label, "fits", alwaysText);
    }
    const sessions = (facts.sessions || []).filter(s => (s.features || []).includes(feature));
    if (sessions.length) {
      return AccessMatch.make(id, label, "fits", sessions.map(s => `${s.title} at ${s.time}`).join("; ") + ".");
    }
    if (facts.offersSessions) {
      const next = facts.next?.[feature];
      const later = next ? ` Next: ${next.title}, ${next.dateText} at ${next.time}.` : " None in the next 60 days.";
      return AccessMatch.make(id, label, "no", `No ${noun} on ${facts.dateText}.${later}`);
    }
    if (always === false) {
      return AccessMatch.make(id, label, "no", `No ${label.toLowerCase()} here.`);
    }
    // A venue with no sessions and no fact about it, such as a café: it does not apply.
    return null;
  }

  static checkAudioDescription(needs, facts) {
    if (!needs.audioDescription) {
      return null;
    }
    const label = "Audio description";
    if (facts.visual?.audioGuide === true) {
      return AccessMatch.make("audioDescription", label, "fits", "There is a free audio guide.");
    }
    const sessions = (facts.sessions || []).filter(s => (s.features || []).some(f => f === "audio_described" || f === "touch_tour"));
    if (sessions.length) {
      return AccessMatch.make("audioDescription", label, "fits", sessions.map(s => `${s.title} at ${s.time} (${s.featureText.join(", ")})`).join("; ") + ".");
    }
    if (facts.offersSessions) {
      const next = facts.next?.audio_described || facts.next?.touch_tour;
      const later = next ? ` Next: ${next.title}, ${next.dateText} at ${next.time}.` : "";
      return AccessMatch.make("audioDescription", label, "no", `No audio-described session on ${facts.dateText}.${later}`);
    }
    if (facts.visual?.audioGuide === false) {
      return AccessMatch.make("audioDescription", label, "no", "No audio guide or audio description.");
    }
    return null;
  }

  /**
   * A yes-or-no need checked against one yes-or-no fact.
   */
  static checkFlag(wanted, id, label, fact, yesText, noText, ask) {
    if (!wanted) {
      return null;
    }
    if (fact === true) {
      return AccessMatch.make(id, label, "fits", yesText);
    }
    if (fact === false) {
      return AccessMatch.make(id, label, "no", noText);
    }
    return AccessMatch.make(id, label, "unknown", `The venue does not say. ${ask}`, ask);
  }

  static checkQuiet(needs, facts) {
    if (!needs.quiet) {
      return null;
    }
    const s = facts.sensory || {};
    const label = "Quiet";
    const quietSessions = (facts.sessions || []).filter(x => (x.features || []).some(f => f === "relaxed" || f === "quiet"));
    if (quietSessions.length) {
      return AccessMatch.make("quiet", label, "fits", quietSessions.map(x => `${x.featureText.join(", ")}: ${x.title} at ${x.time}${x.end ? `–${x.end}` : ""}`).join("; ") + ".");
    }
    if (s.quietSpace === true) {
      const noise = s.noise ? ` ${s.noise}.` : "";
      return AccessMatch.make("quiet", label, "fits", `Quiet space: ${s.quietWhere || "yes"}.${noise}`);
    }
    const times = s.quietTimes || [];
    if (times.length) {
      const outside = s.noise ? ` Outside those hours: ${s.noise}.` : "";
      return AccessMatch.make("quiet", label, "partial", `Go at a quiet time: ${times.map(t => `${t.from}–${t.to} (${t.what})`).join("; ")}.${outside}`);
    }
    const next = facts.next?.relaxed || facts.next?.quiet;
    const later = next ? ` Next quiet or relaxed session: ${next.title}, ${next.dateText} at ${next.time}.` : "";
    if (s.quietSpace === false || facts.offersSessions) {
      return AccessMatch.make("quiet", label, "no", `No quiet space or quiet time on ${facts.dateText}.${s.noise ? ` ${s.noise}.` : ""}${later}`);
    }
    return AccessMatch.make("quiet", label, "unknown", "The venue does not say whether it has a quiet space or quiet times.",
      "Is there a quiet space, or a quieter time to visit?");
  }

  static checkRestSeating(needs, facts) {
    if (!needs.restSeating) {
      return null;
    }
    const seats = facts.seating?.restSeating;
    if (seats) {
      return AccessMatch.make("restSeating", "Seats to rest on", "fits", `${seats}.`);
    }
    return AccessMatch.make("restSeating", "Seats to rest on", "unknown", "The venue does not say where you can sit and rest.",
      "Are there seats to rest on, and how far apart are they?");
  }

  static checkWheelchairSpace(needs, facts) {
    if (!AccessMatch.usesWheels(needs)) {
      return null;
    }
    const counted = (facts.sessions || []).filter(s => typeof s.extra?.wheelchairSpacesLeft === "number");
    if (!counted.length) {
      return null;
    }
    const label = "Wheelchair space";
    const free = counted.filter(s => s.extra.wheelchairSpacesLeft > 0);
    const list = counted.map(s => `${s.time} ${s.title}: ${s.extra.wheelchairSpacesLeft} of ${s.extra.wheelchairSpaces ?? "?"} left`).join("; ");
    if (free.length) {
      return AccessMatch.make("wheelchairSpace", label, "fits", `Wheelchair spaces on ${facts.dateText}: ${list}.`);
    }
    return AccessMatch.make("wheelchairSpace", label, "no", `No wheelchair spaces left on ${facts.dateText}: ${list}.`);
  }

  static checkParking(needs, facts) {
    if (!needs.blueBadge) {
      return null;
    }
    const t = facts.travel || {};
    const label = "Blue Badge parking";
    if (t.blueBadgeBays === null || t.blueBadgeBays === undefined) {
      return AccessMatch.make("parking", label, "unknown", "The venue does not say whether it has Blue Badge parking.",
        "Do you have Blue Badge parking bays, and how far are they from the step-free entrance?");
    }
    if (t.blueBadgeBays === 0) {
      const stop = t.stop?.name ? ` Nearest stop: ${t.stop.name}, ${t.stop.distanceM} m.` : "";
      return AccessMatch.make("parking", label, "no", `No Blue Badge bays on ${facts.dateText}.${stop}`);
    }
    const distance = t.bayDistanceM;
    const where = distance !== null && distance !== undefined ? `, ${distance} m from the step-free entrance` : "";
    if (needs.maxWalkM !== null && distance !== null && distance !== undefined && distance > needs.maxWalkM) {
      return AccessMatch.make("parking", label, "partial", `${t.blueBadgeBays} Blue Badge bays${where}: further than the ${needs.maxWalkM} m you can walk.`);
    }
    return AccessMatch.make("parking", label, "fits", `${t.blueBadgeBays} Blue Badge bays${where}.`);
  }

  static checkWalk(needs, facts) {
    if (needs.maxWalkM === null || needs.blueBadge) {
      return null;
    }
    const stop = facts.travel?.stop;
    const label = "Distance from transport";
    if (!stop || stop.distanceM === null || stop.distanceM === undefined) {
      return AccessMatch.make("walk", label, "unknown", "The venue does not say how far the nearest stop is.",
        "How far is the nearest step-free bus stop or drop-off point?");
    }
    const stepFree = stop.stepFree === true ? " The route is step-free." : stop.stepFree === false ? " The route is not step-free." : "";
    if (stop.distanceM > needs.maxWalkM) {
      return AccessMatch.make("walk", label, "no", `The nearest stop, ${stop.name}, is ${stop.distanceM} m away; you can walk ${needs.maxWalkM} m.${stepFree}`);
    }
    return AccessMatch.make("walk", label, "fits", `The nearest stop, ${stop.name}, is ${stop.distanceM} m away.${stepFree}`);
  }
}
