/* Confirmation-bound restore transactions. A practice file never enters an own profile. */
(() => {
  "use strict";
  const failure=code=>Object.assign(new Error("Die Sicherung konnte nicht übernommen werden."),{code});
  const copy=value=>JSON.parse(JSON.stringify(value));
  function create({mode="household",target,clock=Date.now,allowSetupImport=true,documents=null,history=null,historyForProfile=null}={}){
    if(typeof allowSetupImport!=="boolean"||historyForProfile!==null&&typeof historyForProfile!=="function")throw failure("backup-unavailable");
    if(!["household","invoice-setup","example","history"].includes(mode)||!["example","history"].includes(mode)&&(!target||typeof target.read!=="function"||typeof target.replace!=="function"))throw failure("backup-unavailable");
    let active=true,revision=0,pending=null,busy=false;
    function photoTarget(){
      if(mode!=="household"||!documents||documents.available?.()!==true||["snapshot","planRestore","restore"].some(name=>typeof documents[name]!=="function"))throw failure("backup-photos-unavailable");
      return documents;
    }
    function photoPlan(value){
      if(!value||typeof value.revision!=="string"||!/^[a-f0-9]{64}$/.test(value.revision)||
        ["imported","skipped","total"].some(name=>!Number.isInteger(value[name])||value[name]<0||value[name]>20)||value.imported+value.skipped>20||value.total<value.imported)throw failure("backup-photos-unavailable");
      return value;
    }
    const historyTargets=new Map();
    function historyScope(value){
      const field=value&&Object.getOwnPropertyDescriptor(value,"profileId");
      if(field&&!Object.hasOwn(field,"value"))throw failure("backup-scope-unavailable");
      const id=field?field.value:"wienernetze";
      if(!["wienernetze","netz-noe"].includes(id))throw failure("backup-scope-unavailable");
      return id;
    }
    function historyTarget(profileId=historyScope(history)){
      if(!["wienernetze","netz-noe"].includes(profileId))throw failure("backup-scope-unavailable");
      let candidate=history;
      if(historyForProfile){
        if(!historyTargets.has(profileId))historyTargets.set(profileId,historyForProfile(profileId));
        candidate=historyTargets.get(profileId);
      }
      // Check scope before even invoking available(): no NÖ fallback may read WN.
      if(!candidate)throw failure("history-backup-unavailable");
      if(historyScope(candidate)!==profileId)throw failure("backup-scope-unavailable");
      if(candidate.available?.()!==true||["snapshot","planRestore","restore"].some(name=>typeof candidate[name]!=="function"))throw failure("history-backup-unavailable");
      return candidate;
    }
    function historyPlan(value,body){
      const keys=["revision","imported","skipped","total","expired","alreadyPresent","paused","meterLabel"],fields=value&&Object.getOwnPropertyDescriptors(value);
      if(!fields||Reflect.ownKeys(fields).length!==keys.length||keys.some(key=>!Object.hasOwn(fields,key)||!Object.hasOwn(fields[key],"value")))throw failure("history-backup-unavailable");
      const checked=Object.fromEntries(keys.map(key=>[key,fields[key].value]));
      if(typeof checked.revision!=="string"||!/^[a-f0-9]{64}$/.test(checked.revision)||
        ["imported","skipped","total","expired"].some(key=>!Number.isInteger(checked[key])||checked[key]<0||checked[key]>30)||
        checked.imported+checked.skipped+checked.expired!==body.data.pairs.length||checked.total!==checked.imported+checked.skipped||
        typeof checked.alreadyPresent!=="boolean"||typeof checked.paused!=="boolean"||checked.meterLabel!==body.summary.meterLabel||
        checked.alreadyPresent&&checked.imported!==0||checked.skipped>0&&!checked.alreadyPresent||!checked.alreadyPresent&&checked.total>0&&!checked.paused)throw failure("history-backup-unavailable");
      return Object.freeze(checked);
    }
    function check(id=revision,signal){if(!active||id!==revision||signal?.aborted)throw failure("backup-cancelled");}
    function discard(id){if(!id||pending?.id===id){pending=null;revision++;}}
    function close(){active=false;discard();}
    async function read(){
      const state=await target.read();
      if(!state||typeof state.proof!=="string"||typeof state.hasData!=="boolean")throw failure("backup-unavailable");
      return state;
    }
    async function prepare({example=false}={}){
      check();if(busy)throw failure("backup-busy");
      if(typeof example!=="boolean")throw failure("backup-invalid-data");
      discard();const generation=revision;busy=true;
      try{
        let text;
        if(mode==="history"){
          if(example)throw failure("backup-invalid-data");
          const expectedProfile=historyScope(history),snapshot=await historyTarget(expectedProfile).snapshot();check(generation);
          if(!snapshot||typeof snapshot.revision!=="string"||!/^[a-f0-9]{64}$/.test(snapshot.revision))throw failure("history-backup-unavailable");
          if(snapshot.history===null)throw failure("history-backup-empty");
          text=EnergyBackupData.pack("consumption-history",snapshot.history,{example:true,now:clock()});
          if(EnergyBackupData.unpack(text,{now:clock()}).summary.exampleProfileId!==expectedProfile)throw failure("backup-scope-unavailable");
        }else if(example||mode==="example")text=EnergyBackupData.example(clock());
        else{
          const current=await read();check(generation);
          let photos;
          if(documents!==null){
            const snapshot=await photoTarget().snapshot();check(generation);
            if(!snapshot||typeof snapshot.revision!=="string"||!/^[a-f0-9]{64}$/.test(snapshot.revision)||!Array.isArray(snapshot.documents))throw failure("backup-photos-unavailable");
            photos=snapshot.documents;
            const next=await read();check(generation);
            if(next.proof!==current.proof)throw failure("backup-target-changed");
          }
          text=EnergyBackupData.pack(mode,current.data,{example:false,now:clock(),...(photos===undefined?{}:{documents:photos})});
        }
        check(generation);return {text,summary:EnergyBackupData.unpack(text,{now:clock()}).summary};
      }finally{busy=false;}
    }
    function inspect(text,{signal}={}){
      // Verification is deliberately independent of the restore transaction and
      // its destination. Even an own file in a demo view must not read a profile.
      check(undefined,signal);
      const summary=EnergyBackupData.unpack(text,{now:clock()}).summary;
      check(undefined,signal);
      return {summary};
    }
    async function preview(text){
      check();if(busy)throw failure("backup-busy");discard();const generation=revision;busy=true;
      try{
        const now=clock(),body=EnergyBackupData.unpack(text,{now});
        if(body.kind==="consumption-history"){
          const destination=historyTarget(body.summary.exampleProfileId),plan=historyPlan(await destination.planRestore(copy(body.data)),body);check(generation);
          const id=[...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16).padStart(2,"0")).join("");
          const summary=Object.freeze({...body.summary,dayCount:plan.total,expiredDays:plan.expired,paused:plan.paused,alreadyPresent:plan.alreadyPresent});
          pending={id,body,historyTarget:destination,historyProof:plan.revision,historyPlan:plan,created:now,generation};return {id,summary};
        }
        if(mode==="history")throw failure("backup-scope-unavailable");
        // A locked profile cannot be merged without its old key. Recovery at the
        // entrance must not replace a household with a setup-only fragment.
        if(!body.example&&body.kind==="invoice-setup"&&!allowSetupImport)throw failure("backup-scope-unavailable");
        if(!body.example&&mode==="example")throw failure("backup-example-only");
        if(!body.example&&mode==="invoice-setup"&&body.kind!=="invoice-setup")throw failure("backup-scope-unavailable");
        // Demo rehearsal never even reads the real profile or native setup store.
        const photos=body.documents?.length>0;
        if(photos&&!body.example)photoTarget();
        const current=body.example?null:await read();check(generation);
        let photosProof=null;
        if(photos&&!body.example){
          const plan=photoPlan(await photoTarget().planRestore(body.documents));check(generation);
          if(plan.imported+plan.skipped!==body.documents.length)throw failure("backup-photos-unavailable");
          photosProof=plan.revision;
        }
        if(!body.example&&mode==="household"&&body.kind==="invoice-setup"){
          const merged=copy(current.data);merged.invoiceSetup=body.data?{meterId:body.data.meterId,operatorId:body.data.operatorId}:null;
          try{EnergyLocalStore.normalize(merged,now);}catch{throw failure("backup-meter-mismatch");}
        }
        const id=[...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16).padStart(2,"0")).join("");
        const summary=Object.freeze({...body.summary,replacesExisting:current?.hasData===true});
        pending={id,body,proof:current?.proof,photosProof,created:now,generation};
        return {id,summary};
      }finally{busy=false;}
    }
    async function commit(id,{confirmed=false,signal}={}){
      check(undefined,signal);
      if(confirmed!==true||typeof id!=="string"||!pending||pending.id!==id)throw failure("backup-confirmation-required");
      if(busy)throw failure("backup-busy");
      const record=pending;pending=null;busy=true;
      try{
        if(clock()<record.created||clock()-record.created>=300000)throw failure("backup-preview-expired");
        check(record.generation,signal);
        if(record.body.kind==="consumption-history"){
          // Keep the original portable DTO intact: the native transaction binds
          // its hash and revision, prunes once, and never opens a household.
          // Do not re-plan here: that would silently renew the original native
          // deadline/calendar binding and change what the user confirmed.
          const isActive=()=>active&&record.generation===revision&&!signal?.aborted&&clock()>=record.created&&clock()-record.created<300000;
          if(!isActive())throw failure("backup-preview-expired");
          if(historyScope(record.historyTarget)!==record.body.summary.exampleProfileId||record.historyTarget.available?.()!==true)throw failure("backup-scope-unavailable");
          const result=historyPlan(await record.historyTarget.restore(copy(record.body.data),{expectedRevision:record.historyProof,confirmed:true,signal,isActive}),record.body);
          check(record.generation,signal);
          if(["imported","skipped","total","expired","alreadyPresent","paused","meterLabel"].some(key=>result[key]!==record.historyPlan[key]))throw failure("history-backup-unavailable");
          return {...result,example:true,remembered:true,restored:result.imported>0||result.alreadyPresent&&result.skipped>0,
            kind:"consumption-history",exampleProfileId:record.body.summary.exampleProfileId,dayCount:result.imported+result.skipped,expiredDays:result.expired,photoCount:0};
        }
        if(record.body.example){
          // Rehearse the decrypted values in RAM; never read or replace a personal target.
          const checked=EnergyBackupData.unpack(EnergyBackupData.pack(record.body.kind,record.body.data,{example:true,now:record.body.createdAt}),{now:clock()});
          const days=checked.kind==="household"?checked.data.entries:[];
          const latest=days.length?EnergyDayAnalysis.summarize(days[days.length-1].day):null;
          const practice=latest?Object.freeze({date:latest.date,totalKwh:latest.totalKwh,
            receivedIntervals:latest.receivedIntervals,expectedIntervals:latest.expectedIntervals}):null;
          check(record.generation,signal);
          return {example:true,remembered:false,restored:true,kind:checked.kind,dayCount:days.length,expiredDays:checked.summary.expiredDays,practice};
        }
        const current=await read();check(record.generation,signal);
        if(current.proof!==record.proof)throw failure("backup-target-changed");
        // Apply current retention policy again, including a preview spanning midnight.
        const checked=EnergyBackupData.unpack(EnergyBackupData.pack(record.body.kind,record.body.data,{now:record.body.createdAt,...(record.body.documents===null?{}:{documents:record.body.documents})}),{now:clock()});
        let data=checked.data;
        if(mode==="household"&&record.body.kind==="invoice-setup"){
          data=copy(current.data);data.invoiceSetup=checked.data?{meterId:checked.data.meterId,operatorId:checked.data.operatorId}:null;
          data=EnergyLocalStore.normalize(data,clock());
        }
        check(record.generation,signal);
        if(clock()<record.created||clock()-record.created>=300000)throw failure("backup-preview-expired");
        if(checked.documents?.length){
          const plan=photoPlan(await photoTarget().planRestore(checked.documents,{signal}));check(record.generation,signal);
          if(plan.revision!==record.photosProof)throw failure("backup-target-changed");
          if(plan.imported+plan.skipped!==checked.documents.length)throw failure("backup-photos-unavailable");
        }
        if(clock()<record.created||clock()-record.created>=300000)throw failure("backup-preview-expired");
        const result=await target.replace(data,{proof:record.proof,confirmed:true,signal,isActive:()=>active&&record.generation===revision&&!signal?.aborted&&clock()>=record.created&&clock()-record.created<300000});
        const restored={...result,restored:true,kind:checked.kind,dayCount:checked.summary.dayCount,expiredDays:record.body.summary.expiredDays+checked.summary.expiredDays,photoCount:checked.summary.photoCount||0};
        if(checked.documents?.length){
          try{
            check(record.generation,signal);
            const photos=await photoTarget().restore({documents:checked.documents,expectedRevision:record.photosProof,confirmed:true},{signal});
            check(record.generation,signal);
            if(!photos||["imported","skipped","total"].some(name=>!Number.isInteger(photos[name])||photos[name]<0||photos[name]>20)||photos.imported+photos.skipped!==checked.documents.length||photos.total<photos.imported)throw failure("backup-photos-unavailable");
            return {...restored,photos};
          }catch(_){
            // Household and photo store have distinct commits. Never claim an
            // all-or-nothing restore when the later photo append is unconfirmed.
            return {...restored,photosPending:true};
          }
        }
        return restored;
      }finally{busy=false;}
    }
    return Object.freeze({mode,prepare,inspect,preview,commit,discard,close});
  }
  function forService(service,{documents=null,history=null,historyForProfile=null}={}){
    return create({documents,history,historyForProfile,target:{
      async read(){const value=await service.backupSnapshot();return {data:JSON.parse(value.text),proof:JSON.stringify([value.generation,value.revision,value.text]),hasData:value.hasData};},
      async replace(data,{proof,confirmed,signal,isActive}){
        if(signal?.aborted||!isActive())throw failure("backup-cancelled");
        const [expectedGeneration,expectedRevision,expectedText]=JSON.parse(proof);
        return await service.restoreBackup(JSON.stringify(data),{confirmed,expectedGeneration,expectedRevision,expectedText,signal,isActive});
      }
    }});
  }
  function forInvoice(invoices,{history=null,historyForProfile=null}={}){
    if(typeof invoices?.snapshot!=="function"||typeof invoices?.restore!=="function")throw failure("backup-unavailable");
    return create({mode:"invoice-setup",history,historyForProfile,target:{
      async read(){const value=await invoices.snapshot();return {data:value.data,proof:JSON.stringify([value.revision,JSON.stringify(value.data)]),hasData:value.data!==null};},
      async replace(data,{proof,signal,isActive}){
        if(signal?.aborted||!isActive())throw failure("backup-cancelled");
        const [expectedRevision,expectedText]=JSON.parse(proof);
        await invoices.restore(data,{expectedRevision,expectedText,signal,isActive});
        return {remembered:true,invoiceSetup:data};
      }
    }});
  }
  function forHistory(history,{clock=Date.now,historyForProfile=null}={}){return create({mode:"history",history,historyForProfile,clock});}
  globalThis.EnergyBackupPort=Object.freeze({create,forService,forInvoice,forHistory});
})();
