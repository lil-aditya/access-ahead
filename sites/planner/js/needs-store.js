// Keeps the access needs of everyone coming on the day out on this device: in this page's
// memory, and in this site's localStorage only while "Remember on this device" is on. They
// are never sent to a venue: venues publish facts, and the match happens in this page.
//
// The visitor is always the first person, "You". They can add the people coming with them,
// each under a name or label they choose, with their own needs. The plan is checked against
// the group's combined needs (AccessMatch.combine): a day that works for the group works
// for each of them.
import { AccessMatch } from "../kit/access-match.js";

export class NeedsStore {
  static KEY = "access-ahead-needs";
  static REMEMBER_KEY = "access-ahead-remember";

  /**
   * The most people one plan holds.
   */
  static MAX_PEOPLE = 6;

  /**
   * The visitor's own label.
   */
  static FIRST = "You";

  /**
   * :param storage: A Storage, or null where there is none (Node, or blocked).
   */
  constructor(storage = NeedsStore.defaultStorage()) {
    this.storage = storage;
    this.remember = this.read(NeedsStore.REMEMBER_KEY) !== "no";
    let saved = {};
    try {
      saved = this.remember ? JSON.parse(this.read(NeedsStore.KEY) || "{}") : {};
    } catch {
      saved = {};
    }
    this.people = NeedsStore.peopleFrom(saved);
    // The person the needs form shows.
    this.current = 0;
  }

  static defaultStorage() {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  }

  /**
   * Clean a name or label: one line, at most 24 characters.
   *
   * :return: The label, or "" when nothing is left.
   */
  static cleanLabel(raw) {
    return typeof raw === "string" ? raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 24) : "";
  }

  /**
   * Read the people from what was kept. An earlier version kept one person's needs as a
   * plain object: that becomes "You".
   *
   * :param saved: The kept value.
   * :return: The people, the visitor first.
   */
  static peopleFrom(saved) {
    const list = Array.isArray(saved?.people) ? saved.people : [{label: NeedsStore.FIRST, needs: saved}];
    const people = [];
    for (const p of list.slice(0, NeedsStore.MAX_PEOPLE)) {
      const needs = AccessMatch.normalize(p?.needs);
      if (!people.length) {
        people.push({label: NeedsStore.FIRST, needs: needs});
        continue;
      }
      const label = NeedsStore.cleanLabel(p?.label);
      if (label && !people.some(q => q.label.toLowerCase() === label.toLowerCase())) {
        people.push({label: label, needs: needs});
      }
    }
    return people.length ? people : [{label: NeedsStore.FIRST, needs: AccessMatch.normalize({})}];
  }

  read(key) {
    try {
      return this.storage ? this.storage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  write(key, value) {
    try {
      if (this.storage) {
        if (value === null) {
          this.storage.removeItem(key);
        } else {
          this.storage.setItem(key, value);
        }
      }
    } catch {
      // Storage full or blocked: the needs still live in this page.
    }
  }

  /**
   * The needs the plan is checked against: the group's combined needs, or the visitor's own
   * when they come alone.
   */
  get needs() {
    return AccessMatch.combine(this.people.map(p => p.needs));
  }

  /**
   * The person the needs form shows.
   */
  get person() {
    return this.people[this.current];
  }

  /**
   * Replace the needs of the person the form shows, keeping only valid values.
   *
   * :param needs: The new needs.
   * :return: Their normalized needs.
   */
  set(needs) {
    this.person.needs = AccessMatch.normalize(needs);
    this.persist();
    return this.person.needs;
  }

  /**
   * Change some needs of the person the form shows and keep the rest.
   *
   * :param changes: The needs to change.
   * :return: Their normalized needs.
   */
  update(changes) {
    return this.set({...this.person.needs, ...changes});
  }

  /**
   * Find a person by their label, ignoring case. "You", "me" and "" are the visitor.
   *
   * :return: Their index, or -1.
   */
  indexOf(label) {
    const wanted = NeedsStore.cleanLabel(label).toLowerCase();
    if (!wanted || ["you", "me", "myself", "the visitor"].includes(wanted)) {
      return 0;
    }
    return this.people.findIndex(p => p.label.toLowerCase() === wanted);
  }

  /**
   * Add someone coming along.
   *
   * :param label: Their name or label, as the visitor puts it.
   * :return: Their index.
   * :raises Error: With a reason to show, when the label is empty or taken or the group full.
   */
  addPerson(label) {
    const clean = NeedsStore.cleanLabel(label);
    if (!clean) {
      throw new Error("Type a name or label for them, such as Sam or Dad.");
    }
    if (this.indexOf(clean) !== -1) {
      throw new Error(`${clean} is already in your group.`);
    }
    if (this.people.length >= NeedsStore.MAX_PEOPLE) {
      throw new Error(`A plan holds up to ${NeedsStore.MAX_PEOPLE} people.`);
    }
    this.people.push({label: clean, needs: AccessMatch.normalize({})});
    this.persist();
    return this.people.length - 1;
  }

  /**
   * Change some needs of anyone in the group, adding them when they are new.
   *
   * :param label: Who, by name or label; "" for the visitor.
   * :param changes: The needs to change.
   * :return: {index, label, needs}.
   * :raises Error: When a new person cannot be added.
   */
  updateFor(label, changes) {
    let index = this.indexOf(label);
    if (index === -1) {
      index = this.addPerson(label);
    }
    const person = this.people[index];
    person.needs = AccessMatch.normalize({...person.needs, ...changes});
    this.persist();
    return {index: index, label: person.label, needs: person.needs};
  }

  /**
   * Take someone out of the group. The visitor stays.
   *
   * :return: True when they were there.
   */
  removePerson(index) {
    if (index <= 0 || index >= this.people.length) {
      return false;
    }
    if (this.current === index) {
      this.current = 0;
    } else if (this.current > index) {
      this.current -= 1;
    }
    this.people.splice(index, 1);
    this.persist();
    return true;
  }

  /**
   * Show someone's needs on the form.
   */
  select(index) {
    if (index >= 0 && index < this.people.length) {
      this.current = index;
    }
  }

  /**
   * Turn "Remember on this device" on or off.
   */
  setRemember(on) {
    this.remember = on;
    this.write(NeedsStore.REMEMBER_KEY, on ? "yes" : "no");
    this.persist();
  }

  /**
   * Save the group when remembering, or remove any saved copy when not.
   */
  persist() {
    this.write(NeedsStore.KEY, this.remember ? JSON.stringify({people: this.people}) : null);
  }

  /**
   * Forget everyone's needs and the group, in this page and on this device.
   */
  forget() {
    this.people = [{label: NeedsStore.FIRST, needs: AccessMatch.normalize({})}];
    this.current = 0;
    this.write(NeedsStore.KEY, null);
    return this.needs;
  }
}
