// Small helpers the planner page and its panels share: DOM building that never parses
// HTML, busy buttons that keep keyboard focus, and numbers and results in words.

/**
 * Small DOM helpers that never parse HTML.
 */
export function el(tag, text = "", className = "") {
  const element = document.createElement(tag);
  if (text) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

export const MARKS = {fits: "✓", partial: "!", no: "✗", unknown: "?"};

/**
 * Mark a button busy, or not. A disabled button loses keyboard focus, so a busy one stays
 * enabled, says aria-disabled, and its handler ignores presses until the work is done.
 */
export function busy(button, on) {
  button.setAttribute("aria-disabled", on ? "true" : "false");
}

/**
 * A small count in words, as the buttons say it: "four", "five".
 */
export function inWords(n) {
  return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"][n] || String(n);
}

/**
 * Minutes in words: "45 min", "1 h", "2 h 10 min".
 */
export function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/**
 * An overall result with a count, in words: "1 works for you", "3 don't work for you".
 */
export function counted(count, overallText) {
  const plural = {
    "Works for you": "work for you",
    "Works, with care": "work, with care",
    "Check first": "need checking first",
    "Doesn't work for you": "don't work for you",
    "Not open that day": "aren't open that day",
  };
  return `${count} ${count === 1 ? overallText.toLowerCase() : plural[overallText] || overallText.toLowerCase()}`;
}
