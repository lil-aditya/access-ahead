// Gull Street Playhouse's access request, shared with the Access Ahead planner.
// bridge-actions.js registers it.
//
// A partner's write runs in a window on this site that the visitor sees, not in the
// partner's page. This module shows there what will happen and a form for the visitor's
// own name and email, with the theatre's stylesheet. The calling assistant gets back only
// a reference and what was requested, never what the visitor typed.
//
// Adapted from the agentify-website skill's templates/bridge/write-window.js (Apache-2.0).
import { PlayhouseStore } from "../js/playhouse-store.js";
import { SITES } from "../config.js";

/**
 * Shares one write, made in one call, with the rules the page's own form uses.
 *
 * The window starts a fresh store, like a fresh page, so it cannot see what the visitor
 * did on the site's page, such as a basket. A site with no server keeps the change only
 * in this window. A real site sends it to its own server in submit.
 */
export class RequestWindow {
  /**
   * The sites allowed to make this write, as exact origins with the port. Never "*".
   * Only the Access Ahead planner may ask for it.
   */
  static CALLERS = [
    SITES.planner,
  ];

  /**
   * The visitor's own details, which the agents never see: the same fields as the page's
   * own access booking form.
   */
  static FIELDS = [
    {
      name: "name",
      label: "Name",
      type: "text",
      autocomplete: "name",
      maxLength: 80,
    },
    {
      name: "email",
      label: "Email",
      type: "email",
      autocomplete: "email",
      maxLength: 120,
    },
  ];

  /**
   * The site's name, for the window's header and title.
   */
  static SITE_NAME = "Gull Street Playhouse";

  /**
   * The confirm button's label, which says what it does.
   */
  static CONFIRM_LABEL = "Send my access request";

