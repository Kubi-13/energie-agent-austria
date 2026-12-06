/* Acquire the profile lease before inspecting either plaintext or encrypted storage. */
(() => {
  "use strict";
  const container = document.getElementById("day-root");
  if (!container) return;
  let gate = null, lease = null, starting = false, generation = 0;
  async function mount() {
    if (gate || starting) return;
    starting = true;
    const id = ++generation;
    const next = await EnergyBrowserPlatform.acquire();
    if (id !== generation) { await next.close(); return; }
    lease = next;
    try {
      gate = EnergyPasskeyGate.mount(container, lease);
    } catch {
      container.replaceChildren(document.createTextNode("Die Anmeldung ist hier nicht verfügbar. Bitte lade die App erneut."));
      lease = null;
      await next.close();
    } finally { if (id === generation) starting = false; }
  }
  void mount();
  addEventListener("pagehide", () => {
    generation++;
    starting = false;
    gate?.destroy();
    gate = null;
    const old = lease;
    lease = null;
    void old?.close();
  });
  addEventListener("pageshow", () => { void mount(); });
})();
