/* Accelerated synthetic rehearsal, not fourteen elapsed days or a provider API.
 * Actual shared modules run in fresh RAM contexts. Operator labels are scenario
 * metadata; both scenarios use only the generic, explicitly marked example port.
 * EAA_PILOT_REPORT=1 writes an internal evidence report below ignored output/.
 */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto'),{performance}=require('node:perf_hooks');
const ROOT=path.resolve(__dirname,'..'),DAY=86400000;
const DATES=Array.from({length:14},(_,index)=>new Date(Date.parse('2026-10-19T00:00:00Z')+index*DAY).toISOString().slice(0,10));
const SCENARIOS=Object.freeze([
  Object.freeze({operatorId:'wienernetze',label:'Wiener Netze',meterId:'AT0010001010012345678901234567890',scale:1}),
  Object.freeze({operatorId:'netz-noe',label:'Netz Niederösterreich',meterId:'AT9999980000000000000000000000001',scale:.75})
]);
const completed=new Map(),reports=[],started=performance.now();
const clone=value=>JSON.parse(JSON.stringify(value));
const shifted=(date,count)=>new Date(Date.parse(date+'T00:00:00Z')+count*DAY).toISOString().slice(0,10);
const tickTime=date=>Date.parse(shifted(date,1)+'T12:00:00Z');
function deferred(){let resolve;const promise=new Promise(yes=>resolve=yes);return{promise,resolve};}

function environment(){
  let networkAttempts=0,storageAttempts=0,timerAttempts=0;
  const noNetwork=()=>{networkAttempts++;throw Error('Network forbidden in synthetic pilot');};
  const noStorage=()=>{storageAttempts++;throw Error('Personal storage forbidden in synthetic pilot');};
  const noTimers=()=>{timerAttempts++;throw Error('No wall-clock schedule is used');};
  const c=vm.createContext({Date,Intl,AbortController,AbortSignal,DOMException,crypto:webcrypto,TextEncoder,TextDecoder,atob,btoa,
    fetch:noNetwork,XMLHttpRequest:noNetwork,WebSocket:noNetwork,EventSource:noNetwork,navigator:{sendBeacon:noNetwork},setTimeout:noTimers,setInterval:noTimers});
  for(const name of ['localStorage','sessionStorage','indexedDB','HouseholdHost','MeterDocumentsHost','Android'])Object.defineProperty(c,name,{get:noStorage});
  for(const name of ['operator-directory','example-scenarios','connection-readiness','day-analysis','agent-port','daily-read','source-registry','local-store','backup-data','backup-crypto'])
    vm.runInContext(fs.readFileSync(path.join(ROOT,'dist/modules',name+'.js'),'utf8'),c);
  return{c,counters:()=>({networkAttempts,storageAttempts,timerAttempts})};
}
function record(name,body){test(name,{timeout:30000},async()=>{
  const result={name,passed:false};reports.push(result);
  await body(result);result.passed=true;
});}
function genericExample(c,date,scenario){
  const day=c.EnergyDayAnalysis.exampleForDate(date);
  assert.equal(day.demo,true);
  for(const row of day.intervals)row.kwh*=scenario.scale;
  return day;
}
function noIO(e){assert.deepEqual(e.counters(),{networkAttempts:0,storageAttempts:0,timerAttempts:0});}

