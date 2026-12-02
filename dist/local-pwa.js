/* Optional platform feature; the local model is independent of a service worker. */
(() => {
  "use strict";
  if(!isSecureContext || !["http:","https:"].includes(location.protocol) || !("serviceWorker" in navigator) || new URL(location.href).searchParams.get("view")==="api")return;
  addEventListener("load",async()=>{
    try {
      const registration=await navigator.serviceWorker.register("./local-sw.js",{scope:"./",updateViaCache:"none"});
      function notice() {
        if(!navigator.serviceWorker.controller || document.getElementById("local-update"))return;
        const element=document.createElement("p");element.id="local-update";element.className="ed-status";element.setAttribute("role","status");
        element.textContent="Eine neue Version ist bereit. Speichere bei Bedarf deine Angaben und schließe danach alle App-Fenster. Beim nächsten Öffnen wird sie verwendet.";
        document.body.prepend(element);
      }
      function watch(){registration.installing?.addEventListener("statechange",()=>{if(registration.waiting)notice();});}
      if(registration.waiting)notice();watch();registration.addEventListener("updatefound",watch);
      let checked=Date.now();
      async function update(){if(document.visibilityState!=="visible" || Date.now()-checked<300000)return;checked=Date.now();try{await registration.update();}catch{}}
      document.addEventListener("visibilitychange",update);addEventListener("online",update);
    }catch{ /* Private browsing may disable offline caching. The app still runs. */ }
  },{once:true});
})();
