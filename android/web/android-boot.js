/* Bundled Android entry. Provider access must be added as a separate approved port. */
(() => {
  "use strict";
  const container = document.getElementById("day-root");
  if (!container) return;
  let view = null, lease = null, service = null;
  function mount() {
    if (view) return;
    lease = EnergyAndroidPlatform.acquire();
    const store = EnergyLocalStore.create({adapter: lease.storageAdapter});
    const registry = EnergySourceRegistry.create({}, {runtime: "android"});
    service = EnergyLocalService.create({store, registry});
    view = EnergyLocalView.mount(container, {service, platform: {kind: "android", exportAvailable: false}});
  }
  function unmount() {
    service?.invalidatePending();
    lease?.close();
    view?.destroy();
    view = null; lease = null; service = null;
  }
  mount();
  addEventListener("pagehide", unmount);
  addEventListener("pageshow", mount);
})();
