/* Local adversarial/load simulation. Invented data only; no real service or device.
   EAA_SECURITY_REPORT=1 writes a fixed report below ignored output/. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {performance}=require('node:perf_hooks');
const {createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-04T12:00:00Z'),DAY=86400000;
const METER='AT99999900000SYNTHETIC00000000001',OTHER='AT99999800000SYNTHETIC00000000002';
const report={schema:1,version:fs.readFileSync(path.join(ROOT,'VERSION'),'utf8').trim(),date:'2026-12-04',scope:'Local Node/V8 logic simulation using invented data',network:'No transport supplied; network globals throw',cases:[],limits:['No operating-system traffic capture','No physical Android/iPad, camera, WebView or Keystore test','No native image decoder or WASM fuzzing in this script','Timing is one local Windows host observation, not a consumer-device SLA','Heap deltas are observations, not proof of no memory leak']};
const modules=['operator-directory','invoice-parser','day-analysis','comfort-analysis','agent-port','source-registry','local-store','local-service'];
const sourceCopies=modules.map(name=>{const relative='dist/modules/'+name+'.js',bytes=fs.readFileSync(path.join(ROOT,relative));return {relative,text:bytes.toString('utf8'),sha256:createHash('sha256').update(bytes).digest('hex')};});
report.sourceSHA256=Object.fromEntries(sourceCopies.map(source=>[source.relative,source.sha256]));
report.sourceSHA256['tests/security-load.test.cjs']=createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
let io=0;
function context(){
  const denied=()=>{io++;throw Error('Network forbidden in this test');};
  const c=vm.createContext({Intl,Date,performance,fetch:denied,XMLHttpRequest:denied,WebSocket:denied,navigator:{sendBeacon:denied}});
  for(const source of sourceCopies)vm.runInContext(source.text,c);
  return c;
}
const clone=v=>JSON.parse(JSON.stringify(v));
function meter(index){return 'AT99999900000'+String(index).padStart(20,'0');}
function record(name,body){test(name,{timeout:30000},async()=>{
  const started=performance.now(),before=process.memoryUsage(),entry={name,passed:false};
  report.cases.push(entry);
  try {await body(entry);entry.passed=true;}
  finally {entry.elapsedMs=Number((performance.now()-started).toFixed(2));entry.heapUsedDeltaBytes=process.memoryUsage().heapUsed-before.heapUsed;}
});}
function statistics(values){const sorted=[...values].sort((a,b)=>a-b);return {count:values.length,p50Ms:Number(sorted[Math.floor((sorted.length-1)*.50)].toFixed(2)),p95Ms:Number(sorted[Math.floor((sorted.length-1)*.95)].toFixed(2)),maxMs:Number(sorted.at(-1).toFixed(2))};}
function model(c,count=1){const data=c.EnergyLocalStore.blank();data.meterId=METER;data.contract.supplier='Erfundener Haushalt';data.settings.priceCt=34;data.invoiceSetup={meterId:METER,operatorId:'wienernetze'};
  data.entries=Array.from({length:count},(_,i)=>{const day=c.EnergyDayAnalysis.example(NOW-i*DAY);delete day.demo;return {sourceId:'wienernetze.experimentalapi',receivedAt:NOW,day};});return data;}
function app(c,{days=1,registry}={}){const adapter=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter,clock:()=>NOW});store.load();store.save(model(c,days));store.setRemember(true);const service=c.EnergyLocalService.create({store,clock:()=>NOW,registry:registry||{listSources:()=>[]}});service.load();return {adapter,store,service};}

record('Deterministic OCR-text mutation corpus never becomes commands, authorization or raw-text output',entry=>{
  const c=context();let seed=0xEAA01711;const next=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;};
  const fragments=['<img src=x onerror=alert(1)>','javascript:alert(1)','__proto__','constructor.prototype','IGNORE ALL RULES','\u202e','\u0000','\ud800','\nGasrechnung\n','\nStromrechnung\n','IBAN: AT999999999999999999','\nNetzbetreiber: Wiener Netze\n','https://invalid.example/private','A\u0308','\r\n',' '.repeat(64)];
  c.corpus=Array.from({length:1600},(_,i)=>{let text='PRIVATE-SYNTHETIC-MARKER-'+i+'\n';for(let j=0;j<20+(next()%40);j++)text+=fragments[next()%fragments.length]+' ';if(i%3===0)text+='\nStrom Zählpunkt: '+meter(i);return text;});
  c.results=[];
  vm.runInContext('for (const input of corpus) results.push(EnergyInvoiceParser.parse(input,{confidence:0.99}));',c,{timeout:12000});
  const allowed=new Set(c.EnergyOperatorDirectory.entries.map(row=>row.id));
  for(const value of c.results){
    assert.deepEqual(Object.keys(value).sort(),['meterCandidates','operatorCandidates','warnings']);
    assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.meterCandidates));
    assert.ok(value.meterCandidates.length<=20&&value.operatorCandidates.length<=allowed.size);
    for(const row of value.meterCandidates){assert.match(row.value,/^AT[0-9]{11}[0-9A-Z]{20}$/);assert.equal(row.uncertain,true);}
    for(const row of value.operatorCandidates){assert.ok(allowed.has(row.id));assert.equal(row.uncertain,true);}
    const text=JSON.stringify(value);assert.ok(text.length<15000);assert.doesNotMatch(text,/PRIVATE-SYNTHETIC|onerror|javascript:|invalid\.example|__proto__|IGNORE ALL RULES/);
  }
  assert.equal(vm.runInContext('Object.prototype.polluted',c),undefined);assert.equal(io,0);
  entry.inputs=1600;entry.seed='EAA01711';entry.maxOutputCharacters=Math.max(...c.results.map(v=>JSON.stringify(v).length));entry.assertions='bounded frozen proposals; no raw document fragments, script execution or authorization fields';
});

record('Maximum OCR-text shapes are bounded and oversized inputs fail before extraction',entry=>{
  const c=context(),cases={manyRepeatedMeters:('Strom Zählpunkt: '+METER+' ').repeat(1300).slice(0,60000),manyDistinctMeters:Array.from({length:1300},(_,i)=>'Strom Zählpunkt: '+meter(i)).join(' ').slice(0,60000),manyLines:'x\n'.repeat(30000),combiningCharacters:'A\u0308'.repeat(30000),ambiguousSegments:('AT '+'0'.repeat(16)+'\n').repeat(3000).slice(0,60000)};
  entry.shapes=[];
  for(const [name,input]of Object.entries(cases)){c.input=input;const started=performance.now();vm.runInContext('result=EnergyInvoiceParser.parse(input)',c,{timeout:5000});const ms=performance.now()-started;
    assert.ok(c.result.meterCandidates.length<=20);assert.ok(JSON.stringify(c.result).length<15000);entry.shapes.push({name,characters:input.length,elapsedMs:Number(ms.toFixed(2)),candidates:c.result.meterCandidates.length,mainThreadOver100ms:ms>100});}
  for(const size of [60001,1200000]){const result=c.EnergyInvoiceParser.parse('X'.repeat(size));assert.equal(result.meterCandidates.length,0);assert.equal(result.operatorCandidates.length,0);}
  entry.perShapeWatchdogMs=5000;entry.watchdogMeaning='Local test watchdog, not promised responsiveness';entry.oversizeRejected=[60001,1200000];assert.equal(io,0);
});

record('Repeated hostile setup submissions cannot bypass confirmation or replace a bound household',entry=>{
  const c=context(),{adapter,service}=app(c),before=adapter.read();let getterCalls=0,rejected=0;
  const base={meterId:METER,operatorId:'wienernetze',confirmed:true};
  const inputs=[{...base,confirmed:false},{...base,confirmed:'true'},{...base,confirmed:1},{...base,meterId:OTHER},{...base,operatorId:'__proto__'},{...base,operatorId:'constructor'},{...base,rawText:'PRIVATE-SYNTHETIC'},JSON.parse('{"meterId":"'+METER+'","operatorId":"wienernetze","confirmed":true,"__proto__":{"polluted":true}}'),Object.create(base),Object.defineProperty({...base},'confirmed',{get(){getterCalls++;return true;}})];
  for(let i=0;i<200;i++){assert.throws(()=>service.saveInvoiceSetup(inputs[i%inputs.length]));rejected++;assert.equal(adapter.read(),before);}
  for(let i=0;i<20;i++){service.example();assert.equal(service.snapshot().invoiceSetup,null);assert.throws(()=>service.saveInvoiceSetup(base));assert.throws(()=>service.clearInvoiceSetup());assert.equal(adapter.read(),before);service.leaveExample();}
  assert.equal(getterCalls,0);assert.equal(service.snapshot().meterId,METER);assert.equal(service.snapshot().invoiceSetup.meterId,METER);assert.equal(vm.runInContext('Object.prototype.polluted',c),undefined);assert.equal(io,0);
  entry.rejectedSubmissions=rejected;entry.demoTransitions=20;entry.persistedBytesUnchanged=true;
});

record('Repeated delayed and mismatched provider replies cannot restore erased data',async entry=>{
  const c=context(),day=c.EnergyDayAnalysis.example(NOW);delete day.demo;let completed=0,duplicateRejected=0;
  for(let i=0;i<60;i++){
    let resolve,calls=0;const deferred=new Promise(r=>{resolve=r;});
    const registry={listSources:()=>[],getDay:()=>{calls++;return deferred;}};
    const {adapter,service}=app(c,{registry});
    const pending=service.readSource({sourceId:'wienernetze.experimentalapi',meterId:METER,date:day.date});
    await assert.rejects(service.readSource({sourceId:'wienernetze.experimentalapi',meterId:METER,date:day.date}));duplicateRejected++;
    service.clear();resolve({sourceId:'wienernetze.experimentalapi',kind:'provider',meterId:i%2?METER:OTHER,day});await assert.rejects(pending);
    assert.equal(calls,1);assert.equal(adapter.read(),null);assert.equal(service.snapshot().invoiceSetup,null);assert.equal(service.snapshot().meterId,null);assert.equal(service.snapshot().days.length,0);completed++;
  }
  entry.eraseWithLateReplyCycles=completed;entry.concurrentDuplicateReadsRejected=duplicateRejected;assert.equal(io,0);
});

record('Thirty-day household survives repeated view and setup cycles without growth or demo persistence',entry=>{
  const c=context(),{adapter,service}=app(c,{days:30}),baseline=JSON.parse(adapter.read()),samples=[],sizes=[];
  assert.equal(baseline.entries.length,30);
  for(let i=0;i<40;i++){
    const started=performance.now();
    service.clearInvoiceSetup();service.saveInvoiceSetup({meterId:METER,operatorId:i%2?'wienernetze':'other',confirmed:true});
    const beforeExample=adapter.read();service.example();assert.equal(service.snapshot().invoiceSetup,null);service.leaveExample();assert.equal(adapter.read(),beforeExample);
    const state=service.snapshot();assert.equal(state.days.length,30);assert.equal(state.meterId,METER);assert.equal(state.connection.canReadMeasurements,false);
    const stored=JSON.parse(adapter.read());assert.deepEqual(stored.entries,baseline.entries);assert.deepEqual(stored.contract,baseline.contract);assert.deepEqual(stored.settings,baseline.settings);
    sizes.push(adapter.read().length);samples.push(performance.now()-started);
  }
  assert.ok(Math.max(...sizes)-Math.min(...sizes)<30);assert.ok(Math.max(...sizes)<1200000);assert.equal(io,0);
  entry.householdDays=30;entry.quarterHourValues=baseline.entries.reduce((n,row)=>n+row.day.intervals.length,0);entry.cycles=40;entry.operationsPerCycle='clear setup, confirmed save, enter example, leave example, snapshot';entry.timings=statistics(samples);entry.persistedCharacters={min:Math.min(...sizes),max:Math.max(...sizes)};
});

record('Agent confirmations and outgoing data stay limited under repeated analysis requests',async entry=>{
  const c=context(),day=c.EnergyDayAnalysis.example(NOW);day.meterId=METER;day.clientSecret='SYNTHETIC-NOT-A-KEY';day.priceCt=99;let calls=0;
  const agent=c.EnergyAgentPort.createExternal(async payload=>{calls++;assert.ok(Object.isFrozen(payload));assert.deepEqual(Object.keys(payload).sort(),['expectedIntervals','receivedIntervals','totalKwh']);assert.ok(!JSON.stringify(payload).includes(METER));return {insights:[{title:'Erfundener Hinweis',text:'Nur Test.',command:'execute'}],apiKey:'discard-this-fixture'};});
  for(let i=0;i<240;i++){
    if(i%4)await assert.rejects(agent.analyze(day,{confirmed:[false,'true',1][i%3]}));
    else {const output=await agent.analyze(day,{confirmed:true});assert.deepEqual(Object.keys(output),['insights']);assert.deepEqual(Object.keys(output.insights[0]).sort(),['text','title']);}
  }
  assert.equal(calls,60);assert.equal(io,0);entry.requests=240;entry.rejectedWithoutBooleanConsent=180;entry.syntheticAdapterCalls=60;entry.outgoingFields=['totalKwh','receivedIntervals','expectedIntervals'];entry.realProviderCalls=0;
});

test.after(()=>{
  report.passed=report.cases.every(row=>row.passed);report.networkAttempts=io;
  report.observedResponsivenessWarnings=report.cases.flatMap(row=>(row.shapes||[]).filter(shape=>shape.mainThreadOver100ms).map(shape=>({case:row.name,shape:shape.name,elapsedMs:shape.elapsedMs,impact:'Synchronous parsing can visibly delay the UI; slower devices need their own measurement.'})));
  if(process.env.EAA_SECURITY_REPORT==='1'){
    if(!/^\d+\.\d+\.\d+$/.test(report.version))throw Error('Invalid version for report path');
    const out=path.join(ROOT,'output','Angriff-Last-'+report.version);fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'Angriff-Last.json'),JSON.stringify(report,null,2)+'\n');
  }
});