for(const scenario of SCENARIOS){
  record(scenario.label+': fourteen accelerated Vienna dates reach local analysis without a provider connection',async report=>{
    const e=environment(),c=e.c,readiness=c.EnergyConnectionReadiness.assess({operatorId:scenario.operatorId,meterId:scenario.meterId,
      deviceType:'IME',portalInterval:'quarter-hour',deliveryFrequency:'day'});
    assert.equal(c.EnergyExampleScenarios.get(scenario.operatorId).meterIds[0],scenario.meterId);
    assert.equal(c.EnergyExampleScenarios.forMeter(scenario.meterId).id,scenario.operatorId);
    assert.equal(readiness.operatorLabel,scenario.label);assert.equal(readiness.meterPresent,true);
    assert.equal(readiness.evidence,'user-hints');assert.equal(readiness.connectionConfirmed,false);
    assert.equal(readiness.canImport,false);assert.equal(readiness.canReadLive,false);
    assert.equal(JSON.stringify(readiness).includes(scenario.meterId),false);
    const identity=Object.freeze({operatorId:scenario.operatorId,meterId:scenario.meterId,sourceId:'example'});
    let now=tickTime(DATES[0]),mode='normal',held=null,authExpired=false,partialRevision=0,nullPending=false;
    const days=new Map(),analysis=new Map(),reads=[],deliveries=[],signals=[],events=[];
    let ramRevisions=0;
    const coordinator=c.EnergyDailyRead.create({clock:()=>now,maxCatchUpDays:7,minRetryMs:1000,maxRetryMs:4000,
      readDay(date,{signal}){
        reads.push(date);signals.push(signal);
        if(authExpired)throw Object.assign(Error('Synthetic authorization expired'),{code:'authorization-required'});
        if(mode==='hold'&&date===DATES[5])return held.promise;
        if(!DATES.includes(date))return null;
        if(date===DATES[9]&&nullPending){nullPending=false;return null;}
        const day=genericExample(c,date,scenario);
        if(date===DATES[4]){
          if(partialRevision===0){day.intervals.splice(8,1);day.receivedIntervals--;day.missingIntervals++;day.complete=false;}
          else if(partialRevision<3)for(const row of day.intervals)row.quality=partialRevision===1?'provisional':'substitute';
        }
        return day;
      },
      onDay(day,{signal}){
        if(signal.aborted)return;
        assert.equal(day.demo,true);assert.ok(DATES.includes(day.date));
        // This is a test-owned, volatile upsert sink, not native persistence.
        const previous=days.get(day.date),changed=!previous||JSON.stringify(previous)!==JSON.stringify(day);
        if(changed)ramRevisions++;
        days.set(day.date,day);deliveries.push(day.date);
        const reference=days.get(c.EnergyDayAnalysis.previousWeekDate(day.date))||null;
        const summary=c.EnergyAgentPort.local(day,{enabled:true,priceCt:25,referenceDay:reference});
        assert.equal(summary.totalKwh,day.intervals.reduce((sum,row)=>sum+row.kwh,0));
        assert.equal(summary.receivedIntervals,day.receivedIntervals);
        analysis.set(day.date,summary);
      }});
    const start=()=>coordinator.start({sourceId:identity.sourceId,confirmed:true});
    assert.throws(()=>coordinator.start({sourceId:scenario.operatorId+'.api',confirmed:true}),{code:'daily-read-example-only'});
    assert.throws(()=>coordinator.start({sourceId:'example',confirmed:true,meterId:scenario.meterId}),{code:'daily-read-example-only'});
    start();
    for(let index=0;index<DATES.length;index++){
      const date=DATES[index];now=tickTime(date);
      if(index===1||index===2){
        const before=reads.length;await coordinator.tick({online:false});
        assert.equal(reads.length,before);assert.equal(coordinator.snapshot().status,'offline');
        assert.equal(days.has(date),false);events.push({date,event:'offline-no-new-read'});continue;
      }
      if(index===5){
        mode='hold';held=deferred();const before=days.size,firstSignal=signals.length;
        const pending=coordinator.tick({online:true});coordinator.stop();
        assert.equal(signals[firstSignal].aborted,true);
        held.resolve(genericExample(c,date,scenario));await pending;
        assert.equal(days.size,before);assert.equal(days.has(date),false);
        mode='normal';start();events.push({date,event:'cancelled-late-answer-discarded'});
      }
      if(index===7){
        authExpired=true;await coordinator.tick({online:true});
        assert.equal(coordinator.snapshot().status,'authorization-required');
        const calls=reads.length;await coordinator.tick({online:true});assert.equal(reads.length,calls);
        assert.equal(days.has(date),false);authExpired=false;start();
        events.push({date,event:'synthetic-expiry-stops-until-new-confirmed-example-session'});
      }
      if(index===9)nullPending=true;
      await coordinator.tick({online:true});
      if(index===3){for(const missing of [DATES[1],DATES[2]])assert.equal(days.has(missing),true);events.push({date,event:'two-offline-dates-caught-up'});}
      if(index===4){
        const partial=analysis.get(date);assert.equal(partial.slots[8].kwh,null);assert.equal(partial.peakKw,null);
        const before=deliveries.length;now+=1000;await coordinator.tick({online:true});
        assert.equal(deliveries.length,before);events.push({date,event:'identical-partial-answer-deduplicated'});
        for(const [revision,quality] of [[1,'provisional'],[2,'substitute'],[3,'measured']]){
          partialRevision=revision;now+=1000;await coordinator.tick({online:true});
          assert.equal(days.get(date).intervals[0].quality,quality);
          if(quality!=='measured')assert.equal(analysis.get(date).peakKw,null);
          if(quality==='provisional')assert.equal(analysis.get(date).estimatedCostEur,null);
        }
        const calls=reads.length;await coordinator.tick({online:true});assert.equal(reads.length,calls);
        assert.equal(days.size,5);events.push({date,event:'quality-only-L3-to-L2-to-measured-upserts-one-date'});
      }
      if(index===9){
        assert.equal(days.has(date),false);now+=1000;await coordinator.tick({online:true});
        assert.equal(days.has(date),true);events.push({date,event:'missing-day-not-zero-then-retried'});
      }
      assert.equal(days.has(date),true);
    }
    assert.deepEqual([...days.keys()].sort(),DATES);assert.equal(days.size,14);
    assert.equal(coordinator.snapshot().status,'current');assert.equal(coordinator.snapshot().count,7);
    assert.equal(days.get('2026-10-25').expectedIntervals,100);
    assert.equal(days.get('2026-10-25').intervals.length,100);
    for(const day of days.values()){
      assert.equal(day.demo,true);assert.equal(day.complete,true);
      assert.equal(day.intervals.every(row=>row.quality==='measured'),true);
      assert.equal(c.EnergyAgentPort.local(day,{enabled:false}).insights.length,0);
    }
    const stable=JSON.stringify([...days]);
    const external=c.EnergyAgentPort.createExternal();assert.equal(external.available,false);
    coordinator.stop();assert.equal(coordinator.snapshot().status,'stopped');assert.equal(JSON.stringify([...days]),stable);
    noIO(e);
    const result={scenario,identity,days,now,c,e,ramRevisions,reads:reads.length,deliveries:deliveries.length,events};completed.set(scenario.operatorId,result);
    Object.assign(report,{operatorId:scenario.operatorId,calendarDaysSimulated:14,realElapsedDays:0,firstDate:DATES[0],lastDate:DATES.at(-1),
      canonicalExampleIntervals:[...days.values()].reduce((sum,day)=>sum+day.intervals.length,0),
      adapterKind:'generic-example-only',operatorSpecificWireFormat:false,readCalls:reads.length,onDayCallbacks:deliveries.length,
      testOwnedRamRevisions:ramRevisions,events,zeroIO:e.counters(),readinessConfirmed:false,
      nativePersistence:false,androidJobScheduler:false,actualOAuthExpiry:false});
  });
  record(scenario.label+': encrypted synthetic transfer preserves samples without using another operator source',async report=>{
    const source=completed.get(scenario.operatorId);assert.ok(source,'The matching accelerated scenario must have passed');
    const target=environment(),c=target.c,serializedDays=[...source.days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(clone);
    const dto={version:1,mode:'example',retentionDays:30,meterId:scenario.meterId,pairs:serializedDays.map(day=>({day,
      referenceDay:clone(source.days.get(source.c.EnergyDayAnalysis.previousWeekDate(day.date))||genericExample(source.c,source.c.EnergyDayAnalysis.previousWeekDate(day.date),scenario))}))};
    const normalized=source.c.EnergyBackupData.normalizeHistory(dto,{now:source.now});
    const syntheticText=source.c.EnergyBackupData.pack('consumption-history',normalized,{example:true,now:source.now});
    const wire=JSON.parse(syntheticText);assert.equal(wire.version,3);assert.equal(wire.kind,'consumption-history');assert.equal(wire.example,true);
    assert.deepEqual(Object.keys(wire.data),['version','mode','retentionDays','meterId','pairs']);
    const sourceTextBefore=JSON.stringify([...source.days]);
    const code=await source.c.EnergyBackupCrypto.createCode(),otherCode=await target.c.EnergyBackupCrypto.createCode();
    const cipher=await source.c.EnergyBackupCrypto.seal(syntheticText,code);
    assert.ok(cipher.startsWith('EAA-BACKUP-1:'));
    // Ciphertext can coincidentally contain short letter sequences; validate
    // the envelope schema rather than treating a substring scan as crypto proof.
    const publicEnvelope=JSON.parse(cipher.slice('EAA-BACKUP-1:'.length));
    assert.deepEqual(Object.keys(publicEnvelope),['format','version','kdf','cipher','salt','iv','data']);
    assert.match(publicEnvelope.data,/^[A-Za-z0-9_-]+$/);
    await assert.rejects(target.c.EnergyBackupCrypto.open(cipher,otherCode));
    const envelope=JSON.parse(cipher.slice('EAA-BACKUP-1:'.length));
    envelope.data=(envelope.data[0]==='A'?'B':'A')+envelope.data.slice(1);
    await assert.rejects(target.c.EnergyBackupCrypto.open('EAA-BACKUP-1:'+JSON.stringify(envelope),code));
    const plaintext=await target.c.EnergyBackupCrypto.open(cipher,code);
    const recovered=target.c.EnergyBackupData.unpack(plaintext,{now:source.now});
    assert.equal(recovered.example,true);assert.equal(recovered.kind,'consumption-history');assert.equal(recovered.summary.dayCount,14);
    assert.equal(recovered.data.meterId,scenario.meterId);assert.equal(recovered.summary.exampleProfileId,scenario.operatorId);
    assert.equal(target.c.EnergyExampleScenarios.forMeter(recovered.data.meterId).id,scenario.operatorId);
    assert.deepEqual(clone(recovered.data.pairs.map(pair=>pair.day).sort((a,b)=>a.date.localeCompare(b.date))),serializedDays);
    assert.equal(recovered.data.pairs.every(pair=>pair.day.demo===true&&pair.referenceDay?.demo===true),true);
    assert.equal(JSON.stringify([...source.days]),sourceTextBefore);
    noIO(source.e);noIO(target);
    Object.assign(report,{operatorId:scenario.operatorId,exampleProfileId:recovered.summary.exampleProfileId,independentRamTarget:true,actualWebCrypto:true,
      appConsumptionHistoryDtoRoundTrip:true,appPayloadVersion:3,portableHistoryVersion:1,primaryDays:14,
      genericEvidenceIsAppBackupFormat:true,wrongCodeRejected:true,corruptionRejected:true,
      personalProfileAccesses:0,actualNativeRestore:false,realProviderAdapterInstalled:false,
      limitation:'Actual shared app example-history DTO, v3 payload and encryption verified for this fixed scenario. Native storage/restore, jobs and device lifetime are separate evidence.'});
  });
}

record('Legacy NÖ connection hint remains separate from the fixed NÖ history scenario',async report=>{
  const e=environment(),c=e.c,meterId='AT0020001010012345678901234567890';
  const readiness=c.EnergyConnectionReadiness.assess({operatorId:'netz-noe',meterId,deviceType:'unknown',portalInterval:'day',deliveryFrequency:'month'});
  assert.equal(readiness.operatorLabel,'Netz Niederösterreich');assert.equal(readiness.evidence,'user-hints');
  assert.equal(readiness.connectionConfirmed,false);assert.equal(readiness.canImport,false);assert.equal(readiness.canReadLive,false);
  assert.throws(()=>c.EnergyExampleScenarios.forMeter(meterId),{code:'invalid-example-scenario'});
  assert.throws(()=>c.EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId,pairs:[]},{now:tickTime(DATES.at(-1))}),{code:'backup-invalid-data'});
  noIO(e);Object.assign(report,{operatorId:'netz-noe',hintOnly:true,notAnExampleHistoryMeter:true,actualOperatorAuthorization:false,privateProfileAccesses:0});
});

