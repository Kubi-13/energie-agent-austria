/* Two fixed synthetic scopes; no profiles, files, provider or timers. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const NOW=Date.parse('2026-12-05T12:00:00Z'),WN='AT0010001010012345678901234567890',NOE='AT9999980000000000000000000000001';
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const reject=()=>assert.fail('Private stores/network are outside this fixture');
 const c=vm.createContext({Date,Intl,crypto:webcrypto,TextEncoder,TextDecoder,AbortController,atob,btoa,fetch:reject,setTimeout:reject,setInterval:reject});
 for(const name of ['HouseholdHost','InvoiceSetupHost','EnergyAndroidHost','localStorage','indexedDB'])Object.defineProperty(c,name,{get:reject});
 for(const name of ['example-scenarios','day-analysis','source-registry','local-store','backup-data','backup-port','backup-crypto'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../android/web/history-backup-platform.js'),'utf8'),c);
 const dto=(meter=NOE)=>({version:1,mode:'example',retentionDays:30,meterId:meter,pairs:[{day:c.EnergyDayAnalysis.exampleForDate('2026-12-04'),referenceDay:c.EnergyDayAnalysis.exampleForDate('2026-11-27')}]});
 function target(profileId,initial=null){
  let state=initial&&clone(initial),enabled=false,revision=(profileId==='netz-noe'?'b':'a').repeat(64),planned=null;const calls=[];
  function meta(data){const current=c.EnergyBackupData.normalizeHistory(data,{now:NOW}),same=state&&JSON.stringify(state)===JSON.stringify(current),n=current.pairs.length;return{ok:true,revision,imported:same?0:n,skipped:same?n:0,total:n,expired:data.pairs.length-n,alreadyPresent:!!same,paused:!enabled,meterLabel:'…'+data.meterId.slice(-6)};}
  const host={snapshot(){calls.push('snapshot');return JSON.stringify({ok:true,history:state,revision});},planRestore(text){calls.push('plan');const value=JSON.parse(text);planned=[text,revision];return JSON.stringify(meta(value));},restore(text,expected,confirmed){calls.push('restore');if(!planned||planned[0]!==text||expected!==revision||!confirmed)return JSON.stringify({ok:false,code:'history-backup-target-changed'});const value=JSON.parse(text),result=meta(value);if(result.imported){state=clone(c.EnergyBackupData.normalizeHistory(value,{now:NOW}));revision='c'.repeat(64);enabled=false;}planned=null;return JSON.stringify({...result,revision,paused:!enabled});}};
  const api=c.EnergyHistoryBackupPlatform.acquire(host,{profileId,clock:()=>NOW});
  return{api,host,calls,change(){revision='d'.repeat(64);},get state(){return state&&clone(state);}};
 }
 const targetStore={read:reject,replace:reject},documents={available:reject};
 return{c,dto,target,port:(history,historyForProfile)=>c.EnergyBackupPort.create({mode:'household',target:targetStore,documents,history,historyForProfile,clock:()=>NOW}),text:data=>c.EnergyBackupData.pack('consumption-history',data,{example:true,now:NOW})};
}
test('fixed profiles cannot invent a host, meter, URL or permission and never invoke ID coercion',()=>{
 const {c}=fixture(),api=c.EnergyExampleScenarios;assert.equal(api.list().length,2);assert.equal(api.forMeter(NOE).id,'netz-noe');assert.equal(api.get('wienernetze').meterIds.length,2);
 let touched=0;for(const value of [undefined,null,{},'evil','https://evil.invalid',Object.defineProperty({},'toString',{get(){touched++;return()=>NOE;}})])assert.throws(()=>api.forId(value),{code:'invalid-example-scenario'});
 assert.throws(()=>api.forMeter('AT9999990000000000000000000000001'));assert.equal(touched,0);assert.equal(Object.isFrozen(api.profiles[1].meterIds),true);assert.throws(()=>api.profiles.push({}));assert.doesNotMatch(JSON.stringify(api.profiles),/apiKey|token|https:|grant/);
});
test('WN v3 canonical bytes retain the checked 0.17.51 golden hash; NÖ adds no payload fields',()=>{
 const f=fixture(),old=f.text(f.dto(WN));assert.equal(createHash('sha256').update(old).digest('hex'),'292c95c32e7a78e2a9a655348fb5a11306bfd86ac9a86bad9e1f4e00b1486f28');
 const text=f.text(f.dto()),body=JSON.parse(text);assert.deepEqual(Object.keys(body),['version','kind','example','createdAt','data']);assert.deepEqual(Object.keys(body.data),['version','mode','retentionDays','meterId','pairs']);
 assert.equal(f.c.EnergyBackupData.unpack(text,{now:NOW}).summary.exampleProfileId,'netz-noe');assert.doesNotMatch(text,/operatorId|profileId|sourceId|enabled|generation|token|supplier/);
});
test('a validated NÖ file routes to NÖ only, including Welcome; malformed payloads call no router',async()=>{
 const f=fixture(),wn=f.target('wienernetze'),noe=f.target('netz-noe'),routed=[],port=f.port(wn.api,id=>{routed.push(id);return id==='netz-noe'?noe.api:wn.api;});
 const preview=await port.preview(f.text(f.dto()));assert.equal(preview.summary.exampleProfileId,'netz-noe');assert.deepEqual(wn.calls,[]);assert.deepEqual(noe.calls,['plan']);
 const result=await port.commit(preview.id,{confirmed:true});assert.equal(result.exampleProfileId,'netz-noe');assert.equal(result.paused,true);assert.equal(noe.state.meterId,NOE);assert.deepEqual(wn.calls,[]);assert.deepEqual(routed,['netz-noe']);
 const bad=JSON.parse(f.text(f.dto()));bad.data.apiKey='invented';await assert.rejects(port.preview(JSON.stringify(bad)),{code:'backup-invalid-data'});assert.deepEqual(routed,['netz-noe']);
});
test('missing or wrong NÖ capability never falls back to WN or reads another store',async()=>{
 const f=fixture(),wn=f.target('wienernetze');await assert.rejects(f.port(wn.api).preview(f.text(f.dto())),{code:'backup-scope-unavailable'});assert.deepEqual(wn.calls,[]);
 await assert.rejects(f.port(wn.api,()=>null).preview(f.text(f.dto())),{code:'history-backup-unavailable'});assert.deepEqual(wn.calls,[]);
 await assert.rejects(wn.api.planRestore(f.dto()),{code:'invalid-request'});assert.deepEqual(wn.calls,[]);
});
test('owner replacement is isolated by scenario and NÖ payload cannot enter a Wiener lease',async()=>{
 const f=fixture(),wn=f.target('wienernetze'),noe=f.target('netz-noe');assert.equal(wn.api.available(),true);assert.equal(noe.api.available(),true);
 const pending=wn.api.snapshot(),replacement=f.c.EnergyHistoryBackupPlatform.acquire(wn.host,{clock:()=>NOW});await assert.rejects(pending,{code:'request-cancelled'});assert.equal(replacement.available(),true);assert.equal(noe.api.available(),true);
 await assert.rejects(noe.api.planRestore(f.dto(WN)),{code:'invalid-request'});assert.deepEqual(noe.calls,[]);wn.api.close();assert.equal(replacement.available(),true);
});
test('NÖ option resolves its fixed host without evaluating a WN host getter or malformed options',async()=>{
 const f=fixture(),target=f.target('netz-noe');Object.defineProperty(f.c,'HistoryBackupHost',{get(){assert.fail('WN host must not be sampled');}});f.c.NetzNoeHistoryBackupHost=target.host;
 const api=f.c.EnergyHistoryBackupPlatform.acquire({profileId:'netz-noe',clock:()=>NOW});assert.equal((await api.snapshot()).history,null);assert.deepEqual(target.calls,['snapshot']);
 let touched=0;assert.throws(()=>f.c.EnergyHistoryBackupPlatform.acquire(Object.defineProperty({},'profileId',{get(){touched++;return'netz-noe';}})),{code:'invalid-request'});assert.equal(touched,0);
});
test('encrypted NÖ transfer stays v3, opens paused and rejects wrong codes or corrupt ciphertext',async()=>{
 const a=fixture(),b=fixture(),source=a.target('netz-noe',a.dto()),dest=b.target('netz-noe');
 const packet=await a.c.EnergyBackupPort.forHistory(source.api,{clock:()=>NOW}).prepare();const crypt=a.c.EnergyBackupCrypto,code=await crypt.createCode(),sealed=await crypt.seal(packet.text,code);
 assert.ok(sealed.startsWith('EAA-BACKUP-1:'));assert.doesNotMatch(sealed,/AT999998|meterId|pairs|supplier/);await assert.rejects(crypt.open(sealed,await crypt.createCode()));
 const index=sealed.length-5,corrupt=sealed.slice(0,index)+(sealed[index]==='A'?'B':'A')+sealed.slice(index+1);await assert.rejects(crypt.open(corrupt,code));
 const decoded=await b.c.EnergyBackupCrypto.open(sealed,code),port=b.port(null,id=>{assert.equal(id,'netz-noe');return dest.api;}),preview=await port.preview(decoded),result=await port.commit(preview.id,{confirmed:true});
 assert.equal(result.exampleProfileId,'netz-noe');assert.equal(result.paused,true);assert.equal(dest.state.meterId,NOE);assert.deepEqual(source.calls,['snapshot']);
});
test('NÖ stale previews and accessor-backed or credential-bearing DTOs cannot restore or select a different target',async()=>{
 const f=fixture(),wn=f.target('wienernetze'),noe=f.target('netz-noe'),routed=[],port=f.port(wn.api,id=>{routed.push(id);return noe.api;});
 const preview=await port.preview(f.text(f.dto()));noe.change();await assert.rejects(port.commit(preview.id,{confirmed:true}),{code:'history-backup-target-changed'});assert.equal(noe.state,null);assert.deepEqual(wn.calls,[]);
 let touched=0;const accessor=f.dto();Object.defineProperty(accessor,'meterId',{enumerable:true,get(){touched++;return NOE;}});assert.throws(()=>f.c.EnergyBackupData.normalizeHistory(accessor,{now:NOW}),{code:'backup-invalid-data'});assert.equal(touched,0);
 const bad=JSON.parse(f.text(f.dto()));bad.data.pairs[0].day.intervals[0].accessToken='invented';await assert.rejects(port.preview(JSON.stringify(bad)),{code:'backup-invalid-data'});assert.deepEqual(routed,['netz-noe']);
});
