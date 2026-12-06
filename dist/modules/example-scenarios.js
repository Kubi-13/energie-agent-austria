/* Fixed invented scenarios only. No account, endpoint, credential or persistence. */
(() => {
  "use strict";
  const profiles=Object.freeze([
    Object.freeze({id:"wienernetze",operatorId:"wienernetze",label:"Wiener Netze",meterIds:Object.freeze(["AT0010001010012345678901234567890","AT0010001010012345678901234567891"])}),
    Object.freeze({id:"netz-noe",operatorId:"netz-noe",label:"Netz Niederösterreich",meterIds:Object.freeze(["AT9999980000000000000000000000001"])})
  ]);
  const byId=new Map(profiles.map(value=>[value.id,value])),byMeter=new Map(profiles.flatMap(value=>value.meterIds.map(meter=>[meter,value])));
  function invalid(){throw Object.assign(new Error("Dieses Beispiel ist nicht vorgesehen."),{code:"invalid-example-scenario"});}
  function forId(value){if(typeof value!=="string"||!byId.has(value))invalid();return byId.get(value);}
  function forMeter(value){if(typeof value!=="string"||!byMeter.has(value))invalid();return byMeter.get(value);}
  globalThis.EnergyExampleScenarios=Object.freeze({profiles,list:()=>profiles,get:forId,forId,forMeter});
})();
