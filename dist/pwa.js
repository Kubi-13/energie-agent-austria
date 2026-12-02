/* The offline shell is optional. The local-file version works on its own. */
(() => {
  "use strict";

  if (!window.isSecureContext || !["http:", "https:"].includes(location.protocol) ||
      !("serviceWorker" in navigator)) return;

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js", {scope: "./", updateViaCache: "none"});
      function showUpdate() {
        // The first installation is not an update to an already open app.
        if (!navigator.serviceWorker.controller || document.getElementById("app-update-notice")) return;
        const notice = document.createElement("aside");
        notice.id = "app-update-notice";
        notice.className = "notice";
        notice.setAttribute("role", "status");
        notice.textContent = "Eine neue App-Version ist bereit. Du kannst zuerst hier fertig werden. " +
          "Schließe danach alle Fenster dieser App und öffne sie erneut. " +
          "Nicht gemerkte Angaben gehen beim Schließen verloren.";
        document.body.prepend(notice);
      }
      function watchInstallation() {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed") showUpdate();
        });
      }
      if (registration.waiting) showUpdate();
      watchInstallation();
      registration.addEventListener("updatefound", watchInstallation);

      // Check long-open displays as well. Never activate a worker, reload a
      // form or change the household's storage preference behind the user.
      const interval = 5 * 60 * 1000;
      let lastCheck = Date.now();
      async function checkUpdate() {
        if (document.hidden || Date.now() - lastCheck < interval) return;
        lastCheck = Date.now();
        try { await registration.update(); } catch { /* The offline app remains usable. */ }
      }
      document.addEventListener("visibilitychange", checkUpdate);
      window.addEventListener("online", checkUpdate);
      setInterval(checkUpdate, interval);
    } catch {
      // Privacy settings can disable Cache Storage. Keep the current app usable.
    }
  }, {once: true});
})();
