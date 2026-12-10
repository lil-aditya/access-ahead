// Access Statement kit: access-page.js
//
// Mounts a venue's access guide on its own page: a date picker, quick choices for today
// and this Saturday, and the guide for the chosen date. One call on any venue page.

import { AccessFacts } from "./access-facts.js";
import { AccessGuide } from "./access-guide.js";

/**
 * The access guide section of a venue's page.
 */
export class AccessPage {
  /**
   * Give the date of the next Saturday, or today when today is a Saturday.
   *
   * :param today: Today's ISO date.
   * :return: An ISO date.
   */
  static nextSaturday(today) {
    const day = AccessFacts.parseDate(today).getUTCDay();
    return AccessFacts.addDays(today, (6 - day + 7) % 7);
  }

  /**
   * Mount the date picker and guide in a container.
   *
   * :param container: The element to fill.
   * :param options: loadStatement, an async function giving the statement; enrich, an
   *   optional function (session, date) giving live session details; headingLevel for the
   *   guide's section headings; idPrefix for element ids.
   * :return: A promise of {show(date), input}, once the guide for today is shown.
   */
  static async mount(container, options) {
    const today = AccessFacts.todayIso();
    const prefix = options.idPrefix || "access";
    const bar = AccessGuide.el("div", "", "ag-datebar");
    const label = AccessGuide.el("label", "Show access facts for");
    label.htmlFor = `${prefix}-date`;
    const input = document.createElement("input");
    input.type = "date";
    input.id = `${prefix}-date`;
    input.min = today;
    input.max = AccessFacts.addDays(today, AccessFacts.MAX_DAYS_AHEAD);
    input.value = today;
    const quick = AccessGuide.el("div", "", "ag-quick");
    const live = AccessGuide.el("p", "", "ag-sr");
    live.setAttribute("role", "status");
    const guide = AccessGuide.el("div");
    guide.id = `${prefix}-guide`;
    const show = async date => {
      const statement = await options.loadStatement();
      const facts = AccessFacts.forDate(statement, date, {today: today, enrich: options.enrich});
      AccessGuide.render(guide, facts, {headingLevel: options.headingLevel || 3});
      input.value = date;
      live.textContent = facts.ok === false ? facts.reason : `Showing access facts for ${facts.dateText}.`;
    };
    for (const [text, date] of [["Today", today], ["This Saturday", AccessPage.nextSaturday(today)]]) {
      const button = AccessGuide.el("button", text, "ag-chip");
      button.type = "button";
      button.addEventListener("click", () => show(date));
      quick.append(button);
    }
    input.addEventListener("change", () => {
      if (AccessFacts.parseDate(input.value)) {
        show(input.value);
      }
    });
    bar.append(label, input, quick);
    container.replaceChildren(bar, live, guide);
    await show(today);
    return {show: show, input: input};
  }
}