record('Wien and NÖ stay isolated; neither readiness nor source selection authorizes a provider',async report=>{
  assert.equal(completed.size,2);
  const wien=completed.get('wienernetze'),noe=completed.get('netz-noe');
  assert.notEqual(wien.c,noe.c);assert.notEqual(wien.days,noe.days);assert.notEqual(wien.identity.meterId,noe.identity.meterId);
  const wienBefore=JSON.stringify([...wien.days]),noeBefore=JSON.stringify([...noe.days]);
  assert.notEqual(wienBefore,noeBefore);
  const wienTotal=[...wien.days.values()].reduce((sum,day)=>sum+wien.c.EnergyDayAnalysis.summarize(day).totalKwh,0);
  const noeTotal=[...noe.days.values()].reduce((sum,day)=>sum+noe.c.EnergyDayAnalysis.summarize(day).totalKwh,0);
  assert.ok(Math.abs(noeTotal-wienTotal*.75)<1e-8);
  for(const result of [wien,noe]){
    const registry=result.c.EnergySourceRegistry.create({}, {runtime:'android'});
    assert.equal(registry.describe('wienernetze.experimentalapi').available,false);
    assert.equal(registry.describe('example').available,false);
    await assert.rejects(registry.getDay('wienernetze.experimentalapi',DATES[0]),{code:'source-read-unavailable'});
    assert.throws(()=>registry.describe('netz-noe.api'),{code:'unknown-source'});
    noIO(result.e);
  }
  assert.equal(JSON.stringify([...wien.days]),wienBefore);assert.equal(JSON.stringify([...noe.days]),noeBefore);
  Object.assign(report,{independentOperatorScenarios:2,measurementDatesEach:14,daysShared:0,providerAdaptersInstalled:0,
    noeDisguisedAsWien:false,allSeriesExplicitlyDemo:true,actualOperatorAuthorization:false});
});

