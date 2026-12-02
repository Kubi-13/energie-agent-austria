(() => {
  "use strict";
  // Simulation never imports app.js or the real household/credential modules.
  const client=EnergyBridgeClient.create();
  const scanned=location.href;
  if (location.hash.startsWith("#bruecke")) {
    history.replaceState(null,"",location.href.split("#")[0]);
    try {client.invitation=client.parseInvitation(scanned);}
    catch (error) {client.invitationError=error.message;}
  }
  let view=null;
  function mount() {
    view=EnergyBridgeView.mount(document.getElementById("bridge-root"),{client,
      onClose:() => {view?.destroy();view=null;location.href="./";}});
  }
  mount();
  window.addEventListener("pagehide",() => {view?.destroy();view=null;});
  window.addEventListener("pageshow",() => {if (!view) mount();});
})();
