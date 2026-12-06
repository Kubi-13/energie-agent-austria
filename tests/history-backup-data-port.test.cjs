/* Synthetic saved-example history. Native storage/Keystore proof is separate. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const NOW=Date.parse('2026-12-05T12:00:00Z'),DAY=86400000,A='AT0010001010012345678901234567890',B='AT0010001010012345678901234567891';
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  let time=NOW;const c=vm.createContext({Date,Intl,crypto:webcrypto,TextEncoder,TextDecoder,AbortSignal,DOMException,atob,btoa,
    fetch(){assert.fail('No network');},localStorage:new Proxy({},{get(){assert.fail('No household storage');}})});
  for(const name of ['operator-directory','day-analysis','source-registry','local-store','backup-data','backup-port','backup-crypto'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  function dto(dates=['2026-12-04'],meterId=A){return{version:1,mode:'example',retentionDays:30,meterId,pairs:dates.map(date=>({day:c.EnergyDayAnalysis.exampleForDate(date),referenceDay:c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(date))}))};}
  function capability(initial=null,{enabled=false}={}){
    let saved=initial&&clone(c.EnergyBackupData.normalizeHistory(initial,{now:time})),version=0,writeCount=0,snapshotCount=0,planCount=0,restoreCount=0,planned=null;
    const revision=()=>createHash('sha256').update(JSON.stringify([saved,version])).digest('hex');
    function plan(data){
      const raw=c.EnergyBackupData.normalizeHistory(data,{now:time,allowExpired:true}),current=c.EnergyBackupData.normalizeHistory(raw,{now:time});
      const next=clone(current),same=saved!==null&&JSON.stringify(saved)===JSON.stringify(next),count=next.pairs.length;
      if(count&&saved!==null&&!same)throw Object.assign(Error('Neutral conflict'),{code:'history-backup-conflict'});
      return {revision:revision(),imported:same?0:count,skipped:same?count:0,total:same?saved.pairs.length:count,expired:raw.pairs.length-count,alreadyPresent:same,paused:!enabled,meterLabel:'…'+raw.meterId.slice(-6)};
    }
    const port={available:()=>true,async snapshot(){snapshotCount++;return{history:saved&&clone(saved),revision:revision()};},async planRestore(data){planCount++;const result=plan(data);planned=[JSON.stringify(data),result.revision,time];return result;},
      async restore(data,options){restoreCount++;assert.equal(options.confirmed,true);assert.equal(options.isActive(),true);assert.equal(options.signal?.aborted||false,false);
        if(!planned||planned[0]!==JSON.stringify(data)||planned[1]!==revision()||options.expectedRevision!==revision()||time<planned[2]||time-planned[2]>=300000||c.EnergyDayAnalysis.yesterday(time)!==c.EnergyDayAnalysis.yesterday(planned[2]))throw Object.assign(Error('Neutral stale'),{code:'history-backup-target-changed'});
        const result=plan(data);if(result.imported){saved=clone(c.EnergyBackupData.normalizeHistory(data,{now:time}));version++;writeCount++;enabled=false;}
        planned=null;return {...result,revision:revision(),paused:!enabled};}};
    return{port,get saved(){return saved&&clone(saved);},get writes(){return writeCount;},get snapshots(){return snapshotCount;},get plans(){return planCount;},get restores(){return restoreCount;},change(){version++;},get enabled(){return enabled;}};
  }
  let touches=0;const target={read(){touches++;assert.fail('History must not read household');},replace(){touches++;assert.fail('History must not replace household');}},documents={available(){touches++;assert.fail('History must not query photos');}};
  const make=(cap,mode='household')=>c.EnergyBackupPort.create({mode,target,documents,history:cap?.port||cap,clock:()=>time});
  const text=(data=dto(),now=time)=>c.EnergyBackupData.pack('consumption-history',data,{example:true,now});
  return{c,dto,capability,make,text,setTime:value=>time=value,get touches(){return touches;}};
}

test('v3 is a canonical isolated example-history DTO with no household, photos or runtime consent',()=>{
  const f=fixture(),text=f.text(f.dto(['2026-12-03','2026-12-04'])),body=f.c.EnergyBackupData.unpack(text,{now:NOW});
  assert.deepEqual(Object.keys(JSON.parse(text)),['version','kind','example','createdAt','data']);
  assert.equal(JSON.parse(text).version,3);assert.equal(body.kind,'consumption-history');assert.equal(body.example,true);assert.equal(body.documents,null);
  assert.deepEqual(Array.from(body.data.pairs,pair=>pair.day.date),['2026-12-04','2026-12-03']);
  assert.equal(body.summary.dayCount,2);assert.equal(body.summary.expiredDays,0);assert.equal(body.summary.hasContract,false);assert.equal(body.summary.photoCount,0);assert.equal(body.summary.hasPhotoArchive,false);assert.equal(body.summary.replacesExisting,false);
  assert.equal(Object.isFrozen(body.data.pairs[0].day.intervals[0]),true);
  assert.doesNotMatch(text,/generation|enabled|lastSuccess|apiKey|supplier|documents/);
});

test('v3 rejects unknown fields, credentials, real meters, wrong scopes, dates and interval shapes',()=>{
  const f=fixture(),valid=JSON.parse(f.text());
  const edits=[b=>b.apiKey='invented',b=>b.version=2,b=>b.kind='household',b=>b.example=false,b=>b.createdAt=NOW+300001,b=>b.createdAt=-1,
    b=>b.data.enabled=true,b=>b.data.generation='a'.repeat(32),b=>b.data.retentionDays=37,b=>b.data.mode='own',b=>b.data.meterId='AT9999990000000000000000000000001',
    b=>b.data.pairs[0].extra=true,b=>b.data.pairs[0].day.demo=false,b=>b.data.pairs[0].day.contract={},b=>b.data.pairs[0].day.intervals[0].accessToken='invented',
    b=>b.data.pairs[0].day.date='2026-02-30',b=>b.data.pairs[0].day.timeZone='UTC',b=>b.data.pairs[0].day.intervals[0].kwh=-1,b=>b.data.pairs[0].day.intervals[0].quality='EST',
    b=>b.data.pairs[0].day.missingIntervals=1,b=>b.data.pairs[0].referenceDay=null,b=>b.data.pairs[0].referenceDay=b.data.pairs[0].day,
    b=>b.data.pairs.push(clone(b.data.pairs[0])),b=>b.data.pairs=Array(31).fill(clone(b.data.pairs[0]))];
  for(const edit of edits){const body=clone(valid);edit(body);assert.throws(()=>f.c.EnergyBackupData.unpack(JSON.stringify(body),{now:NOW}),{code:'backup-invalid-data'});}
  for(const opts of [{example:false},{example:true,documents:[]}])assert.throws(()=>f.c.EnergyBackupData.pack('consumption-history',f.dto(),{now:NOW,...opts}),{code:'backup-invalid-data'});
});

test('v3 rejects duplicate keys, alternate encodings and contradictory versions of a shared day',()=>{
  const f=fixture(),text=f.text();
  for(const value of [text+'\n',' '+text,text.replace('"version":3','"version":3,"version":3'),text.replace('"version":3','"version":3.0'),text.replace('"mode":"example"','"mode":"ex\\u0061mple"')]){
    assert.throws(()=>f.c.EnergyBackupData.unpack(value,{now:NOW}),{code:'backup-invalid-data'});
  }
  const data=f.dto(['2026-12-04','2026-11-27']);data.pairs[1].day.intervals[0].kwh+=.01;
  assert.throws(()=>f.text(data),{code:'backup-invalid-data'});
});

test('DTO accessors and sparse or decorated arrays are rejected without invoking their getters',()=>{
  const f=fixture();let reads=0;
  for(const getValue of [d=>{Object.defineProperty(d,'meterId',{enumerable:true,get(){reads++;return A;}});},d=>{Object.defineProperty(d.pairs,0,{enumerable:true,get(){reads++;return{};}});},d=>{delete d.pairs[0];},d=>{d.pairs.hidden='invented';}]){
    const data=f.dto();getValue(data);assert.throws(()=>f.c.EnergyBackupData.normalizeHistory(data,{now:NOW}),{code:'backup-invalid-data'});
  }
  assert.equal(reads,0);
});

test('interval sort validates primitive numbers before any possible numeric coercion',()=>{
  const f=fixture();let calls=0;
  for(const field of ['start','end','kwh']){
    const data=f.dto();data.pairs[0].day.intervals[0][field]={valueOf(){calls++;return 1;},toString(){calls++;return '1';}};
    assert.throws(()=>f.c.EnergyBackupData.normalizeHistory(data,{now:NOW}),{code:'backup-invalid-data'});
  }
  assert.equal(calls,0);
});

test('Vienna clock changes retain the canonical 92 and 100 quarter-hour days',()=>{
  const f=fixture();
  for(const [date,now,quarters] of [['2026-03-29','2026-03-30T12:00:00Z',92],['2026-10-25','2026-10-26T12:00:00Z',100]]){
    const body=f.c.EnergyBackupData.unpack(f.text(f.dto([date]),Date.parse(now)),{now:Date.parse(now)});
    assert.equal(body.data.pairs[0].day.intervals.length,quarters);assert.equal(body.data.pairs[0].day.expectedIntervals,quarters);
  }
});

test('all measurement roles expire at 30 Vienna dates; original rows survive only for native planning',()=>{
  const f=fixture(),created=Date.parse('2026-11-05T12:00:00Z'),text=f.text(f.dto(['2026-11-04','2026-11-03']),created);
  const body=f.c.EnergyBackupData.unpack(text,{now:NOW});assert.equal(body.data.pairs.length,2);assert.equal(body.summary.dayCount,0);assert.equal(body.summary.expiredDays,2);
  const data=f.dto(['2026-11-05','2026-11-11','2026-11-12']);
  const current=f.c.EnergyBackupData.normalizeHistory(data,{now:NOW});
  assert.equal(current.pairs.length,3);assert.equal(current.pairs.find(p=>p.day.date==='2026-11-11').referenceDay,null);assert.notEqual(current.pairs.find(p=>p.day.date==='2026-11-12').referenceDay,null);
  assert.equal(f.c.EnergyBackupData.normalizeHistory(data,{now:NOW,allowExpired:true}).pairs[0].referenceDay.date,'2026-11-05');
});

test('history export is explicit and other backup modes never sample saved history',async()=>{
  const f=fixture(),cap=f.capability(f.dto()),p=f.c.EnergyBackupPort.forHistory(cap.port,{clock:()=>NOW});
  const packet=await p.prepare();assert.equal(packet.summary.kind,'consumption-history');assert.equal(cap.snapshots,1);assert.equal(f.touches,0);
  const practice=await f.make(cap,'example').prepare();assert.equal(practice.summary.kind,'household');assert.equal(cap.snapshots,1);
  await assert.rejects(p.prepare({example:true}),{code:'backup-invalid-data'});
  const empty=f.c.EnergyBackupPort.forHistory(f.capability().port,{clock:()=>NOW});await assert.rejects(empty.prepare(),{code:'history-backup-empty'});
});

test('Welcome-compatible household, invoice and example ports route history without touching other stores',async()=>{
  for(const mode of ['household','invoice-setup','example','history']){
    const f=fixture(),cap=f.capability(),p=f.make(cap,mode),text=f.text();
    const inspected=p.inspect(text);assert.equal(inspected.summary.kind,'consumption-history');assert.equal(cap.plans,0);assert.equal(cap.snapshots,0);
    const preview=await p.preview(text);assert.equal(preview.summary.paused,true);assert.equal(preview.summary.alreadyPresent,false);assert.equal(cap.writes,0);
    await assert.rejects(p.commit(preview.id,{confirmed:false}),{code:'backup-confirmation-required'});assert.equal(cap.writes,0);
    const result=await p.commit(preview.id,{confirmed:true});assert.equal(result.kind,'consumption-history');assert.equal(result.imported,1);assert.equal(result.paused,true);assert.equal(result.restored,true);assert.equal(cap.writes,1);assert.equal(f.touches,0);
    await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'backup-confirmation-required'});
  }
});

test('source and independent destination exchange an actually encrypted v3 without changing the envelope',async()=>{
  const a=fixture(),b=fixture(),source=a.capability(a.dto(['2026-12-04','2026-12-03'])),destination=b.capability();
  const file=await a.c.EnergyBackupPort.forHistory(source.port,{clock:()=>NOW}).prepare();
  const cryptoA=a.c.EnergyBackupCrypto,cryptoB=b.c.EnergyBackupCrypto;
  const recovery=await cryptoA.createCode(),sealed=await cryptoA.seal(file.text,recovery),decoded=await cryptoB.open(sealed,recovery);
  assert.equal(sealed.startsWith('EAA-BACKUP-1:'),true);assert.doesNotMatch(sealed,/AT001000|consumption-history|2026-12-04/);
  const p=b.make(destination),preview=await p.preview(decoded);assert.equal(destination.writes,0);const result=await p.commit(preview.id,{confirmed:true});
  assert.equal(result.imported,2);assert.equal(destination.saved.pairs.length,2);assert.equal(source.writes,0);assert.equal(a.touches+b.touches,0);
});
test('encrypted history device transfer preserves measured, L2, L3 and legacy quality without touching the old household',async()=>{
  const source=fixture(),destination=fixture(),data=source.dto();
  for(const d of [data.pairs[0].day,data.pairs[0].referenceDay])['measured','substitute','provisional','unknown'].forEach((quality,index)=>{d.intervals[index].quality=quality;});
  const original=JSON.stringify(data),sourceCap=source.capability(data),targetCap=destination.capability();
  const prepared=await source.c.EnergyBackupPort.forHistory(sourceCap.port,{clock:()=>NOW}).prepare();
  const code=await source.c.EnergyBackupCrypto.createCode(),encrypted=await source.c.EnergyBackupCrypto.seal(prepared.text,code),opened=await destination.c.EnergyBackupCrypto.open(encrypted,code);
  const port=destination.c.EnergyBackupPort.forHistory(targetCap.port,{clock:()=>NOW}),preview=await port.preview(opened);
  assert.equal(targetCap.writes,0);await port.commit(preview.id,{confirmed:true});
  assert.equal(JSON.stringify(data),original);assert.equal(sourceCap.writes,0);assert.equal(source.touches,0);assert.equal(destination.touches,0);
  const restored=targetCap.saved.pairs[0];for(const d of [restored.day,restored.referenceDay])assert.deepEqual(d.intervals.slice(0,4).map(row=>row.quality),['measured','substitute','provisional','unknown']);
  const report=destination.c.EnergyDayAnalysis.summarize(restored.day,30);assert.equal(report.qualitySummary.status,'mixed');assert.equal(report.qualitySummary.totalCount,96);assert.equal(report.qualitySummary.provisionalCount,1);assert.equal(report.peakKw,null);assert.equal(report.estimatedCostEur,null);
});

test('changed target revision, conflict and malformed native counts cannot be confirmed',async()=>{
  const f=fixture(),cap=f.capability(),p=f.make(cap),preview=await p.preview(f.text());cap.change();
  await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'history-backup-target-changed'});assert.equal(cap.writes,0);assert.equal(cap.restores,1);assert.equal(cap.plans,1);
  const existing=f.capability(f.dto(['2026-12-03'],B));await assert.rejects(f.make(existing).preview(f.text()),{code:'history-backup-conflict'});assert.equal(existing.writes,0);
  const malformed=f.capability();malformed.port.planRestore=async()=>({revision:'a'.repeat(64),imported:2,skipped:0,total:2,expired:0,alreadyPresent:false,paused:true,meterLabel:'…567890'});
  await assert.rejects(f.make(malformed).preview(f.text()),{code:'history-backup-unavailable'});
});

test('native history totals and paused acknowledgement must describe the exact retained data',async()=>{
  for(const change of [m=>m.total=2,m=>m.paused=false,m=>{m.imported=0;m.skipped=1;}]){
    const f=fixture(),cap=f.capability(),plan=cap.port.planRestore;cap.port.planRestore=async data=>{const meta=await plan(data);change(meta);return meta;};
    await assert.rejects(f.make(cap).preview(f.text()),{code:'history-backup-unavailable'});assert.equal(cap.writes,0);
  }
});

test('preview counts use authoritative native retention when planning crosses Vienna midnight',async()=>{
  const f=fixture(),cap=f.capability(),plan=cap.port.planRestore;cap.port.planRestore=async data=>{f.setTime(Date.parse('2026-12-05T23:00:00Z'));return plan(data);};
  const preview=await f.make(cap).preview(f.text(f.dto(['2026-11-05'])));
  assert.equal(preview.summary.dayCount,0);assert.equal(preview.summary.expiredDays,1);assert.equal(cap.writes,0);
});

test('changing the selected file invalidates its old confirmation and native planning cannot mutate the pending DTO',async()=>{
  const f=fixture(),cap=f.capability(),original=cap.port.planRestore;cap.port.planRestore=async data=>{const result=await original(data);data.meterId=B;return result;};
  const p=f.make(cap),first=await p.preview(f.text()),second=await p.preview(f.text(f.dto(['2026-12-03'])));
  await assert.rejects(p.commit(first.id,{confirmed:true}),{code:'backup-confirmation-required'});const result=await p.commit(second.id,{confirmed:true});
  assert.equal(result.imported,1);assert.equal(cap.saved.meterId,A);assert.equal(cap.saved.pairs[0].day.date,'2026-12-03');
});

test('cancel, close and a five-minute or backwards-clock expiry prevent any native restore',async()=>{
  for(const action of ['discard','abort','close','expire','backwards']){
    const f=fixture(),cap=f.capability(),p=f.make(cap),preview=await p.preview(f.text()),controller=new AbortController();
    if(action==='discard')p.discard(preview.id);if(action==='abort')controller.abort();if(action==='close')p.close();if(action==='expire')f.setTime(NOW+300000);if(action==='backwards')f.setTime(NOW-1);
    await assert.rejects(p.commit(preview.id,{confirmed:true,signal:controller.signal}));assert.equal(cap.restores,0);assert.equal(cap.writes,0);assert.equal(f.touches,0);
  }
});

test('close or expiry during deferred adapter dispatch prevents a native commit and busy protection holds',async()=>{
  for(const action of ['close','expire']){
    const f=fixture(),cap=f.capability(),p=f.make(cap),preview=await p.preview(f.text());let release;
    const initial=cap.port.restore;cap.port.restore=(data,options)=>new Promise((resolve,reject)=>{release=async()=>{if(!options.isActive())return reject(Object.assign(Error('Neutral cancelled'),{code:'backup-cancelled'}));try{resolve(await initial(data,options));}catch(error){reject(error);}};});
    const committing=p.commit(preview.id,{confirmed:true});await Promise.resolve();
    await assert.rejects(p.preview(f.text()),{code:'backup-busy'});if(action==='close')p.close();else f.setTime(NOW+300000);await release();
    await assert.rejects(committing,{code:'backup-cancelled'});assert.equal(cap.restores,0);assert.equal(cap.writes,0);assert.equal(cap.plans,1);
  }
});

test('crossing Vienna midnight never renews the accepted native plan',async()=>{
  const f=fixture(),cap=f.capability(),p=f.make(cap);f.setTime(Date.parse('2026-12-05T22:59:00Z'));
  const preview=await p.preview(f.text());f.setTime(Date.parse('2026-12-05T23:01:00Z'));
  await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'history-backup-target-changed'});assert.equal(cap.plans,1);assert.equal(cap.restores,1);assert.equal(cap.writes,0);
});

test('native acknowledgement must match the exact preview metadata apart from its new revision',async()=>{
  const f=fixture(),cap=f.capability(),restore=cap.port.restore;cap.port.restore=async(data,options)=>({...await restore(data,options),alreadyPresent:true,imported:0,skipped:1});
  const p=f.make(cap),preview=await p.preview(f.text());await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'history-backup-unavailable'});
});

test('expired data is not counted twice and an all-expired file performs no write',async()=>{
  const f=fixture(),created=Date.parse('2026-11-05T12:00:00Z'),cap=f.capability(),p=f.make(cap),preview=await p.preview(f.text(f.dto(['2026-11-04']),created));
  assert.equal(preview.summary.expiredDays,1);assert.equal(preview.summary.dayCount,0);const result=await p.commit(preview.id,{confirmed:true});
  assert.equal(result.expired,1);assert.equal(result.expiredDays,1);assert.equal(result.imported+result.skipped+result.expired,1);assert.equal(result.restored,false);assert.equal(cap.writes,0);assert.equal(cap.saved,null);
});

test('identical repeated restore keeps local automatic consent and performs no additional write',async()=>{
  const f=fixture(),cap=f.capability(f.dto(),{enabled:true}),p=f.make(cap),preview=await p.preview(f.text());
  assert.equal(preview.summary.paused,false);assert.equal(preview.summary.alreadyPresent,true);
  const result=await p.commit(preview.id,{confirmed:true});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.equal(result.alreadyPresent,true);assert.equal(result.paused,false);assert.equal(cap.enabled,true);assert.equal(cap.writes,0);
});

test('unavailable history fails without profile reads; history-only ports reject unrelated files',async()=>{
  const f=fixture(),p=f.make(null);assert.equal(p.inspect(f.text()).summary.kind,'consumption-history');
  await assert.rejects(p.preview(f.text()),{code:'history-backup-unavailable'});assert.equal(f.touches,0);
  const history=f.make(f.capability(),'history');await assert.rejects(history.preview(f.c.EnergyBackupData.example(NOW)),{code:'backup-scope-unavailable'});assert.equal(f.touches,0);
});
