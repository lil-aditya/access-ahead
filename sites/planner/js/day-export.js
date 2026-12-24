// Take the day away: a calendar file (iCalendar, RFC 5545) with one event per checked
// stop, carrying its verdict, what does not work, the questions to ask, notices, any
// access request and the route in from the previous stop. Built from the same plan state
// the assistant reads, on this device; nothing is sent anywhere.
import { AccessFacts } from "../kit/access-facts.js";

export class DayExport {
  /**
   * How long a visit lasts when only its start is known, in minutes.
   */
  static DEFAULT_MINUTES = 90;

  /**
   * Escape text for an iCalendar property value.
   *
   * :param text: Any text.
   * :return: The escaped text.
   */
  static escape(text) {
    return String(text ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  /**
   * Fold a content line at 75 octets, as RFC 5545 asks: each continuation starts with a space.
   *
   * :param line: One unfolded line.
   * :return: The folded line, with CRLF line breaks.
   */
  static fold(line) {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) {
      return line;
    }
    const parts = [];
    let current = "";
    let size = 0;
    for (const char of line) {
      const length = new TextEncoder().encode(char).length;
      const limit = parts.length ? 74 : 75;
      if (size + length > limit) {
        parts.push(current);
        current = "";
        size = 0;
      }
      current += char;
      size += length;
    }
    parts.push(current);
    return parts.join("\r\n ");
  }

  /**
   * "2026-12-19" and "12:30" as an iCalendar local date-time, or a date alone.
   */
  static stamp(date, time) {
    const day = date.replace(/-/g, "");
    return time ? `${day}T${time.replace(":", "")}00` : day;
  }

  /**
   * Add minutes to a time, staying within the day.
   */
  static addMinutes(time, minutes) {
    const [h, m] = time.split(":").map(Number);
    const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  /**
   * Build the calendar for a plan.
   *
   * :param state: The plan state, as PlannerPage.getState() gives it.
   * :param now: The time the file is made, for DTSTAMP.
   * :return: The calendar text, or null when no stop has been checked yet.
   */
  static ics(state, now = new Date()) {
    const stops = state.venues.filter(v => v.overall);
    if (!stops.length) {
      return null;
    }
    const legs = Array.isArray(state.route?.legs) ? state.route.legs : [];
    const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Access Ahead//Day plan//EN", "CALSCALE:GREGORIAN",
      `X-WR-CALNAME:${DayExport.escape(`Access Ahead: ${state.dateText}`)}`,
    ];
    for (const stop of stops) {
      const session = stop.time && (stop.sessions || []).find(s => s.time === stop.time);
      const end = stop.time ? (session?.end || DayExport.addMinutes(stop.time, DayExport.DEFAULT_MINUTES)) : null;
      const description = [`Access Ahead checked this against your needs on this device: ${stop.overall}.`];
      for (const check of (stop.checks || []).filter(c => c.verdict !== "Works")) {
        description.push(`${check.verdict}: ${check.label}. ${check.detail}`);
      }
      for (const notice of stop.notices || []) {
        description.push(`Notice: ${notice}`);
      }
      if (stop.questions?.length) {
        description.push(`Ask them: ${stop.questions.join(" ")}`);
      }
      const legIn = legs.find(l => l.to === stop.name);
      if (legIn) {
        description.push(`Getting here from ${legIn.from}: ${legIn.verdict}. ${legIn.detail}${legIn.warnings?.length ? ` ${legIn.warnings.join(". ")}.` : ""}${legIn.gentler ? ` ${legIn.gentler}` : ""}${legIn.bus ? ` ${legIn.bus}` : ""}`);
        if (legIn.steps?.length) {
          description.push(`Step by step: ${legIn.steps.join(" ")}`);
        }
      }
      for (const request of stop.requests || []) {
        description.push(`Access request ${request.reference}: ${request.summary}`);
      }
      description.push(`Full access guide: ${stop.page}#access`);
      lines.push(
        "BEGIN:VEVENT",
        `UID:${state.date}-${stop.id}@access-ahead`,
        `DTSTAMP:${dtstamp}`,
        stop.time ? `DTSTART:${DayExport.stamp(state.date, stop.time)}` : `DTSTART;VALUE=DATE:${DayExport.stamp(state.date)}`,
        // An all-day event ends, exclusively, on the next day.
        stop.time ? `DTEND:${DayExport.stamp(state.date, end)}` : `DTEND;VALUE=DATE:${DayExport.stamp(AccessFacts.addDays(state.date, 1))}`,
        `SUMMARY:${DayExport.escape(`${stop.name}: ${stop.overall}`)}`,
        ...(stop.address ? [`LOCATION:${DayExport.escape(stop.address)}`] : []),
        `DESCRIPTION:${DayExport.escape(description.join("\n"))}`,
        `URL:${stop.page}`,
        "END:VEVENT",
      );
    }
    lines.push("END:VCALENDAR");
    return `${lines.map(DayExport.fold).join("\r\n")}\r\n`;
  }
}