test.after(()=>{
  const report={schema:1,version:fs.readFileSync(path.join(ROOT,'VERSION'),'utf8').trim(),
    result:reports.length===6&&reports.every(item=>item.passed)?'PASS':'FAIL',
    scope:'SIMULIERT: accelerated canonical examples for Wien and Niederösterreich; not provider-specific API responses or fourteen elapsed days.',
    calendarDaysPerScenario:14,operatorScenarios:2,totalScenarioCalendarDays:28,measurementDates:DATES,realElapsedDays:0,
    testGroups:reports.length,passedTestGroups:reports.filter(item=>item.passed).length,
    durationMs:Number((performance.now()-started).toFixed(2)),reports,
    separatelyCoveredGates:[
      {files:['tests/history-backup-data-port.test.cjs','tests/backup-device.test.cjs'],scope:'Confirmation, target revision conflicts, paused restore and existing-profile protection in their stated synthetic scopes.'},
      {files:['tests/daily-read.test.cjs','tests/daily-read-flow.test.cjs'],scope:'Detailed bounded retries, stale responses, invalid clocks, scope rejection and both DST transitions.'},
      {files:['tests/android-example-platform.test.cjs','tests/android-example-scenarios.browser.cjs'],scope:'Separate canonical NÖ port and two-profile Android-view/actual-WebCrypto simulations; native parts are synthetic.'},
      {files:['android/instrumentation/src/at/energieagent/austria/smoke/MainActivitySmoke.java','android/instrumentation/src/at/energieagent/austria/smoke/NoeHistoryTransferInstrumentation.java'],scope:'Separate opt-in native emulator/device evidence; this JavaScript file does not run Android and does not establish those test results.'}
    ],
    limitations:['No real 14-day pilot','No real Wiener-Netze or Netz-NÖ data transport, account or credential',
      'No physical device, native Keystore, Android background job or operating-system network capture in this file',
      'RAM upsert sink is test-owned, not the native persistent consumption database',
      'The two fixed example app-history DTOs and encryption are exercised here; native persistence/restore and real provider transports are different gates',
      'DailyRead accepts only the generic marked example source and no real meter binding; scenario identity is preparation metadata']};
  if(process.env.EAA_PILOT_REPORT==='1'){
    if(!/^\d+\.\d+\.\d+$/.test(report.version))throw Error('Invalid report version');
    const out=path.join(ROOT,'output','Android-Pilot-'+report.version);fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(out,'Synthetischer-Pilot-14Tage.json'),JSON.stringify(report,null,2)+'\n');
  }
});
