// Access Statement kit: access-guide.js
//
// Renders a venue's access facts for one date as a readable access guide, so people and
// agents read the very same measured facts. It builds the page with createElement and
// textContent only, so it works under a strict Content-Security-Policy and Trusted Types.

import { AccessProfiles } from "./access-profiles.js";

/**
 * Renders access facts for people.
 */
export class AccessGuide {
  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text, or "" for none.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static el(tag, text = "", className = "") {
    const element = document.createElement(tag);
    if (text) {
      element.textContent = text;
    }
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make a yes, no or not-known mark with words for screen readers.
   *
   * :param value: true, false or null.
   * :return: The mark.
   */
  static mark(value) {
    const kind = value === true ? "yes" : value === false ? "no" : "unknown";
    const symbol = {yes: "✓", no: "✗", unknown: "?"}[kind];
    const words = {yes: "Yes", no: "No", unknown: "Not known"}[kind];
    const mark = AccessGuide.el("span", "", `ag-mark ag-${kind}`);
    const glyph = AccessGuide.el("span", symbol);
    glyph.setAttribute("aria-hidden", "true");
    mark.append(glyph, AccessGuide.el("span", words, "ag-sr"));
    return mark;
  }

  /**
   * Give a measured value as text, or a plain "Not measured yet".
   *
   * :param value: The value.
   * :param unit: The unit, such as "cm".
   * :return: The text.
   */
  static measure(value, unit) {
    return value === null || value === undefined ? "Not measured yet" : `${value} ${unit}`;
  }

  /**
   * Render the guide into a container, replacing what it held.
   *
   * :param container: The element to fill.
   * :param facts: Access facts for one date, from AccessFacts.forDate.
   * :param options: headingLevel for section headings (default 3); profiles: false to leave
   *   out "Who it works for", the facts checked for eight common kinds of visitor.
   */
  static render(container, facts, options = {}) {
    const level = Math.min(6, Math.max(2, options.headingLevel || 3));
    const h = `h${level}`;
    container.replaceChildren();
    container.classList.add("access-guide");
    if (facts.ok === false) {
      container.append(AccessGuide.el("p", facts.reason, "ag-error"));
      return;
    }
    container.append(AccessGuide.highlights(facts));
    if (facts.notices.length) {
      const notices = AccessGuide.el("div", "", "ag-notices");
      notices.setAttribute("role", "note");
      for (const notice of facts.notices) {
        notices.append(AccessGuide.el("p", `${notice.text.replace(/[.!]?\s*$/, ".")} Until ${notice.untilText}.`));
      }
      container.append(notices);
    }
    // On a day the venue is closed, the marks above already say so.
    if (options.profiles !== false && facts.open?.isOpen !== false) {
      container.append(AccessGuide.whoSection(h, facts));
    }
    const grid = AccessGuide.el("div", "", "ag-grid");
    grid.append(
      AccessGuide.section(h, "Getting in", [
        ["Step-free way in", AccessGuide.mark(facts.entrance.stepFree), facts.entrance.route],
        ["Highest step on that way", null, AccessGuide.measure(facts.entrance.maxStepCm, "cm")],
        ["Narrowest door", null, AccessGuide.measure(facts.entrance.doorWidthCm, "cm")],
        ["Automatic door", AccessGuide.mark(facts.entrance.automaticDoor), null, facts.entrance.automaticDoor === null],
        ["Main entrance", null, facts.entrance.main],
      ]),
      AccessGuide.section(h, "Inside", AccessGuide.floorRows(facts)),
      AccessGuide.section(h, "Toilets", [
        ["Accessible toilet", AccessGuide.mark(facts.toilets.accessible), facts.toilets.transfer],
        ["Its door", null, AccessGuide.measure(facts.toilets.doorWidthCm, "cm")],
        ["Room to transfer", null, {left: "On the toilet's left side, as you face it", right: "On the toilet's right side, as you face it", both: "On both sides"}[facts.toilets.transferSide] || "Not measured yet"],
        ["Changing Places", AccessGuide.mark(facts.toilets.changingPlaces), facts.toilets.changingPlaces === false ? facts.toilets.nearestChangingPlaces : null],
      ]),
      AccessGuide.section(h, "Hearing and seeing", [
        ["Hearing loop", AccessGuide.mark(facts.hearing.hearingLoop), facts.hearing.loopWhere],
        ["Captioned videos", AccessGuide.mark(facts.hearing.captionedMedia), null, facts.hearing.captionedMedia === null],
        ["Large print", AccessGuide.mark(facts.visual.largePrint), null, facts.visual.largePrint === null],
        ["Audio guide", AccessGuide.mark(facts.visual.audioGuide), null, facts.visual.audioGuide === null],
        ["Braille", AccessGuide.mark(facts.visual.braille), null, facts.visual.braille === null],
      ]),
      AccessGuide.section(h, "Noise and quiet", [
        ["Quiet space", AccessGuide.mark(facts.sensory.quietSpace), facts.sensory.quietWhere],
        ["How busy and loud", null, facts.sensory.noise],
        ...facts.sensory.quietTimes.map(t => [`Quiet time ${t.from}–${t.to}`, null, t.what]),
      ]),
      AccessGuide.section(h, "Help and seating", [
        ["Assistance dogs welcome", AccessGuide.mark(facts.assistance.assistanceDogs), null],
        ["Wheelchair to borrow", AccessGuide.mark(facts.assistance.wheelchairLoan), null, facts.assistance.wheelchairLoan === null],
        ["Staff", null, facts.assistance.staff],
        ["Seats to rest on", null, facts.seating.restSeating],
        ["Companion goes free", AccessGuide.mark(facts.seating.companionFree), null, facts.seating.companionFree === null],
      ]),
      AccessGuide.section(h, "Getting here", [
        ["Blue Badge parking", null, facts.travel.blueBadgeBays === null ? "Not measured yet" : `${facts.travel.blueBadgeBays} ${facts.travel.blueBadgeBays === 1 ? "bay" : "bays"}${facts.travel.bayDistanceM !== null ? `, ${facts.travel.bayDistanceM} m from the step-free entrance` : ""}`],
        ["Nearest stop", facts.travel.stop ? AccessGuide.mark(facts.travel.stop.stepFree) : null, facts.travel.stop ? `${facts.travel.stop.name}, ${facts.travel.stop.distanceM} m${facts.travel.stop.stepFree ? ", step-free route" : ""}` : "Not given"],
      ]),
    );
    if (facts.offersSessions) {
      grid.append(AccessGuide.sessionsSection(h, facts));
    }
    container.append(grid);
    const footer = AccessGuide.el("p", "", "ag-verified");
    footer.textContent = facts.verified.date
      ? `Last checked ${facts.verified.date}${facts.verified.by ? `: ${facts.verified.by}` : ""}. Facts for ${facts.dateText}.`
      : `This venue has not said when these facts were last checked. Facts for ${facts.dateText}.`;
    container.append(footer);
  }

  /**
   * Make "Who it works for": the date's facts checked for eight common kinds of visitor,
   * each described by need, as a planner would check them, with the reason for any that
   * do not work or are not known.
   *
   * :param h: The heading tag.
   * :param facts: The facts.
   * :return: The section.
   */
  static whoSection(h, facts) {
    const section = AccessGuide.el("section", "", "ag-who");
    section.append(AccessGuide.el(h, `Who it works for on ${facts.dateText}`));
    const list = AccessGuide.el("ul");
    const result = {works: "works", care: "works, with care", check: "check first", no: "doesn't work", closed: "not open that day"};
    const kind = {works: "yes", care: "care", check: "unknown", no: "no", closed: "no"};
    const symbol = {yes: "✓", care: "!", unknown: "?", no: "✗"};
    for (const view of AccessProfiles.views(facts)) {
      const li = AccessGuide.el("li");
      const mark = AccessGuide.el("span", "", `ag-mark ag-${kind[view.overall]}`);
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = symbol[kind[view.overall]];
      const text = AccessGuide.el("span");
      text.append(AccessGuide.el("strong", `${view.label}:`), ` ${result[view.overall] || view.overallText}`);
      const why = view.overall === "check" ? view.unknown[0]?.label : ["no", "care"].includes(view.overall) ? view.issues[0]?.label : null;
      if (why) {
        text.append(AccessGuide.el("span", ` (${why.toLowerCase()})`, "ag-who-why"));
      }
      li.append(mark, text);
      list.append(li);
    }
    section.append(list, AccessGuide.el("p", "Checked against this guide's facts for common needs. Everyone's needs differ: the facts below are what to go by.", "ag-who-note"));
    return section;
  }

  /**
   * Make the row of headline marks at the top of the guide.
   *
   * :param facts: The facts.
   * :return: The list element.
   */
  static highlights(facts) {
    const list = AccessGuide.el("ul", "", "ag-highlights");
    list.setAttribute("aria-label", "At a glance");
    const items = [
      ["Step-free way in", facts.entrance.stepFree],
      ["Accessible toilet", facts.toilets.accessible],
      ["Changing Places", facts.toilets.changingPlaces],
      ["Hearing loop", facts.hearing.hearingLoop],
      ["Quiet space or time", facts.sensory.quietSpace === true || facts.sensory.quietTimes.length > 0 ? true : facts.sensory.quietSpace],
      ["Assistance dogs", facts.assistance.assistanceDogs],
    ];
    for (const [label, value] of items) {
      const item = AccessGuide.el("li");
      item.append(AccessGuide.mark(value), AccessGuide.el("span", label));
      list.append(item);
    }
    return list;
  }

  /**
   * Give the rows that describe each floor and the lift.
   *
   * :param facts: The facts.
   * :return: Rows of [label, mark, text].
   */
  static floorRows(facts) {
    const rows = facts.floors.map(floor => {
      let how = floor.stepFree ? "Step-free" : floor.viaLift ? "By lift" : floor.steps ? `${floor.steps} steps, no lift` : "Not step-free";
      if (floor.viaLift && facts.lift && facts.lift.inService === false) {
        how = "Lift out of service on this date";
      }
      return [floor.name, AccessGuide.mark(floor.reachableStepFree), `${how}${floor.what ? `. ${floor.what}` : ""}${floor.note ? `. ${floor.note}` : ""}`];
    });
    if (facts.lift) {
      rows.push(["Lift", AccessGuide.mark(facts.lift.inService), `${AccessGuide.measure(facts.lift.doorWidthCm, "cm")} door${facts.lift.note ? `. ${facts.lift.note}` : ""}`]);
    }
    return rows.length ? rows : [["Floors", null, "Not described yet"]];
  }

  /**
   * Make the section that lists the sessions on the date and the next accessible ones.
   *
   * :param h: The heading tag.
   * :param facts: The facts.
   * :return: The section.
   */
  static sessionsSection(h, facts) {
    const rows = facts.sessions.map(s => [
      `${s.time}${s.end ? `–${s.end}` : ""}`,
      null,
      `${s.title}${s.featureText.length ? `: ${s.featureText.join(", ")}` : ""}${typeof s.extra?.wheelchairSpacesLeft === "number" ? `. Wheelchair spaces left: ${s.extra.wheelchairSpacesLeft} of ${s.extra.wheelchairSpaces}` : ""}`,
    ]);
    if (!rows.length) {
      rows.push(["This day", null, "No sessions on this date."]);
    }
    for (const [feature, next] of Object.entries(facts.next || {})) {
      rows.push([`Next ${feature.replace(/_/g, " ")}`, null, `${next.dateText} at ${next.time}: ${next.title}`]);
    }
    return AccessGuide.section(h, `On ${facts.dateText}`, rows);
  }

  /**
   * Make one section with a heading and a description list. Rows with neither a mark nor
   * text are left out.
   *
   * :param h: The heading tag.
   * :param title: The heading text.
   * :param rows: Rows of [label, mark element or null, text or null, skip]. A row with
   *   skip true is an optional fact the venue does not publish, such as an audio guide at
   *   a café, and is left out. Core facts, such as the toilet, always show, "Not known"
   *   included.
   * :return: The section.
   */
  static section(h, title, rows) {
    const section = AccessGuide.el("section", "", "ag-section");
    section.append(AccessGuide.el(h, title));
    const list = AccessGuide.el("dl");
    for (const [label, mark, text, skip] of rows) {
      if ((!mark && !text) || skip === true) {
        continue;
      }
      const term = AccessGuide.el("dt", label);
      const value = AccessGuide.el("dd");
      if (mark) {
        value.append(mark);
      }
      if (text) {
        value.append(AccessGuide.el("span", text, "ag-text"));
      }
      list.append(term, value);
    }
    section.append(list);
    return section;
  }
}
