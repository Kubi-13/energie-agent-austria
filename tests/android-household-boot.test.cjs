/* Entry-point isolation with synthetic records; no native device or provider access. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const boot=fs.readFileSync(path.join(__dirname,'../android/web/android-boot.js'),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((done,fail)=>{resolve=done;reject=fail;});return {promise,resolve,reject};};
function fixture({seed=false,broken=false,delayed=false,failAcquire=false}={}){
 const handlers={},views=[],leases=[],events=[],counters={acquire:0,reads:0,writes:0,deletes:0,invoice:0};
 const pending=delayed?deferred():null;
 let saved=null,fail=failAcquire,delayAcquire=delayed;
 const elements=new Map();
 const ctx={Intl,Date,document:{getElementById(id){
  if(!elements.has(id))elements.set(id,{hidden:id==='android-workspace',focus(){},scrollIntoView(){},
   setAttribute(name,value){this[name]=value;},querySelectorAll(){return[];},
   addEventListener(_type,listener){this.click=listener;}});
  return elements.get(id);
 }},addEventListener:(name,fn)=>{handlers[name]=fn;},
  EnergyAndroidHost:new Proxy({},{get(){assert.fail('Legacy household capability accessed');}}),
  EnergyAndroidPlatform:{acquire(){assert.fail('Legacy household lease acquired');}},
  EnergyInvoicePlatform:{capture:async()=>({type:'image/png',size:10}),readSetup(){counters.invoice++;assert.fail('Setup read during household transition');},saveSetup(){assert.fail('Legacy setup save');},clearSetup(){assert.fail('Legacy setup clear');},snapshotSetup(){assert.fail('Legacy setup snapshot');},restoreSetup(){assert.fail('Legacy setup restore');}},
  EnergyBackupPlatform:{files:{open:async()=>null,save:async()=>({saved:true})}},
  EnergyMeterDocumentsPlatform:{available:()=>true,snapshot(){assert.fail('Do not snapshot photos during entry');},planRestore(){assert.fail('Do not plan photo restore during entry');},restore(){assert.fail('Do not restore photos during entry');}},
  fetch(){assert.fail('Boot must never contact providers');},localStorage:new Proxy({},{get(){assert.fail('No browser storage');}})};
 vm.createContext(ctx);
 for(const name of ['day-analysis','comfort-analysis','local-store','source-registry','wienernetze-demo','local-service'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),ctx);
 if(seed){const data=ctx.EnergyLocalStore.blank();data.contract.supplier='Erfundener neuer Haushalt';data.settings.priceCt=29;saved=JSON.stringify(data);}
 if(broken)saved='SYNTHETIC-DAMAGED-NEW-HOUSEHOLD';
 function acquire(){
  counters.acquire++;if(fail)throw Error('PRIVATE-BRIDGE-ERROR');
  let live=true;const lease={mode:'android-household',storageAdapter:{
   read(){assert.equal(live,true);counters.reads++;return saved;},
   write(value){assert.equal(live,true);counters.writes++;saved=value;},
   remove(){assert.equal(live,true);counters.deletes++;saved=null;},changed(){return !live;}
  },close(){if(live){live=false;events.push('close');}},get live(){return live;}};
  leases.push(lease);return delayAcquire?pending.promise:lease;
 }
 ctx.EnergyAndroidHousehold={acquire};
 ctx.EnergyLocalView={mount(_container,options){
  const view={...options,state:options.service.load(),destroyed:false,destroy(){this.destroyed=true;events.push('destroy');}};views.push(view);return view;
 }};
 vm.runInContext(boot,ctx);
 function clickEntry(entry){elements.get('android-welcome-'+entry).click();return views.at(-1);}
 function start(setup=false){return clickEntry(setup?'setup':'example');}
 return {ctx,views,leases,events,handlers,pending,counters,elements,start,clickEntry,saved:()=>saved,allowAcquire:()=>{fail=false;},allowImmediateAcquire:()=>{delayAcquire=false;}};
}
test('an unavailable native example connector returns to welcome and allows retry without profile reads',()=>{
 const f=fixture({seed:true});
 f.ctx.EnergyAndroidWienerNetze={acquire(){throw Error('PRIVATE-NATIVE-DETAILS');}};
 f.start();
 assert.equal(f.views.length,0);assert.equal(f.elements.get('android-welcome').hidden,false);
 assert.equal(f.elements.get('android-workspace').hidden,true);
 assert.equal(f.elements.get('android-welcome-status').hidden,false);
 assert.doesNotMatch(f.elements.get('android-welcome-status').textContent,/PRIVATE/);
 assert.equal(f.counters.reads,0);assert.equal(f.counters.acquire,0);
 f.ctx.EnergyAndroidWienerNetze=undefined;
 assert.equal(f.start().platform.demoOnly,true);
 assert.equal(f.elements.get('android-welcome').hidden,true);
 assert.equal(f.counters.reads,0);
});

test('failed example view construction releases its native lease before showing a safe retry',()=>{
 const f=fixture({seed:true});let closed=0;
 f.ctx.EnergyAndroidWienerNetze={acquire(){return {hasDay:()=>false,close(){closed++;}};}};
 f.ctx.EnergyLocalView={mount(){throw Error('PRIVATE-VIEW-DETAILS');}};
 f.start();
 assert.equal(closed,1);assert.equal(f.elements.get('android-welcome').hidden,false);
 assert.equal(f.elements.get('android-workspace').hidden,true);
 assert.equal(f.elements.get('android-welcome-status').hidden,false);
 assert.doesNotMatch(f.elements.get('android-welcome-status').textContent,/PRIVATE/);
 assert.equal(f.counters.reads,0);assert.equal(f.counters.writes,0);
});

test('Welcome opens local setup and device recovery directly while keeping the demo separate',async()=>{
 const f=fixture({seed:true});assert.equal(f.views.length,0);assert.equal(f.elements.get('android-workspace').hidden,true);
 await f.elements.get('android-welcome-setup').click();
 const setup=f.views.at(-1);assert.equal(setup.platform.fromWelcome,true);assert.equal(setup.platform.openContract,false);
 assert.equal(setup.platform.demoOnly,false);assert.equal(f.elements.get('android-welcome').hidden,true);
 setup.platform.closeHousehold();assert.equal(setup.destroyed,true);assert.equal(f.elements.get('android-welcome').hidden,false);
 const beforeRecovery=f.saved(),deletesBeforeRecovery=f.counters.deletes,writesBeforeRecovery=f.counters.writes;
 await f.elements.get('android-welcome-backup').click();
 const backup=f.views.at(-1);assert.equal(backup.platform.restoreBackup,true);assert.equal(backup.platform.fromWelcome,true);
 assert.equal(backup.platform.nativeHousehold,true);assert.equal(backup.platform.demoOnly,false);assert.equal(backup.platform.startInBackup,undefined);
 assert.equal(backup.platform.meterDocuments,f.ctx.EnergyMeterDocumentsPlatform);assert.equal(backup.platform.backupFiles,f.ctx.EnergyBackupPlatform.files);
 assert.equal(backup.platform.invoices,undefined);assert.equal(f.counters.acquire,2);assert.equal(f.saved(),beforeRecovery);assert.equal(f.counters.deletes,deletesBeforeRecovery);assert.equal(f.counters.writes,writesBeforeRecovery);
 backup.platform.closeHousehold();assert.equal(backup.destroyed,true);assert.equal(f.elements.get('android-welcome').hidden,false);
 const readsBeforeDemo=f.counters.reads;
 const demo=f.start();assert.equal(demo.platform.demoOnly,true);assert.equal(f.counters.acquire,2);assert.equal(f.counters.reads,readsBeforeDemo);assert.equal(f.counters.invoice,0);
 await demo.platform.openHousehold({openContract:true});const own=f.views.at(-1);
 assert.equal(demo.destroyed,true);assert.equal(own.platform.nativeHousehold,true);assert.equal(own.platform.demoOnly,false);assert.equal(own.platform.invoices,undefined);
 assert.equal(own.platform.openContract,true);
 assert.equal(typeof own.platform.invoiceCapture,'function');assert.equal(own.state.contract.supplier,'Erfundener neuer Haushalt');assert.equal(own.state.settings.priceCt,29);
 const reads=f.counters.reads,before=f.saved();own.platform.closeHousehold();
 assert.equal(own.destroyed,true);assert.equal(f.leases.every(lease=>!lease.live),true);assert.equal(f.views.at(-1).state.contract.supplier,'');
 assert.equal(f.counters.reads,reads);assert.equal(f.counters.invoice,0);assert.equal(f.saved(),before);
 f.handlers.pagehide();f.handlers.pageshow();assert.equal(f.views.at(-1).destroyed,true);assert.equal(f.elements.get('android-welcome').hidden,false);assert.equal(f.counters.reads,reads);assert.equal(f.counters.acquire,3);
});

test('Direct recovery on a fresh target creates no durable profile or photo operation',async()=>{
 const f=fixture();await f.elements.get('android-welcome-backup').click();
 const view=f.views.at(-1);assert.equal(view.platform.nativeHousehold,true);assert.equal(view.platform.restoreBackup,true);
 assert.equal(f.saved(),null);assert.equal(f.counters.acquire,1);assert.equal(f.counters.writes,0);assert.equal(f.counters.deletes,0);assert.equal(f.counters.invoice,0);
 assert.equal(view.state.remembered,false);assert.equal(view.state.storageStatus,'memory');
 view.platform.closeHousehold();assert.equal(f.elements.get('android-welcome').hidden,false);assert.equal(f.counters.writes,0);
});

test('Recovery entry handles failure and retry without demo or legacy access',async()=>{
 const f=fixture({failAcquire:true});await f.elements.get('android-welcome-backup').click();
 assert.equal(f.views.length,0);assert.equal(f.elements.get('android-welcome').hidden,false);
 assert.match(f.elements.get('android-welcome-status').textContent,/Gerätewechsel/);
 assert.doesNotMatch(f.elements.get('android-welcome-status').textContent,/PRIVATE/);
 assert.equal(f.counters.reads,0);assert.equal(f.counters.writes,0);assert.equal(f.counters.deletes,0);assert.equal(f.counters.invoice,0);
 f.allowAcquire();await f.elements.get('android-welcome-backup').click();
 assert.equal(f.views.length,1);assert.equal(f.views[0].platform.restoreBackup,true);assert.equal(f.views[0].platform.nativeHousehold,true);
 assert.equal(f.counters.writes,0);assert.equal(f.counters.deletes,0);assert.equal(f.counters.invoice,0);
});

test('Direct recovery cannot race duplicate clicks or publish a lease after leaving the page',async()=>{
 const f=fixture({delayed:true});const first=f.elements.get('android-welcome-backup').click();
 await f.elements.get('android-welcome-backup').click();f.elements.get('android-welcome-example').click();
 assert.equal(f.counters.acquire,1);assert.equal(f.views.length,0);
 f.handlers.pagehide();f.handlers.pageshow();f.pending.resolve(f.leases[0]);await first;
 assert.equal(f.leases[0].live,false);assert.equal(f.views.length,0);assert.equal(f.counters.reads,0);assert.equal(f.counters.writes,0);assert.equal(f.counters.deletes,0);
 assert.equal(f.elements.get('android-welcome').hidden,false);assert.equal(f.counters.invoice,0);
});

test('A stale rejected recovery acquisition cannot close a newer active household',async()=>{
 const f=fixture({delayed:true});const old=f.elements.get('android-welcome-backup').click();
 assert.equal(f.counters.acquire,1);f.handlers.pagehide();f.handlers.pageshow();f.allowImmediateAcquire();
 await f.elements.get('android-welcome-setup').click();const newer=f.views.at(-1),liveLease=f.leases[1];
 assert.equal(f.counters.acquire,2);assert.equal(newer.platform.nativeHousehold,true);assert.equal(liveLease.live,true);
 f.pending.reject(Error('PRIVATE-OLD-ACQUIRE-ERROR'));await old;
 assert.equal(newer.destroyed,false);assert.equal(liveLease.live,true);assert.equal(f.views.length,1);
 assert.equal(f.elements.get('android-welcome').hidden,true);assert.equal(f.elements.get('android-workspace').hidden,false);
 assert.equal(f.counters.writes,0);assert.equal(f.counters.deletes,0);assert.equal(f.counters.invoice,0);
 assert.doesNotMatch(f.elements.get('android-welcome-status').textContent||'',/PRIVATE|Gerätewechsel/);
 f.handlers.pagehide();assert.equal(liveLease.live,false);
});
test('A new household remains memory-only until explicit storage consent, then reopens separately from the demo',async()=>{
 const f=fixture();await f.start().platform.openHousehold();let own=f.views.at(-1);assert.equal(own.state.remembered,false);
 own.service.saveContract({supplier:'Nur erfundene Angaben'});assert.equal(f.saved(),null);assert.equal(f.counters.writes,0);
 own.service.setRemember(true);const saved=f.saved();assert.equal(JSON.parse(saved).contract.supplier,'Nur erfundene Angaben');
 own.platform.closeHousehold();assert.equal(f.views.at(-1).state.contract.supplier,'');assert.equal(f.saved(),saved);
 await f.views.at(-1).platform.openHousehold();own=f.views.at(-1);assert.equal(own.state.remembered,true);assert.equal(own.state.contract.supplier,'Nur erfundene Angaben');assert.equal(f.counters.invoice,0);
 f.handlers.pagehide();assert.equal(f.leases.every(lease=>!lease.live),true);
});
test('A late lease after pagehide is closed, and duplicate clicks cannot open two households',async()=>{
 const f=fixture({delayed:true}),demo=f.start();const opening=demo.platform.openHousehold();await demo.platform.openHousehold();assert.equal(f.counters.acquire,1);
 f.handlers.pagehide();f.handlers.pageshow();f.pending.resolve(f.leases[0]);await opening;
 assert.equal(f.leases[0].live,false);assert.equal(f.counters.reads,0);assert.equal(f.views.length,1);assert.equal(f.elements.get('android-welcome').hidden,false);
});
test('Acquisition and unreadable-record failures cannot delete or replace stored data',async()=>{
 const f=fixture({failAcquire:true});await assert.rejects(f.start().platform.openHousehold(),error=>error.code==='storage-unavailable'&&!error.message.includes('PRIVATE'));
 assert.equal(f.views.length,1);assert.equal(f.views[0].destroyed,false);assert.equal(f.counters.reads,0);f.allowAcquire();await f.views[0].platform.openHousehold();assert.equal(f.views.at(-1).platform.nativeHousehold,true);
 const g=fixture({broken:true}),before=g.saved();await g.start().platform.openHousehold();
 assert.equal(g.views.at(-1).state.storageStatus,'unavailable');assert.equal(g.saved(),before);assert.equal(g.counters.writes,0);assert.equal(g.counters.deletes,0);assert.equal(g.counters.invoice,0);
});
