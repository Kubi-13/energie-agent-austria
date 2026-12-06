/* Narrow, user-invoked portable example-history capability. No profile or network access. */
(() => {
  "use strict";
  const LIMIT = 1200000, revision = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  const codes = new Set(["history-backup-unavailable","history-backup-target-changed","history-backup-conflict","request-cancelled","confirmation-required","invalid-request"]);
  const owners = new Map();
  const failure = code => Object.assign(new Error("Die Verbrauchstage konnten nicht sicher verarbeitet werden."), {code:codes.has(code)?code:"history-backup-unavailable"});
  function exact(value, names) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    return keys.length === names.length && keys.every(key => names.includes(key) && Object.hasOwn(fields[key],"value"));
  }
  function options(value, allowed) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw failure("invalid-request");
    const fields=Object.getOwnPropertyDescriptors(value);
    if (Reflect.ownKeys(fields).some(key=>!allowed.includes(key)||!Object.hasOwn(fields[key],"value"))) throw failure("invalid-request");
    return Object.fromEntries(Reflect.ownKeys(fields).map(key=>[key,fields[key].value]));
  }
  function acquire(host, config={}) {
    const newOptions=arguments.length===1&&host&&typeof host==="object"&&Object.hasOwn(host,"profileId");
    const settings=options(newOptions?host:config,["clock","profileId"]), clock=settings.clock===undefined?Date.now:settings.clock;
    const profileId=Object.hasOwn(settings,"profileId")?settings.profileId:"wienernetze";
    if(!["wienernetze","netz-noe"].includes(profileId))throw failure("invalid-request");
    if(newOptions||host===undefined)host=profileId==="netz-noe"?globalThis.NetzNoeHistoryBackupHost:globalThis.HistoryBackupHost;
    if (typeof clock!=="function") throw failure("invalid-request");
    owners.get(profileId)?.close();
    let active=true,busy=false,complete=!!host;
    const methods=Object.create(null);
    for(const name of ["snapshot","planRestore","restore"]){
      try{
        const field=host&&Object.getOwnPropertyDescriptor(host,name);
        if(field&&!Object.hasOwn(field,"value")){complete=false;continue;}
        const method=field?field.value:host?.[name];
        if(typeof method!=="function")complete=false;else methods[name]=method;
      }catch(_){complete=false;}
    }
    const available=()=>active&&owners.get(profileId)===lease&&complete&&typeof globalThis.EnergyBackupData?.normalizeHistory==="function";
    function now() {const value=clock();if(!Number.isSafeInteger(value)||value<0||value>4102444800000)throw failure("invalid-request");return value;}
    function current(opts={}) {
      if (!active||owners.get(profileId)!==lease||opts.signal?.aborted||opts.isActive&&opts.isActive()!==true) throw failure("request-cancelled");
    }
    function normalize(value,allowExpired) {
      try{
        const checked=EnergyBackupData.normalizeHistory(value,{now:now(),allowExpired});
        const actual=checked.meterId==="AT9999980000000000000000000000001"?"netz-noe":"wienernetze";
        if(actual!==profileId)throw failure("invalid-request");
        return checked;
      }catch(_){throw failure("invalid-request");}
    }
    function parse(raw) {
      if(typeof raw!=="string"||raw.length<2||raw.length>LIMIT||new TextEncoder().encode(raw).length>LIMIT)throw failure("history-backup-unavailable");
      let value;try{value=JSON.parse(raw);}catch(_){throw failure("history-backup-unavailable");}
      if(exact(value,["ok","code"])&&value.ok===false)throw failure(value.code);
      return value;
    }
    function meta(value,input) {
      const keys=["ok","revision","imported","skipped","total","expired","alreadyPresent","paused","meterLabel"];
      if(!exact(value,keys)||value.ok!==true||!revision(value.revision)||
        ["imported","skipped","total","expired"].some(key=>!Number.isSafeInteger(value[key])||value[key]<0||value[key]>30)||
        value.imported+value.skipped!==value.total||value.total+value.expired!==input.pairs.length||
        typeof value.alreadyPresent!=="boolean"||typeof value.paused!=="boolean"||value.meterLabel!=="…"+input.meterId.slice(-6)||
        value.alreadyPresent&&(value.imported!==0||value.skipped===0)||!value.alreadyPresent&&value.skipped!==0||value.imported>0&&value.paused!==true)throw failure("history-backup-unavailable");
      if(value.total!==normalize(input,false).pairs.length)throw failure("history-backup-unavailable");
      const {ok,...result}=value;return Object.freeze(result);
    }
    async function run(method,input,opts={}) {
      current(opts);if(!available()||busy)throw failure("history-backup-unavailable");
      busy=true;
      try{
        // All portable values are normalized before the synchronous bridge dispatch.
        const checked=input===undefined?undefined:normalize(input,true);
        current(opts);
        const raw=method==="snapshot"?methods.snapshot.call(host):method==="planRestore"?methods.planRestore.call(host,JSON.stringify(checked)):
          methods.restore.call(host,JSON.stringify(checked),opts.expectedRevision,true);
        // Yield only after dispatch; a canceled owner may not publish its response.
        await Promise.resolve();current(opts);
        const value=parse(raw);
        if(method==="snapshot"){
          if(!exact(value,["ok","history","revision"])||value.ok!==true||!revision(value.revision))throw failure("history-backup-unavailable");
          let history=null;
          if(value.history!==null){try{history=normalize(value.history,false);if(JSON.stringify(history)!==JSON.stringify(normalize(value.history,true)))throw failure("history-backup-unavailable");}catch(_){throw failure("history-backup-unavailable");}}
          return Object.freeze({history,revision:value.revision});
        }
        return meta(value,checked);
      }catch(error){
        current(opts);
        let code;try{const field=Object.getOwnPropertyDescriptor(error,"code");if(field&&Object.hasOwn(field,"value"))code=field.value;}catch(_){}
        throw failure(code);
      }finally{busy=false;}
    }
    const lease=Object.freeze({available,profileId,
      snapshot(value={}) {try{return run("snapshot",undefined,options(value,["signal"]));}catch(error){return Promise.reject(error);}},
      planRestore(value,config={}) {try{return run("planRestore",value,options(config,["signal"]));}catch(error){return Promise.reject(error);}},
      restore(value,config={}) {
        try{
          const opts=options(config,["expectedRevision","confirmed","signal","isActive"]);
          if(opts.confirmed!==true)throw failure("confirmation-required");
          if(!revision(opts.expectedRevision)||opts.isActive!==undefined&&typeof opts.isActive!=="function")throw failure("invalid-request");
          return run("restore",value,opts);
        }catch(error){return Promise.reject(error);}
      },
      close(){active=false;if(owners.get(profileId)===lease)owners.delete(profileId);}
    });
    owners.set(profileId,lease);return lease;
  }
  globalThis.EnergyHistoryBackupPlatform=Object.freeze({acquire});
})();
