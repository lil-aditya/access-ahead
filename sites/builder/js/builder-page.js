// The Access Statement Builder's page: a form built from the model, a completeness meter,
// a live preview of the access guide, and import and export. Everything stays in this
// browser until the owner downloads the file. Exports the page object (App.page) that the
// assistant's actions use.
import { BuilderModel } from "./builder-model.js";
import { EXAMPLE } from "./example.js";
import { AccessFacts } from "../kit/access-facts.js";
import { AccessGuide } from "../kit/access-guide.js";
import { AccessProfiles } from "../kit/access-profiles.js";

export class App {
  static page = null;
}

function el(tag, text = "", className = "") {
  const element = document.createElement(tag);
  if (text) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

const idOf = path => `f-${path.replace(/\./g, "-")}`;

export class BuilderPage {
  static KEY = "access-builder-draft";

  constructor(doc) {
    this.doc = doc;
    this.today = AccessFacts.todayIso();
    this.draft = this.load();
    this.previewDate = this.today;
  }

  load() {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(BuilderPage.KEY) || "null");
      return saved ? BuilderModel.fromStatement(saved) : BuilderModel.empty();
    } catch {
      return BuilderModel.empty();
    }
  }

  save() {
    try {
      globalThis.localStorage?.setItem(BuilderPage.KEY, JSON.stringify(BuilderModel.toStatement(this.draft)));
    } catch {
      // Storage full or blocked: the draft still lives in this page.
    }
  }

  start() {
    this.renderForm();
    const date = this.doc.querySelector("#preview-date");
    date.min = this.today;
    date.max = AccessFacts.addDays(this.today, AccessFacts.MAX_DAYS_AHEAD);
    date.value = this.today;
    date.addEventListener("change", () => {
      if (AccessFacts.parseDate(date.value)) {
        this.previewDate = date.value;
        this.refresh();
      }
    });
    this.doc.querySelector("#download-json").addEventListener("click", () => this.download());
    this.doc.querySelector("#copy-json").addEventListener("click", event => this.copy(JSON.stringify(BuilderModel.toStatement(this.draft), null, 2), event.target));
    this.doc.querySelector("#import-file").addEventListener("change", event => this.importFile(event.target.files[0]));
    this.doc.querySelector("#load-example").addEventListener("click", () => this.replace(BuilderModel.fromStatement(EXAMPLE), "The example bookshop is loaded. Change anything you like."));
    this.doc.querySelector("#start-empty").addEventListener("click", () => this.replace(BuilderModel.empty(), "The form is empty again."));
    const snippets = BuilderModel.snippets();
    this.doc.querySelector("#snippet-bridge").textContent = snippets.bridge;
    this.doc.querySelector("#snippet-page").textContent = snippets.page;
    for (const button of this.doc.querySelectorAll("[data-copy]")) {
      button.addEventListener("click", () => this.copy(this.doc.querySelector(button.dataset.copy).textContent, button));
    }
    this.refresh();
  }

  announce(text) {
    const live = this.doc.querySelector("#builder-live");
    live.textContent = "";
    setTimeout(() => {
      live.textContent = text;
    }, 50);
  }

  /**
   * Replace the whole draft, as loading the example or importing a file does.
   */
  replace(draft, message) {
    this.draft = draft;
    this.save();
    this.renderForm();
    this.refresh();
    this.announce(message);
  }

  // ----- The form -----

  renderForm() {
    const form = this.doc.querySelector("#builder-form");
    form.replaceChildren();
    for (const section of BuilderModel.SECTIONS) {
      const fieldset = el("fieldset", "", "builder-section");
      fieldset.id = `s-${section.id}`;
      fieldset.append(el("legend", section.title));
      if (section.tip) {
        fieldset.append(el("p", section.tip, "tip"));
      }
      for (const field of section.fields || []) {
        fieldset.append(this.fieldControl(field));
      }
      if (section.id === "opening") {
        fieldset.append(this.closedDatesControl());
      }
      if (section.rows) {
        fieldset.append(this.rowsControl(section.rows));
      }
      form.append(fieldset);
    }
  }

  fieldControl(field) {
    const wrap = el("div", "", "field");
    const id = idOf(field.path);
    const label = el("label", field.label + (field.unit ? ` (${field.unit})` : ""));
    label.htmlFor = id;
    let input;
    const value = BuilderModel.get(this.draft, field.path);
    if (field.type === "bool") {
      input = document.createElement("select");
      for (const [v, text] of [["", "Not measured yet"], ["yes", "Yes"], ["no", "No"]]) {
        const option = el("option", text);
        option.value = v;
        input.append(option);
      }
      input.value = value === true ? "yes" : value === false ? "no" : "";
    } else if (field.type === "choice") {
      input = document.createElement("select");
      for (const v of ["", ...field.options]) {
        const option = el("option", v || "Choose…");
        option.value = v;
        input.append(option);
      }
      input.value = value ?? "";
    } else {
      input = document.createElement("input");
      input.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
      if (field.type === "number") {
        input.min = "0";
        input.max = String(field.max ?? 100000);
        input.step = field.integer ? "1" : "any";
        input.inputMode = "decimal";
        input.placeholder = "Not measured yet";
      } else if (field.type === "text") {
        input.maxLength = 300;
      }
      input.value = value ?? "";
    }
    input.id = id;
    input.dataset.path = field.path;
    const error = el("p", "", "field-error");
    error.id = `${id}-error`;
    error.hidden = true;
    const described = [error.id];
    wrap.append(label, input);
    if (field.tip) {
      const tip = el("p", field.tip, "tip");
      tip.id = `${id}-tip`;
      described.unshift(tip.id);
      wrap.append(tip);
    }
    wrap.append(error);
    input.setAttribute("aria-describedby", described.join(" "));
    input.addEventListener("change", () => this.onField(field, input, error));
    if (input.tagName === "INPUT") {
      input.addEventListener("input", () => this.onField(field, input, error));
    }
    return wrap;
  }

  onField(field, input, error) {
    const reason = BuilderModel.set(this.draft, field.path, input.value === "" ? null : input.value);
    error.textContent = reason;
    error.hidden = !reason;
    input.setAttribute("aria-invalid", reason ? "true" : "false");
    if (!reason) {
      this.save();
      this.refresh();
    }
  }

  closedDatesControl() {
    const wrap = el("div", "", "field");
    const label = el("label", "Dates you are closed (YYYY-MM-DD, separated by commas)");
    label.htmlFor = "f-closedDates";
    const input = document.createElement("input");
    input.id = "f-closedDates";
    input.value = (this.draft.closedDates || []).join(", ");
    input.placeholder = "2026-12-25, 2026-12-26";
    input.addEventListener("input", () => {
      this.draft.closedDates = input.value.split(/[,\s]+/).filter(d => AccessFacts.parseDate(d));
      this.save();
      this.refresh();
    });
    wrap.append(label, input);
    return wrap;
  }

  // ----- Repeatable rows -----

  rowsControl(kind) {
    const box = el("div", "", "rows");
    box.id = `rows-${kind}`;
    this.renderRows(box, kind);
    return box;
  }

  renderRows(box, kind) {
    box.replaceChildren();
    const rows = this.draft[kind] || (this.draft[kind] = []);
    rows.forEach((row, i) => box.append(this.rowControl(kind, row, i, box)));
    const spec = BuilderModel.ROWS[kind];
    const add = el("button", spec.label, "secondary");
    add.type = "button";
    add.id = `add-${kind}`;
    add.disabled = rows.length >= spec.max;
    add.addEventListener("click", () => {
      rows.push(BuilderPage.newRow(kind, this.today));
      this.renderRows(box, kind);
      this.save();
      this.refresh();
      box.querySelectorAll(".row")[rows.length - 1]?.querySelector("input, select")?.focus();
    });
    box.append(add);
  }

  static newRow(kind, today) {
    return {
      opening: {days: ["Mon", "Tue", "Wed", "Thu", "Fri"], from: "09:00", to: "17:00"},
      floors: {name: "", access: "stepFree", steps: "", what: ""},
      quietTimes: {days: ["Mon"], from: "09:00", to: "10:00", what: "Quiet hour"},
      sessions: {title: "", days: ["Sat"], time: "14:00", end: "", features: []},
      notices: {from: today, to: AccessFacts.addDays(today, 7), affects: "lift", text: ""},
    }[kind];
  }

  rowControl(kind, row, index, box) {
    const group = el("fieldset", "", "row");
    const titles = {opening: "Opening hours", floors: "Floor or area", quietTimes: "Quiet time", sessions: "Session", notices: "Notice"};
    group.append(el("legend", `${titles[kind]} ${index + 1}`));
    const changed = () => {
      this.save();
      this.refresh();
    };
    const input = (labelText, key, type = "text", attrs = {}) => {
      const wrap = el("div", "", "field");
      const id = `r-${kind}-${index}-${key}`;
      const label = el("label", labelText);
      label.htmlFor = id;
      const control = document.createElement("input");
      control.id = id;
      control.type = type;
      control.value = row[key] ?? "";
      Object.assign(control, attrs);
      control.addEventListener("input", () => {
        row[key] = type === "number" && control.value !== "" ? Number(control.value) : control.value;
        changed();
      });
      wrap.append(label, control);
      return wrap;
    };
    const select = (labelText, key, options) => {
      const wrap = el("div", "", "field");
      const id = `r-${kind}-${index}-${key}`;
      const label = el("label", labelText);
      label.htmlFor = id;
      const control = document.createElement("select");
      control.id = id;
      for (const [value, text] of options) {
        const option = el("option", text);
        option.value = value;
        control.append(option);
      }
      control.value = row[key] ?? options[0][0];
      control.addEventListener("change", () => {
        row[key] = control.value;
        changed();
      });
      wrap.append(label, control);
      return wrap;
    };
    const checks = (legendText, key, options) => {
      const set = el("fieldset", "", "checks-row");
      set.append(el("legend", legendText));
      for (const [value, text] of options) {
        const label = el("label", "", "check");
        const box2 = document.createElement("input");
        box2.type = "checkbox";
        box2.checked = (row[key] || []).includes(value);
        box2.addEventListener("change", () => {
          const list = new Set(row[key] || []);
          if (box2.checked) {
            list.add(value);
          } else {
            list.delete(value);
          }
          row[key] = options.map(o => o[0]).filter(v => list.has(v));
          changed();
        });
        label.append(box2, el("span", text));
        set.append(label);
      }
      return set;
    };
    const days = BuilderModel.DAYS.map(d => [d, d]);
    if (kind === "opening") {
      group.append(checks("Days", "days", days), input("Opens", "from", "time"), input("Closes", "to", "time"));
    } else if (kind === "floors") {
      group.append(
        input("Name", "name", "text", {maxLength: 80, placeholder: "Ground floor"}),
        select("How people reach it", "access", [["stepFree", "Step-free"], ["viaLift", "By lift"], ["steps", "Only by steps"]]),
        input("Number of steps, if any", "steps", "number", {min: 0, max: 500}),
        input("What is there", "what", "text", {maxLength: 300}),
      );
    } else if (kind === "quietTimes") {
      group.append(checks("Days", "days", days), input("From", "from", "time"), input("To", "to", "time"), input("What happens", "what", "text", {maxLength: 200}));
    } else if (kind === "sessions") {
      group.append(
        input("Title", "title", "text", {maxLength: 120, placeholder: "Relaxed performance"}),
        checks("Days", "days", days),
        input("Starts", "time", "time"), input("Ends", "end", "time"),
        checks("Access features", "features", Object.entries(AccessFacts.FEATURES)),
      );
    } else if (kind === "notices") {
      group.append(
        input("From", "from", "date"), input("To", "to", "date"),
        select("What it affects", "affects", AccessFacts.AFFECTS.map(a => [a, a.replace(/_/g, " ")])),
        input("What visitors need to know", "text", "text", {maxLength: 300, placeholder: "The lift is out of service for repair"}),
      );
    }
    const remove = el("button", "Remove", "link-button");
    remove.type = "button";
    remove.addEventListener("click", () => {
      this.draft[kind].splice(index, 1);
      this.renderRows(box, kind);
      changed();
      this.doc.querySelector(`#add-${kind}`)?.focus();
    });
    group.append(remove);
    return group;
  }

  // ----- Completeness, problems and preview -----

  refresh() {
    const statement = BuilderModel.toStatement(this.draft);
    const score = AccessFacts.completeness(statement);
    const meter = this.doc.querySelector("#completeness-bar");
    meter.value = score.answered;
    meter.max = score.total;
    this.doc.querySelector("#completeness-text").textContent = `Answers ${score.answered} of the ${score.total} questions disabled visitors ask most (${score.percent}%).`;
    const missing = this.doc.querySelector("#missing-list");
    missing.replaceChildren();
    for (const m of score.missing.slice(0, 6)) {
      const li = el("li");
      const go = el("button", m.question, "link-button");
      go.type = "button";
      go.addEventListener("click", () => this.focusPath(m.path));
      li.append(go);
      missing.append(li);
    }
    this.doc.querySelector("#missing-box").hidden = !score.missing.length;
    const problems = AccessFacts.problems(statement).filter(p => !/^kit must be/.test(p));
    const list = this.doc.querySelector("#problem-list");
    list.replaceChildren(...problems.map(p => el("li", p)));
    this.doc.querySelector("#problem-box").hidden = !problems.length;
    const preview = this.doc.querySelector("#preview");
    if (!statement.venue?.name) {
      preview.replaceChildren(el("p", "Give your venue a name to see its access guide here.", "tip"));
    } else {
      AccessGuide.render(preview, AccessFacts.forDate(statement, this.previewDate, {today: this.today}), {headingLevel: 3, profiles: false});
    }
    this.renderEyes(statement);
  }

  /**
   * Show the statement through its visitors' eyes: how it works on the preview date for
   * each kind of visitor, checked as a planner such as Access Ahead checks it, and the
   * unanswered questions that leave the most of them guessing.
   *
   * :param statement: The statement as it stands.
   */
  renderEyes(statement) {
    const facts = AccessFacts.forDate(statement, this.previewDate, {today: this.today});
    const list = this.doc.querySelector("#eyes-list");
    const gapsList = this.doc.querySelector("#eyes-gaps");
    list.replaceChildren();
    gapsList.replaceChildren();
    if (facts.ok === false) {
      this.doc.querySelector("#eyes-note").textContent = facts.reason;
      this.doc.querySelector("#eyes-gaps-box").hidden = true;
      return;
    }
    const views = AccessProfiles.views(facts);
    const works = views.filter(v => v.overall === "works" || v.overall === "care").length;
    this.doc.querySelector("#eyes-note").textContent = works
      ? `On ${facts.dateText}, checked as Access Ahead would: ${works} of ${views.length} kinds of visitor can plan a visit on your facts.`
      : `On ${facts.dateText}, checked as Access Ahead would: no kind of visitor gets a clear answer yet. The questions under Measure next help the most.`;
    const short = {works: "Works", care: "With care", check: "Check first", no: "Doesn't work", closed: "Closed that day"};
    for (const v of views) {
      const li = el("li", "", `eyes-${v.overall}`);
      const head = el("p", "", "eyes-head");
      head.append(el("span", v.label), el("span", short[v.overall] || v.overallText, "eyes-result"));
      li.append(head);
      // Say what decides the result: what does not work, what is not known, or what needs care.
      const notKnown = v.unknown.length ? `Not known: ${v.unknown.map(u => u.label.toLowerCase()).join(", ")}.` : "";
      const issue = v.issues[0] ? `${v.issues[0].label}: ${v.issues[0].detail}` : "";
      const why = v.overall === "check" ? notKnown || issue : issue || notKnown;
      if (why) {
        li.append(el("p", why, "eyes-why"));
      }
      list.append(li);
    }
    const gaps = AccessProfiles.gaps(views).slice(0, 5);
    for (const g of gaps) {
      gapsList.append(el("li", `${g.ask || g.label} Leaves ${g.profiles.length} of ${views.length} kinds of visitor guessing.`));
    }
    this.doc.querySelector("#eyes-gaps-box").hidden = !gaps.length;
  }

  focusPath(path) {
    const rows = {floors: "add-floors", opening: "add-opening"};
    const target = this.doc.querySelector(rows[path] ? `#${rows[path]}` : `#${idOf(path)}`);
    target?.scrollIntoView({block: "center"});
    target?.focus();
  }

  // ----- Import and export -----

  download() {
    const json = JSON.stringify(BuilderModel.toStatement(this.draft), null, 2);
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([json], {type: "application/json"}));
    link.download = "access-statement.json";
    this.doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    this.announce("access-statement.json is downloaded.");
  }

  async copy(text, button) {
    const before = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select the text and copy it";
    }
    setTimeout(() => {
      button.textContent = before;
    }, 2000);
  }

  importFile(file) {
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = this.importJson(String(reader.result));
      this.announce(result.ok ? `${file.name} is loaded.` : result.reason);
      this.doc.querySelector("#import-message").textContent = result.ok ? `Loaded ${file.name}.` : result.reason;
    };
    reader.readAsText(file);
  }

  /**
   * Load a statement from JSON text, keeping only what the kit knows.
   */
  importJson(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {ok: false, reason: "That file is not JSON."};
    }
    if (!parsed || typeof parsed !== "object" || (parsed.kit && parsed.kit !== AccessFacts.KIT)) {
      return {ok: false, reason: `That is not an access statement (${AccessFacts.KIT}).`};
    }
    this.replace(BuilderModel.fromStatement(parsed), "The statement is loaded.");
    return {ok: true};
  }

  // ----- What the assistant's actions call -----

  getDraft() {
    const statement = BuilderModel.toStatement(this.draft);
    const score = AccessFacts.completeness(statement);
    return {
      today: this.today,
      statement: statement,
      completeness: `${score.answered} of ${score.total} (${score.percent}%)`,
      unanswered: score.missing.map(m => ({field: m.path, question: m.question})),
      problems: AccessFacts.problems(statement),
      throughVisitorsEyes: (() => {
        const facts = AccessFacts.forDate(statement, this.previewDate, {today: this.today});
        return facts.ok === false || !statement.venue?.name ? null : AccessProfiles.summary(facts);
      })(),
      onThePageOnly: "Opening hours, floors, quiet times, sessions and notices are added with the form's buttons.",
    };
  }

  /**
   * Set fields from the conversation. Every value is checked first; nothing changes when
   * one is refused.
   *
   * :param patch: Field path to value.
   * :return: {ok, set, completeness} or {ok: false, reason}.
   */
  setFacts(patch) {
    const trial = JSON.parse(JSON.stringify(this.draft));
    for (const [path, value] of Object.entries(patch)) {
      const reason = BuilderModel.set(trial, path, value);
      if (reason) {
        return {ok: false, reason: reason, field: path};
      }
    }
    this.draft = trial;
    this.save();
    this.renderForm();
    this.refresh();
    const score = AccessFacts.completeness(BuilderModel.toStatement(this.draft));
    this.announce(`${Object.keys(patch).length} fields filled in from the chat.`);
    return {ok: true, set: Object.keys(patch), completeness: `${score.answered} of ${score.total}`, nextQuestions: score.missing.slice(0, 3).map(m => m.question)};
  }
}

if (typeof document !== "undefined") {
  App.page = new BuilderPage(document);
  App.page.start();
}
