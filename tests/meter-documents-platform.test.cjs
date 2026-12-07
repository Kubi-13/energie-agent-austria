const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../android/web/meter-documents-platform.js'),'utf8');
const image='data:image/jpeg;base64,'+Buffer.from([255,216,255,1,255,217]).toString('base64');
const metadata={id:'a'.repeat(32),createdAt:Date.parse('2026-12-05T00:00:00Z'),meterId:'AT0010001010012345678901234567890',serialNumber:null,operatorId:'wienernetze',model:'AM550'};

function fixture() {
  const listeners=new Map(),requests=[],cancelled=[],timers=new Map();let sequence=0;
  const context=vm.createContext({crypto:webcrypto,Uint8Array,DOMException,atob,btoa,
    setTimeout(fn){timers.set(++sequence,fn);return sequence;},clearTimeout(id){timers.delete(id);},
    addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);},
    removeEventListener(name,fn){listeners.get(name)?.delete(fn);},
    MeterDocumentsHost:{request(command,text,id){requests.push({command,payload:JSON.parse(text),id});},cancel(id){cancelled.push(id);}},
    fetch(){assert.fail('The port must not use a network');},
    localStorage:new Proxy({},{get(){assert.fail('The port must not read household storage');}})});
  vm.runInContext(source,context);
  return {api:context.EnergyMeterDocumentsPlatform,context,requests,cancelled,timers,
    emit(name,detail){for(const callback of [...(listeners.get(name)||[])])callback({detail});},
    answer(value,status='ok'){this.emit('eaa-meter-documents',{requestId:requests.at(-1).id,status,value});},
    count(){return listeners.get('eaa-meter-documents')?.size||0;}};
}
const failure=error=>error.code==='meter-documents-unavailable'&&!error.message.includes('PRIVATE');

test('meter-document port initializes lazily and returns only matching validated replies',async()=>{
  const f=fixture();assert.equal(f.api.available(),true);assert.equal(f.requests.length,0);
  const waiting=f.api.list();assert.equal(f.requests[0].command,'list');
  f.emit('eaa-meter-documents',{requestId:'0'.repeat(32),status:'ok',value:[]});assert.equal(f.count(),1);
  f.answer([metadata]);assert.equal((await waiting)[0].id,metadata.id);assert.equal(f.count(),0);assert.equal(f.timers.size,0);
  const opened=f.api.load(metadata.id);f.answer({...metadata,image});assert.equal((await opened).image,image);
  const wrong=f.api.load(metadata.id);f.answer({...metadata,id:'b'.repeat(32),image});await assert.rejects(wrong,failure);
});

test('image saves require explicit confirmation and acknowledgements must match the submitted metadata',async()=>{
  const f=fixture(),{id,createdAt,...fields}=metadata;
  const waiting=f.api.save({image,...fields,confirmed:true});assert.equal(f.requests[0].payload.image,image);
  f.answer(metadata);assert.equal((await waiting).id,id);
  const mismatch=f.api.save({image,...fields,confirmed:true});f.answer({...metadata,meterId:'AT'+'0'.repeat(31)});await assert.rejects(mismatch,failure);
  for(const payload of [{image,...fields,confirmed:false},{image,...fields},{image,...fields,confirmed:true,path:'PRIVATE'},
      {image:'data:image/svg+xml;base64,PHN2Zy8+',...fields,confirmed:true},{image,...fields,meterId:'../PRIVATE',confirmed:true},
      {image,...fields,serialNumber:'https://PRIVATE',confirmed:true}]) {
    const before=f.requests.length;await assert.rejects(f.api.save(payload),failure);assert.equal(f.requests.length,before);
  }
});

