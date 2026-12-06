/* Portable backup payloads: explicit data allowlists, no credentials or authorization. */
(() => {
  "use strict";
  const MAX_HOUSEHOLD_TEXT=1200000,MAX_TEXT=20*1024*1024,MAX_FILE_BYTES=32*1024*1024,DAY=86400000;
  const MAX_DOCUMENTS=20,MAX_JPEG_BYTES=640*1024,JPEG_PREFIX="data:image/jpeg;base64,";
  const HISTORY_METERS=new Set(["AT0010001010012345678901234567890","AT0010001010012345678901234567891"]);
  function historyProfile(meterId){
    if(HISTORY_METERS.has(meterId))return "wienernetze";
    // Older standalone WN readers remain compatible; a new NÖ example is
    // admitted only by the bundled fixed-scenario module, never a free label.
    if(meterId!=="AT9999980000000000000000000000001")throw failure("backup-invalid-data");
    const binding=Object.getOwnPropertyDescriptor(globalThis,"EnergyExampleScenarios"),api=binding&&Object.hasOwn(binding,"value")?binding.value:null;
    const field=api&&Object.getOwnPropertyDescriptor(api,"forMeter");
    if(!field||!Object.hasOwn(field,"value")||typeof field.value!=="function"||field.value(meterId).id!=="netz-noe")throw failure("backup-invalid-data");
    return "netz-noe";
  }
  const meterPattern=/^AT[0-9]{11}[0-9A-Z]{20}$/,serialPattern=/^(?=.*[0-9])[A-Z0-9][A-Z0-9-]{3,63}$/;
  const failure=code=>Object.assign(new Error("Die Sicherungsdaten konnten nicht übernommen werden."),{code});
  function exact(value,keys){
    if(!value||typeof value!=="object"||Array.isArray(value))throw failure("backup-invalid-data");
    const fields=Object.getOwnPropertyDescriptors(value);
    if(Reflect.ownKeys(fields).length!==keys.length||keys.some(k=>!Object.hasOwn(fields,k))||Reflect.ownKeys(fields).some(k=>!Object.hasOwn(fields[k],"value")))throw failure("backup-invalid-data");
  }
  function setup(value,now){
    if(value===null)return null;
    exact(value,["version","meterId","operatorId"]);
    if(value.version!==1)throw failure("backup-invalid-data");
    const model=EnergyLocalStore.blank();model.invoiceSetup={meterId:value.meterId,operatorId:value.operatorId};
    const checked=EnergyLocalStore.normalize(model,now).invoiceSetup;
    return {version:1,...checked};
  }
  function wellFormed(value){
    for(let i=0;i<value.length;i++){
      const code=value.charCodeAt(i);
      if(code>=0xd800&&code<=0xdbff){const next=value.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))return false;}
      else if(code>=0xdc00&&code<=0xdfff)return false;
    }
    return true;
  }
  function jpeg(value){
    if(typeof value!=="string"||value.length>JPEG_PREFIX.length+Math.ceil(MAX_JPEG_BYTES/3)*4||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw failure("backup-invalid-data");
    let bytes;
    try{
      const encoded=value.slice(JPEG_PREFIX.length);bytes=atob(encoded);
      // This is the portable envelope boundary. The native importer additionally
      // decodes and sanitizes the JPEG before adding it to the private store.
      if(bytes.length<4||bytes.length>MAX_JPEG_BYTES||btoa(bytes)!==encoded||
          bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216||bytes.charCodeAt(2)!==255||
          bytes.charCodeAt(bytes.length-2)!==255||bytes.charCodeAt(bytes.length-1)!==217)throw failure("backup-invalid-data");
      return value;
    }catch(_){throw failure("backup-invalid-data");}
    finally{bytes=null;}
  }
  function photos(value,now){
    if(!Array.isArray(value)||value.length>MAX_DOCUMENTS)throw failure("backup-invalid-data");
    const ids=new Set();
    return Object.freeze(value.map(entry=>{
      exact(entry,["id","createdAt","operatorId","meterId","serialNumber","model","image"]);
      if(typeof entry.id!=="string"||!/^[a-f0-9]{32}$/.test(entry.id)||ids.has(entry.id)||
          !Number.isSafeInteger(entry.createdAt)||entry.createdAt<0||entry.createdAt>now+300000||entry.createdAt>4102444800000||
          !(entry.operatorId===null||typeof entry.operatorId==="string"&&/^[a-z0-9-]{1,64}$/.test(entry.operatorId))||
          !(entry.meterId===null||typeof entry.meterId==="string"&&meterPattern.test(entry.meterId))||
          !(entry.serialNumber===null||typeof entry.serialNumber==="string"&&serialPattern.test(entry.serialNumber))||
          !(entry.model===null||typeof entry.model==="string"&&entry.model.length>0&&entry.model.length<=100&&!/[\x00-\x1f\x7f]/.test(entry.model)&&wellFormed(entry.model))||
          !(entry.meterId||entry.serialNumber))throw failure("backup-invalid-data");
      ids.add(entry.id);
      return Object.freeze({id:entry.id,createdAt:entry.createdAt,operatorId:entry.operatorId,meterId:entry.meterId,
        serialNumber:entry.serialNumber,model:entry.model,image:jpeg(entry.image)});
    }));
  }
  function arrayValues(value,max){
    if(!Array.isArray(value)||value.length>max)throw failure("backup-invalid-data");
    const fields=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(fields);
    if(keys.length!==value.length+1||keys.some(key=>key!=="length"&&(!/^(0|[1-9][0-9]*)$/.test(String(key))||Number(key)>=value.length))||
      keys.some(key=>!Object.hasOwn(fields[key],"value")))throw failure("backup-invalid-data");
    return Array.from({length:value.length},(_,i)=>fields[i].value);
  }
  function historyDay(value,now){
    exact(value,["date","timeZone","start","end","expectedIntervals","intervals","receivedIntervals","missingIntervals","complete","demo"]);
    if(value.demo!==true||!Number.isSafeInteger(value.start)||value.start<0||!Number.isSafeInteger(value.end)||value.end<0||value.end>now)throw failure("backup-invalid-data");
    const rows=arrayValues(value.intervals,100).map(row=>{
      exact(row,["start","end","kwh","quality"]);
      if(!Number.isSafeInteger(row.start)||row.start<0||!Number.isSafeInteger(row.end)||row.end<0||typeof row.kwh!=="number"||!Number.isFinite(row.kwh)||row.kwh<0||row.kwh>1000000||!["measured","substitute","provisional","unknown"].includes(row.quality))throw failure("backup-invalid-data");
      return {start:row.start,end:row.end,kwh:row.kwh,quality:row.quality};
    });
    const day={date:value.date,timeZone:value.timeZone,start:value.start,end:value.end,expectedIntervals:value.expectedIntervals,
      intervals:rows.sort((a,b)=>a.start-b.start),receivedIntervals:value.receivedIntervals,missingIntervals:value.missingIntervals,complete:value.complete,demo:true};
    EnergyDayAnalysis.validateDay(day);
    day.intervals=Object.freeze(day.intervals.map(Object.freeze));
    return Object.freeze(day);
  }
  // This portable DTO deliberately excludes scheduling, credentials, household
  // data and device generations. allowExpired retains original rows only for
  // native import planning; the summary always applies today's 30-day policy.
  function normalizeHistory(value,{now=Date.now(),allowExpired=false}={}){
    try{
      if(!Number.isSafeInteger(now)||now<0||now>4102444800000||typeof allowExpired!=="boolean")throw failure("backup-invalid-data");
      exact(value,["version","mode","retentionDays","meterId","pairs"]);
      if(value.version!==1||value.mode!=="example"||value.retentionDays!==30)throw failure("backup-invalid-data");
      historyProfile(value.meterId);
      const dates=new Set(),versions=new Map();
      function consistent(day){const serialized=JSON.stringify(day),previous=versions.get(day.date);if(previous!==undefined&&previous!==serialized)throw failure("backup-invalid-data");versions.set(day.date,serialized);}
      const pairs=[];
      for(const entry of arrayValues(value.pairs,30)){
        exact(entry,["day","referenceDay"]);
        const day=historyDay(entry.day,now),age=EnergyDayAnalysis.daysAgo(day.date,now);
        if(age<1||dates.has(day.date))throw failure("backup-invalid-data");
        dates.add(day.date);consistent(day);
        const reference=entry.referenceDay===null?null:historyDay(entry.referenceDay,now),referenceDate=EnergyDayAnalysis.previousWeekDate(day.date);
        if(reference!==null&&reference.date!==referenceDate||reference===null&&EnergyDayAnalysis.daysAgo(referenceDate,now)<=30)throw failure("backup-invalid-data");
        if(reference!==null)consistent(reference);
        if(allowExpired||age<=30)pairs.push(Object.freeze({day,referenceDay:!allowExpired&&EnergyDayAnalysis.daysAgo(referenceDate,now)>30?null:reference}));
      }
      pairs.sort((a,b)=>b.day.date.localeCompare(a.day.date));
      return Object.freeze({version:1,mode:"example",retentionDays:30,meterId:value.meterId,pairs:Object.freeze(pairs)});
    }catch(_){throw failure("backup-invalid-data");}
  }
  function unpack(text,{now=Date.now()}={}){
    if(typeof text!=="string"||!text.length||text.length>MAX_TEXT||!Number.isSafeInteger(now))throw failure("backup-invalid-data");
    try{
      const body=JSON.parse(text),withPhotos=body?.version===2;
      if(body?.version===3){
        exact(body,["version","kind","example","createdAt","data"]);
        if(body.kind!=="consumption-history"||body.example!==true||!Number.isSafeInteger(body.createdAt)||body.createdAt<0||body.createdAt>now+300000||body.createdAt>4102444800000||text.length>MAX_HOUSEHOLD_TEXT||JSON.stringify(body)!==text)throw failure("backup-invalid-data");
        const data=normalizeHistory(body.data,{now:Math.min(now,body.createdAt),allowExpired:true}),current=normalizeHistory(data,{now});
        if(JSON.stringify({version:3,kind:body.kind,example:true,createdAt:body.createdAt,data})!==text)throw failure("backup-invalid-data");
        const summary=Object.freeze({kind:body.kind,example:true,exampleProfileId:historyProfile(data.meterId),createdAt:body.createdAt,dayCount:current.pairs.length,
          expiredDays:data.pairs.length-current.pairs.length,meterLabel:"…"+data.meterId.slice(-6),hasContract:false,replacesExisting:false,photoCount:0,hasPhotoArchive:false});
        return {kind:body.kind,example:true,createdAt:body.createdAt,data,documents:null,summary};
      }
      exact(body,withPhotos?["version","kind","example","createdAt","data","documents"]:["version","kind","example","createdAt","data"]);
      if((body.version!==1&&!withPhotos)||!["household","invoice-setup"].includes(body.kind)||typeof body.example!=="boolean"||!Number.isSafeInteger(body.createdAt)||body.createdAt<0||body.createdAt>now+300000||
          withPhotos&&body.kind!=="household"||!withPhotos&&text.length>MAX_HOUSEHOLD_TEXT)throw failure("backup-invalid-data");
      // New photo bundles are canonical JSON, so duplicate keys, alternate key
      // spellings and hidden fields are rejected before restoration. The older
      // v1 reader retains its existing compatible interpretation.
      if(withPhotos&&JSON.stringify(body)!==text)throw failure("backup-invalid-data");
      if(JSON.stringify(body.data).length>MAX_HOUSEHOLD_TEXT)throw failure("backup-invalid-data");
      const data=body.kind==="household"?EnergyLocalStore.normalize(body.data,now):setup(body.data,now);
      const documents=withPhotos?photos(body.documents,now):null;
      if(withPhotos&&body.example&&documents.length)throw failure("backup-invalid-data");
      const meter=body.kind==="household"?(data.meterId||data.invoiceSetup?.meterId):data?.meterId;
      const summary=Object.freeze({kind:body.kind,example:body.example,createdAt:body.createdAt,
        dayCount:body.kind==="household"?data.entries.length:0,
        expiredDays:body.kind==="household"?body.data.entries.length-data.entries.length:0,
        meterLabel:meter?"…"+meter.slice(-6):null,
        hasContract:body.kind==="household"&&Object.values(data.contract).some(v=>typeof v==="string"&&v.length>0),replacesExisting:false,
        photoCount:documents?.length||0,hasPhotoArchive:withPhotos});
      return {kind:body.kind,example:body.example,createdAt:body.createdAt,data,documents,summary};
    }catch(error){throw failure("backup-invalid-data");}
  }
  function pack(kind,data,{example=false,now=Date.now(),documents}={}){
    if(kind==="consumption-history"){
      if(example!==true||documents!==undefined)throw failure("backup-invalid-data");
      const checked=normalizeHistory(data,{now,allowExpired:true});
      const text=JSON.stringify({version:3,kind,example:true,createdAt:now,data:checked});
      unpack(text,{now});return text;
    }
    const withPhotos=documents!==undefined;
    if(withPhotos&&(kind!=="household"||example&&(!Array.isArray(documents)||documents.length)))throw failure("backup-invalid-data");
    const checkedPhotos=withPhotos?photos(documents,now):null;
    const text=JSON.stringify(withPhotos?{version:2,kind,example,createdAt:now,data,documents:checkedPhotos}:{version:1,kind,example,createdAt:now,data});
    const checked=unpack(text,{now});
    return JSON.stringify(withPhotos?{version:2,kind:checked.kind,example:checked.example,createdAt:checked.createdAt,data:checked.data,documents:checked.documents}
      :{version:1,kind:checked.kind,example:checked.example,createdAt:checked.createdAt,data:checked.data});
  }
  function example(now=Date.now()){
    const data=EnergyLocalStore.blank();
    data.meterId="AT9999990000000000000000000000001";
    data.contract.supplier="Erfundener Beispielanbieter";data.settings.priceCt=30;
    // Use UTC only as a date counter. Each requested day still begins at midnight in Vienna.
    const lastDate=EnergyDayAnalysis.yesterday(now);
    const dateAnchor=Date.parse(lastDate+"T00:00:00Z");
    data.entries=Array.from({length:7},(_,i)=>{
      const date=new Date(dateAnchor-i*DAY).toISOString().slice(0,10);
      const day=EnergyDayAnalysis.exampleForDate(date);delete day.demo;
      return {sourceId:"wienernetze.experimentalapi",receivedAt:now,day};
    });
    return pack("household",data,{example:true,now});
  }
  globalThis.EnergyBackupData=Object.freeze({pack,unpack,example,normalizeHistory,maxText:MAX_TEXT,maxHouseholdText:MAX_HOUSEHOLD_TEXT,maxFileBytes:MAX_FILE_BYTES,maxDocuments:MAX_DOCUMENTS,maxPhotoBytes:MAX_JPEG_BYTES});
})();
