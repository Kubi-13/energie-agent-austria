/* Browser persistence requires this exclusive lease for the entire app session.
 * Web Locks coordinate cooperating contexts in the same browser storage bucket;
 * they do not isolate this app from unrelated scripts or developer tools.
 * Contract: https://www.w3.org/TR/web-locks/ (request callback lifetime).
 */
(function (root) {
  "use strict";
  const LOCK_NAME = "at.energieagent.local.v1.exclusive";
  function unavailableError() {
    const error = new Error("Der Gerätespeicher ist in diesem Fenster nicht verfügbar. Verwende das bereits geöffnete App-Fenster oder arbeite vorerst ohne dauerhaftes Speichern.");
    error.code = "storage-unavailable";
    return error;
  }
  function unavailable() {
    const fail = () => { throw unavailableError(); };
    // Omit changed(): an unavailable store can still keep a new model in RAM.
    return Object.freeze({mode: "unavailable", storageAdapter: Object.freeze({read: fail, write: fail, remove: fail}),
      close: () => Promise.resolve()});
  }

  async function acquire() {
    let manager;
    try {
      manager = root.navigator?.locks;
      if (!manager || typeof manager.request !== "function") return unavailable();
    }
    catch (_) { return unavailable(); }

    let settle, active = false, releaseHold;
    const acquired = new Promise(resolve => { settle = resolve; });
    let finished = Promise.resolve();
    try {
      const request = manager.request(LOCK_NAME, {mode: "exclusive", ifAvailable: true}, async lock => {
        if (!lock || lock.name !== LOCK_NAME || lock.mode !== "exclusive") {
          settle(unavailable());
          return;
        }
        try {
          // No browser storage adapter exists until this callback owns the lock.
          const adapter = root.EnergyLocalStore.browserAdapter();
          if (!adapter || !["read", "write", "remove"].every(key => typeof adapter[key] === "function")) throw new Error();
          const hold = new Promise(resolve => { releaseHold = resolve; });
          active = true;
          const check = () => { if (!active) throw unavailableError(); };
          const storageAdapter = Object.freeze({
            read() { check(); return adapter.read(); },
            write(text) { check(); return adapter.write(text); },
            remove() { check(); return adapter.remove(); },
            changed() { check(); return adapter.changed ? adapter.changed() : false; }
          });
          const close = () => {
            // Revoke synchronously before releasing. The store's mutations are
            // synchronous, so no adapter operation can outlive this transition.
            active = false;
            releaseHold();
            return finished;
          };
          settle(Object.freeze({storageAdapter, close, mode: "exclusive"}));
          await hold;
        } catch (_) {
          settle(unavailable());
        } finally {
          active = false;
        }
      });
      const finish = () => {
        // Also revoke on an unexpected browser lock failure/release.
        active = false;
        releaseHold?.();
        settle(unavailable());
      };
      finished = Promise.resolve(request).then(finish, finish);
    } catch (_) {
      active = false;
      releaseHold?.();
      settle(unavailable());
    }
    return acquired;
  }

  root.EnergyBrowserPlatform = Object.freeze({acquire});
})(globalThis);