test('decode, deletion and PDF replies are bounded data rather than instructions or paths',async()=>{
  const f=fixture(),waiting=f.api.decode(image);f.answer({codes:[{text:'https://example.test/PRIVATE',format:'QR_CODE'}]});
  assert.equal((await waiting).codes[0].format,'QR_CODE');
  const bad=f.api.decode(image);f.answer({codes:[{text:'A'.repeat(4097),format:'QR_CODE'}]});await assert.rejects(bad,failure);
  const remove=f.api.remove(metadata.id);assert.equal(f.requests.at(-1).payload.confirmed,true);f.answer({removed:true});assert.equal((await remove).removed,true);
  const pdf=f.api.pdf(metadata.id);f.answer({saved:true});assert.equal((await pdf).saved,true);
  const cancelled=f.api.pdf(metadata.id);f.answer(null,'cancelled');assert.equal((await cancelled).cancelled,true);
  await assert.rejects(f.api.load('../PRIVATE'),failure);
  await assert.rejects(f.api.clear({confirmed:false}),failure);
  const clear=f.api.clear({confirmed:true});f.answer({removed:true});assert.equal((await clear).removed,true);
});

test('abort, timeout, disposal and rejected concurrency leave no stale native ownership',async()=>{
  const f=fixture(),abort=new AbortController();const first=f.api.list({signal:abort.signal}),old=f.requests[0].id;
  await assert.rejects(f.api.list(),failure);abort.abort();await assert.rejects(first,{name:'AbortError'});assert.equal(f.cancelled[0],old);
  const second=f.api.list();f.emit('eaa-meter-documents',{requestId:old,status:'ok',value:[metadata]});assert.equal(f.count(),1);
  f.answer([]);await second;assert.equal(f.timers.size,0);
  const third=f.api.list();[...f.timers.values()][0]();await assert.rejects(third,{name:'AbortError'});
  const fourth=f.api.list();f.emit('pagehide');await assert.rejects(fourth,{name:'AbortError'});assert.equal(f.count(),0);
  for(let i=0;i<80;i++){const request=f.api.list();f.answer(null,'cancelled');assert.equal(await request,null);assert.equal(f.count(),0);assert.equal(f.timers.size,0);}
});

test('malformed native records and errors fail without revealing diagnostic content',async()=>{
  for(const value of [[{...metadata,id:'PRIVATE'}],[{...metadata,image:'PRIVATE'}],[metadata,metadata],[{...metadata,createdAt:NaN}],
      [{...metadata,serialNumber:null,meterId:null}],[{...metadata,model:'PRIVATE\nPATH'}]]) {
    const f=fixture(),waiting=f.api.list();f.answer(value);await assert.rejects(waiting,failure);
  }
  const f=fixture();f.context.MeterDocumentsHost.request=()=>{throw new Error('PRIVATE-PATH');};await assert.rejects(f.api.list(),failure);
  assert.equal(f.count(),0);assert.equal(f.timers.size,0);
});

test('photo snapshots are bounded exact portable records and restore preflight is read-only',async()=>{
  const f=fixture(),photo={...metadata,image},revision='c'.repeat(64);
  const pending=f.api.snapshot();assert.equal(f.requests.at(-1).command,'snapshot');
  f.answer({revision,documents:[photo]});const snapshot=await pending;
  assert.equal(snapshot.documents[0].image,image);assert.equal(snapshot.revision,revision);
  const plan=f.api.planRestore(snapshot.documents);assert.equal(f.requests.at(-1).command,'planRestore');
  assert.deepEqual(Object.keys(f.requests.at(-1).payload),['documents']);
  f.answer({revision,imported:1,skipped:0,total:1});assert.equal((await plan).imported,1);
  for(const value of [{revision:'PRIVATE',documents:[photo]},{revision,documents:[photo,photo]},
    {revision,documents:[{...photo,path:'PRIVATE'}]},{revision,documents:Array(21).fill(photo)},
    {revision,documents:[{...photo,image:'data:image/svg+xml;base64,PRIVATE'}]}]) {
    const waiting=f.api.snapshot();f.answer(value);await assert.rejects(waiting,failure);
  }
});

