(function () {
  "use strict";
  const container = document.getElementById("day-root");
  if (!container) return;
  let view=null, lease=null, starting=false, generation=0, service=null, integration=null;
  function showApi() {
    view?.destroy();
    service.leaveExample();
    view=EnergyDayView.mount(container,{client:integration.client,analysis:EnergyDayAnalysis,onClose:showLocal,getSettings:()=>service.snapshot().settings});
  }
  function showLocal() {
    view?.destroy();
    view=EnergyLocalView.mount(container,{service,onApi:showApi});
  }
  async function mount() {
    if (view || starting) return;
    starting=true;
    const id=++generation;
    const acquired=await EnergyBrowserPlatform.acquire();
    if (id!==generation) { await acquired.close();return; }
    lease=acquired;
    const store=EnergyLocalStore.create({adapter:lease.storageAdapter});
    integration=EnergyDayIntegration.create({client:EnergyDayClient.create(),store});
    service=integration.service;
    starting=false;
    if (new URL(location.href).searchParams.get("view")==="api") showApi(); else showLocal();
  }
  void mount();
  addEventListener("pagehide", () => {
    generation++;starting=false;integration?.dispose();integration=null;view?.destroy();view=null;service=null;
    const oldLease=lease;lease=null;void oldLease?.close();
  });
  addEventListener("pageshow", () => { void mount(); });
})();