  /**
   * Describe the shared write.
   *
   * :param store: The booking store, for the performance ids that can be requested.
   * :return: The action definition.
   */
  static definition(store) {
    return {
      name: "request_access_seats",
      description: "Send Gull Street Playhouse an access request in one call: wheelchair spaces and companion seats for one performance, with any extras. Call find_performances first and use its id. A window opens on the theatre's site, where the visitor checks it and types their own name and email, so never ask for them. It returns only once the visitor has sent or cancelled there: with ok true, the request is sent and the window has closed. Returns the reference and what was requested, or ok false with the box office's reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: RequestWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["performanceId", "wheelchairSpaces", "companionSeats"],
        properties: {
          performanceId: {type: "string", enum: store.requestableIds(), description: "Performance id from find_performances, such as evening@2026-12-19."},
          wheelchairSpaces: {type: "integer", minimum: 0, maximum: 2, description: "Wheelchair spaces, 0 to 2."},
          companionSeats: {type: "integer", minimum: 0, maximum: 2, description: "Companion seats beside them, 0 to 2. Companions are free."},
          aisleSeat: {type: "boolean", description: "An aisle seat for an assistance dog."},
          headset: {type: "boolean", description: "An infrared headset kept at the cloakroom."},
          meetAtDoor: {type: "boolean", description: "Front of house meets the visitor at the door."},
        },
      },
      execute: RequestWindow.start,
    };
  }

  /**
   * Check the request with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const store = new PlayhouseStore();
    // A request the site would refuse gets no form, only the site's reason.
    const problem = store.problem(args);
    if (problem) {
      return {
        ok: false,
        reason: problem,
      };
    }
    const state = {
      store: store,
      request: args,
      caller: RequestWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(RequestWindow.showForm.bind(null, state));
  }

  /**
   * Show what will happen and the details form, and wait for the visitor.
   *
   * :param state: The store, the request, the caller and whether the form is done.
   * :param resolve: Resolves the action with its result.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = RequestWindow.SITE_NAME;
    RequestWindow.addStyles();
    const box = RequestWindow.element("main", "");
    box.append(
      RequestWindow.intro(state),
      RequestWindow.summaryCard(state),
      RequestWindow.form(state, box),
    );
    document.body.append(RequestWindow.header(), box);
    state.form.elements[RequestWindow.FIELDS[0].name].focus();
  }

  /**
   * Add the site's stylesheet to the page head.
   */
  static addStyles() {
    // Resolved from this module, so the bridge page's own location does not matter.
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.href = new URL("../favicon.svg", import.meta.url).href;
    document.head.append(icon);
  }

  /**
   * Make the site's header, with its name, so the visitor sees whose window this is.
   *
   * :return: The header element.
   */
  static header() {
    const header = document.createElement("header");
    header.append(RequestWindow.element("span", RequestWindow.SITE_NAME, "brand"));
    return header;
  }

  /**
   * Say which site asked for this, and where the visitor's details go.
   *
   * :param state: The window's state, with the caller's host.
   * :return: The intro section.
   */
  static intro(state) {
    const intro = RequestWindow.element("section", "", "intro");
    intro.append(
      RequestWindow.element("h1", "Your access request"),
      RequestWindow.element("p", `The assistant on ${state.caller} asked us to do this for you. Type your details here, not in the chat. When you confirm, its chat gets the reference and what was done, not your details.`),
    );
    return intro;
  }

  /**
   * Show what will happen and what it costs, with the site's own terms.
   *
   * :param state: The window's state, with the store and the request.
   * :return: The summary section.
   */
  static summaryCard(state) {
    const card = RequestWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are confirming");
    // The same lines the page's own form shows before it is sent.
    for (const line of state.store.summaryLines(state.request)) {
      card.append(RequestWindow.element("p", line));
    }
    return card;
  }

  /**
   * Make the details form, with the confirm button and Cancel.
   *
   * :param state: The window's state. The form and its error lines are stored on it.
   * :param box: The window's content, replaced once the visitor confirms or cancels.
   * :return: The form.
   */
  static form(state, box) {
    const form = RequestWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    // A problem with the request itself, found when the visitor confirms, shows first.
    state.messages.request = RequestWindow.message("request");
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(RequestWindow.element("legend", "Your details"));
    for (const field of RequestWindow.FIELDS) {
      fieldset.append(RequestWindow.field(state, field));
    }
    const confirmButton = RequestWindow.element("button", RequestWindow.CONFIRM_LABEL);
    confirmButton.type = "submit";
    const cancelButton = RequestWindow.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = RequestWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", RequestWindow.submit.bind(null, state, box));
    cancelButton.addEventListener("click", RequestWindow.cancel.bind(null, state, box));
    return form;
  }

  /**
   * Make one labelled input with its error line.
   *
   * :param state: The window's state. The field's error line is stored on it.
   * :param field: The field from FIELDS.
   * :return: The field's wrapper.
   */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = RequestWindow.element("div", "", "field");
    const label = RequestWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = true;
    state.messages[field.name] = RequestWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /**
   * Check the details with the site's rules, and make the change when they pass.
   *
   * :param state: The window's state, with the form, the store and the resolver.
   * :param box: The window's content, replaced once the change is made.
   * :param event: The submit event.
   */
  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = {};
    for (const field of RequestWindow.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    // The same checks the page's own form runs. A problem with the request itself, such as
    // the last space going meanwhile, shows under "request".
    const errors = state.store.detailErrors(details);
    const problem = state.store.problem(state.request);
    if (problem) {
      errors.request = problem;
    }
    RequestWindow.showErrors(state, errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    // The same call the page's own form makes. A real site sends it to its box office server.
    const done = state.store.submit(state.request, details);
    if (!done.ok) {
      RequestWindow.showErrors(state, done.errors || {request: done.reason});
      return;
    }
    state.done = true;
    box.replaceChildren(RequestWindow.confirmation(state, done));
    state.resolve(RequestWindow.result(done));
  }

  /**
   * Show each error under its field, mark the field invalid, and focus the first one.
   *
   * :param state: The window's state, with the form and its error lines.
   * :param errors: The store's errors by field name, empty when all is fine.
   */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) {
          first = input;
        }
      }
    }
    first?.focus();
  }

  /**
   * Show the result in this window, with what was sent.
   *
   * :param state: The window's state, with the caller's host.
   * :param done: The store's result, with its reference.
   * :return: The confirmation section.
   */
  static confirmation(state, done) {
    const box = RequestWindow.element("section", "", "confirmation");
    box.append(
      RequestWindow.element("h2", "Request sent"),
      RequestWindow.element("p", `Your reference is ${done.reference}. ${done.summary}`),
      RequestWindow.element("p", `This window closes now. The chat on ${state.caller} shows the reference too.`),
    );
    return box;
  }

  /**
   * End the action without a change, after the visitor clicks Cancel.
   *
   * :param state: The resolver, the caller's host and whether the form is done.
   * :param box: The window's content.
   */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = RequestWindow.element("section", "", "panel");
    notice.append(
      RequestWindow.element("h2", "Cancelled"),
      RequestWindow.element("p", `Nothing was done. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason: "The visitor cancelled in this site's window. Nothing was done.",
    });
  }

  /**
   * Describe the result for the calling assistant. It leaves out what the visitor typed:
   * that stays in this site's window.
   *
   * :param done: The store's result.
   * :return: The reference and what was done.
   */
  static result(done) {
    return {
      ok: true,
      // The reference and what was requested, never the visitor's details.
      reference: done.reference,
      summary: done.summary,
      note: "Sent. The visitor checked it and typed their details in the theatre's window, which has now closed. The box office confirms by email.",
    };
  }

  /**
   * Give the host of the calling site, for the window's text.
   *
   * :param origin: The caller's origin from the bridge, if any.
   * :return: The host, or "another site" when the origin is missing or not a URL.
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make a hidden error line for one field.
   *
   * :param name: The field's name, for the line's id.
   * :return: The element.
   */
  static message(name) {
    const line = RequestWindow.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