test('photo restore needs explicit confirmation, canonical revision and exact matching import counts',async()=>{
  const f=fixture(),photo={...metadata,image},revision='c'.repeat(64);
  for(const payload of [{documents:[photo],expectedRevision:revision},
    {documents:[photo],expectedRevision:revision,confirmed:false},
    {documents:[photo],expectedRevision:'../PRIVATE',confirmed:true},
    {documents:[photo],expectedRevision:revision,confirmed:true,path:'PRIVATE'},
    {documents:[photo,photo],expectedRevision:revision,confirmed:true}]) {
    const before=f.requests.length;await assert.rejects(f.api.restore(payload),failure);assert.equal(f.requests.length,before);
  }
  const write=f.api.restore({documents:[photo],expectedRevision:revision,confirmed:true});
  assert.equal(f.requests.at(-1).command,'restore');f.answer({imported:1,skipped:0,total:1});assert.equal((await write).imported,1);
  const skipped=f.api.restore({documents:[photo],expectedRevision:revision,confirmed:true});
  f.answer({imported:0,skipped:1,total:1});assert.equal((await skipped).skipped,1);
  const wrong=f.api.restore({documents:[photo],expectedRevision:revision,confirmed:true});f.answer({imported:0,skipped:0,total:0});await assert.rejects(wrong,failure);
  const invalidPlan=f.api.planRestore([photo]);f.answer({revision,imported:1,skipped:0,total:0});await assert.rejects(invalidPlan,failure);
});

test('cancelled photo restore revokes native ownership and rejects a late success for another request',async()=>{
  const f=fixture(),controller=new AbortController();
  const first=f.api.restore({documents:[{...metadata,image}],expectedRevision:'c'.repeat(64),confirmed:true},{signal:controller.signal});
  const old=f.requests.at(-1).id;controller.abort();await assert.rejects(first,{name:'AbortError'});assert.equal(f.cancelled.at(-1),old);
  const second=f.api.snapshot();f.emit('eaa-meter-documents',{requestId:old,status:'ok',value:{imported:1,skipped:0,total:1}});
  assert.equal(f.count(),1);f.answer({revision:'c'.repeat(64),documents:[]});assert.equal((await second).documents.length,0);
});

test('oversized photo restore is rejected before serializing or sending any native request',async()=>{
  const f=fixture(),large='A'.repeat(7*1024*1024);
  vm.runInContext('globalThis.stringifyCalls=0;const actualStringify=JSON.stringify;JSON.stringify=(...args)=>{stringifyCalls++;return actualStringify(...args);};',f.context);
  await assert.rejects(f.api.planRestore([{...metadata,image:large}]),error=>error.code==='backup-resource-limit');
  assert.equal(f.requests.length,0);assert.equal(f.context.stringifyCalls,0);assert.equal(f.count(),0);
});

test('photo snapshot resource error leaves storage untouched and a following small request works',async()=>{
  const f=fixture();const first=f.api.snapshot();f.answer(null,'resource-limit');
  await assert.rejects(first,error=>error.code==='backup-resource-limit'&&/lokalen Browser/.test(error.message));
  assert.equal(f.count(),0);assert.equal(f.timers.size,0);
  const next=f.api.list();f.answer([metadata]);assert.equal((await next).length,1);
});

test('uncertain photo mutation result never claims the stored profile remained unchanged',async()=>{
  const f=fixture(),{id,createdAt,...fields}=metadata;
  const request=f.api.save({image,...fields,confirmed:true});f.answer(null,'resource-limit');
  await assert.rejects(request,error=>error.code==='backup-resource-limit'&&/nicht bestätigt/.test(error.message)&&
    /prüfe die gespeicherten Angaben/.test(error.message)&&!/unverändert/.test(error.message));
  assert.equal(f.count(),0);assert.equal(f.timers.size,0);
  const next=f.api.list();f.answer([metadata]);assert.equal((await next)[0].id,id);
});
