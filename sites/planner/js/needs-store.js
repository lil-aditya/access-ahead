// Keeps the visitor's access needs on this device: in this page's memory, and in this
// site's localStorage only while "Remember on this device" is on. They are never sent to a
// venue: venues publish facts, and the match happens in this page.
import { AccessMatch } from "../kit/access-match.js";

export class NeedsStore {
  static KEY = "access-ahead-needs";
  static REMEMBER_KEY = "access-ahead-remember";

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
    this.needs = AccessMatch.normalize(saved);
  }

  static defaultStorage() {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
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
   * Replace the needs, keeping only valid values.
   *
   * :param needs: The new needs.
   * :return: The normalized needs.
   */
  set(needs) {
    this.needs = AccessMatch.normalize(needs);
    this.persist();
    return this.needs;
  }

  /**
   * Change some needs and keep the rest.
   *
   * :param changes: The needs to change.
   * :return: The normalized needs.
   */
  update(changes) {
    return this.set({...this.needs, ...changes});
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
   * Save the needs when remembering, or remove any saved copy when not.
   */
  persist() {
    this.write(NeedsStore.KEY, this.remember ? JSON.stringify(this.needs) : null);
  }

  /**
   * Forget the needs, in this page and on this device.
   */
  forget() {
    this.needs = AccessMatch.normalize({});
    this.write(NeedsStore.KEY, null);
    return this.needs;
  }
}
