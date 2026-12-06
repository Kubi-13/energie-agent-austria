const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const NOW=Date.parse('2026-12-04T12:00:00Z');
function fixture(){
  const c={Intl,Date,fetch:()=>{throw Error('Network forbidden');}};vm.createContext(c);
  for(const name of ['day-analysis','comfort-analysis','agent-port','source-registry','local-store','local-service'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),c);
  return c;
}
function household(c,now=NOW){
  const data=c.EnergyLocalStore.blank();
  data.meterId='AT'+'0'.repeat(31);data.contract.supplier='Erfundener Testanbieter';
  data.entries=c.EnergyComfort.exampleHistory(now).days.map(day=>{
    const own=JSON.parse(JSON.stringify(day));delete own.demo;
    return {sourceId:'wienernetze.experimentalapi',receivedAt:now,day:own};
  });return data;
}
function service(c,store,clock=()=>NOW){return c.EnergyLocalService.create({store,clock,registry:{listSources:()=>[]}});}

test('Old profiles receive safe defaults; new preferences reject invalid types, plans and dates',()=>{
  const c=fixture(),old=household(c);delete old.settings.simpleView;delete old.settings.nightTrial;
  const updated=c.EnergyLocalStore.normalize(old,NOW);
  assert.equal(updated.settings.simpleView,false);assert.equal(updated.settings.nightTrial,null);
  assert.equal(updated.entries.length,14);assert.equal(updated.contract.supplier,old.contract.supplier);
  for(const change of [m=>m.settings.simpleView='yes',m=>m.settings.nightTrial={kind:'other',startDate:'2026-12-04'},
    m=>m.settings.nightTrial={kind:'night-use',startDate:'2026-02-31'},m=>m.settings.nightTrial={kind:'night-use',startDate:'2026-12-05'},
    m=>m.settings.nightTrial={kind:'night-use',startDate:'2026-12-04',apiKey:'synthetic'}]){
    const data=household(c);change(data);assert.throws(()=>c.EnergyLocalStore.normalize(data,NOW));
  }
  let getter=false;const data=household(c);data.settings.nightTrial={kind:'night-use',get startDate(){getter=true;return '2026-12-04';}};
  assert.throws(()=>c.EnergyLocalStore.normalize(data,NOW));assert.equal(getter,false);
});

test('A requested trial stores the plan date and schedules the next Vienna night without storing statistics',()=>{
  const c=fixture(),a=c.EnergyLocalStore.memoryAdapter(),s=c.EnergyLocalStore.create({adapter:a,clock:()=>NOW});
  s.load();s.save(household(c));const app=service(c,s);
  assert.equal(app.load().settings.nightTrial,null);assert.equal(app.snapshot().experiment,null);
  app.saveSettings({simpleView:true});app.startNightTrial();
  assert.equal(a.read(),null);assert.equal(app.snapshot().settings.nightTrial.startDate,'2026-12-04');
  assert.equal(app.snapshot().experiment.status,'collecting');assert.equal(app.snapshot().experiment.observationCount,0);
  assert.equal(app.snapshot().experiment.startDate,'2026-12-05');assert.equal(app.snapshot().experiment.baselineEndDate,'2026-12-03');
  assert.match(app.snapshot().experiment.text,/05\.12\.2026 ab 00:00/);
  assert.throws(()=>app.startNightTrial(),/bereits/);assert.throws(()=>app.saveSettings({nightTrial:null}));
  app.setRemember(true);const saved=JSON.parse(a.read());
  assert.deepEqual(Object.keys(saved.settings.nightTrial).sort(),['kind','startDate']);
  assert.equal(saved.settings.simpleView,true);assert.equal(saved.entries.length,14);
  const reopened=service(c,c.EnergyLocalStore.create({adapter:a,clock:()=>NOW}));
  assert.equal(reopened.load().settings.nightTrial.startDate,'2026-12-04');assert.equal(reopened.snapshot().settings.simpleView,true);
  reopened.saveSettings({agentEnabled:false});assert.equal(reopened.snapshot().experiment,null);
  reopened.stopNightTrial();assert.equal(reopened.snapshot().settings.nightTrial,null);
  assert.throws(()=>reopened.startNightTrial(),/Agenten/);
  reopened.clear();assert.equal(a.read(),null);assert.equal(reopened.snapshot().settings.simpleView,false);
});

test('Trial start uses the Vienna calendar even when UTC still names the previous day',()=>{
  const c=fixture(),now=Date.parse('2026-12-04T23:30:00Z');
  const store=c.EnergyLocalStore.create({clock:()=>now});store.load();store.save(household(c,now));
  const app=service(c,store,()=>now);
  const snapshot=app.startNightTrial();assert.equal(snapshot.settings.nightTrial.startDate,'2026-12-05');
  assert.equal(snapshot.experiment.startDate,'2026-12-06');assert.equal(snapshot.experiment.baselineEndDate,'2026-12-04');
});

test('Delayed observation data cannot turn the already elapsed start night into an observation',()=>{
  const c=fixture(), started=Date.parse('2026-12-04T10:00:00Z');
  let now=started;
  const store=c.EnergyLocalStore.create({clock:()=>now});store.load();store.save(household(c,now));
  const app=service(c,store,()=>now);
  assert.equal(app.startNightTrial().experiment.startDate,'2026-12-05');
  now=Date.parse('2026-12-12T12:00:00Z');
  const later=household(c,now).entries.filter(entry=>entry.day.date>='2026-12-04');
  for(const entry of later)for(const row of entry.day.intervals)row.kwh=entry.day.date==='2026-12-04'?100:.125;
  const model=store.maintain().data;
  store.save({...model,entries:[...model.entries,...later.slice(0,-1)]});
  const delayed=app.snapshot().experiment;
  assert.equal(delayed.status,'missing-data');assert.equal(delayed.observationCount,6);assert.equal(delayed.observationKwh,null);
  store.save({...model,entries:[...model.entries,...later]});
  const complete=app.snapshot().experiment;
  assert.equal(complete.status,'available');assert.equal(complete.observationCount,7);
  assert.equal(complete.startDate,'2026-12-05');assert.equal(complete.endDate,'2026-12-11');
  assert.equal(complete.observationKwh,2.5);
});

test('A personal trial cannot silently begin without a complete measured baseline',()=>{
  const c=fixture(),store=c.EnergyLocalStore.create({clock:()=>NOW}),app=service(c,store);
  assert.equal(app.load().trialEligibility.canStart,false);assert.throws(()=>app.startNightTrial(),/sieben vollständigen/);
  const model=household(c);model.entries.at(-1).day.intervals[0].quality='unknown';store.save(model);
  assert.equal(app.snapshot().trialEligibility.baselineCount,6);assert.throws(()=>app.startNightTrial());
  assert.equal(app.snapshot().settings.nightTrial,null);assert.equal(app.snapshot().days.length,14);
});

test('A start across Vienna midnight binds the baseline check to the date actually saved',()=>{
  const c=fixture(),before=Date.parse('2026-12-04T22:59:59Z'),after=Date.parse('2026-12-04T23:00:00Z');
  for(let changeAfter=0;changeAfter<12;changeAfter++){
    let active=false,calls=0;
    const clock=()=>active&&calls++>=changeAfter?after:before;
    const store=c.EnergyLocalStore.create({clock});store.load();store.save(household(c,before));
    const app=service(c,store,clock);app.load();active=true;
    let result=null;try {result=app.startNightTrial();} catch(error){assert.match(error.message,/sieben vollständigen/);}
    if(result){assert.equal(result.settings.nightTrial.startDate,'2026-12-04');assert.equal(result.experiment.baselineCount,7);}
    else assert.equal(app.snapshot().settings.nightTrial,null);
  }
});

test('Storage failures leave display preference and trial unchanged and do not claim a saved plan',()=>{
  const c=fixture();let raw=null,broken=false;
  const store=c.EnergyLocalStore.create({clock:()=>NOW,adapter:{read:()=>raw,remove:()=>{raw=null;},write:t=>{if(broken)throw Error('Full');raw=t;}}});
  const app=service(c,store);app.load();store.save(household(c));app.setRemember(true);const before=raw;broken=true;
  assert.throws(()=>app.saveSettings({simpleView:true}));assert.throws(()=>app.startNightTrial());
  assert.equal(raw,before);assert.equal(app.snapshot().settings.simpleView,false);assert.equal(app.snapshot().settings.nightTrial,null);
});

test('Sample comfort and trial remain separate from a remembered personal plan and use the exact displayed comparison pair',()=>{
  const c=fixture(),a=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter:a,clock:()=>NOW});
  store.load();store.save(household(c));const app=service(c,store);app.setRemember(true);app.startNightTrial();
  const before=a.read();app.example();app.saveSettings({simpleView:true});const trial=app.startNightTrial();
  assert.equal(trial.experiment.status,'available');assert.equal(trial.experiment.demo,true);
  assert.equal(trial.briefing.items.length,3);assert.equal(trial.briefing.week.status,'available');
  assert.equal(trial.settings.nightTrial.startDate,'2026-11-27');assert.equal(a.read(),before);
  const generated=c.EnergyComfort.exampleHistory(NOW),pair=c.EnergyDayAnalysis.examplePair(NOW);
  const days=generated.days.map(day=>day.date===pair.day.date?pair.day:day.date===pair.referenceDay.date?pair.referenceDay:day);
  const expected=c.EnergyComfort.experiment({days,startDate:generated.startDate,now:NOW});
  assert.equal(trial.experiment.baselineKwh,expected.baselineKwh);
  app.stopNightTrial();assert.equal(a.read(),before);
  const own=app.leaveExample();assert.equal(own.settings.simpleView,false);assert.equal(own.settings.nightTrial.startDate,'2026-12-04');
});

test('Standalone Android/demo controls use only a fresh RAM model and a new mount forgets them',()=>{
  const c=fixture();let accesses=0;
  const options={registry:{listSources:()=>[]},clock:()=>NOW,store:{load(){accesses++;throw Error('Old household touched');}}};
  const app=c.EnergyLocalService.createDemo(options);
  app.saveSettings({simpleView:true});assert.throws(()=>app.startNightTrial(),/Beispieltag/);
  app.example();const started=app.startNightTrial();assert.equal(started.settings.simpleView,true);assert.equal(started.experiment.status,'available');
  app.saveSettings({agentEnabled:false});assert.equal(app.snapshot().experiment,null);
  app.stopNightTrial();assert.equal(app.snapshot().settings.nightTrial,null);
  assert.throws(()=>app.saveSettings({priceCt:25}));assert.equal(accesses,0);
  const fresh=c.EnergyLocalService.createDemo(options).load();assert.equal(fresh.settings.simpleView,false);assert.equal(fresh.settings.nightTrial,null);
});

test('Retention removes old measurements without keeping a hidden trial baseline',()=>{
  const c=fixture(),a=c.EnergyLocalStore.memoryAdapter();let now=Date.parse('2026-12-05T12:00:00Z');
  const store=c.EnergyLocalStore.create({adapter:a,clock:()=>now});store.load();const model=household(c);
  model.entries.push(household(c,now).entries.at(-1));
  model.settings.nightTrial={kind:'night-use',startDate:'2026-11-27'};store.save(model);store.setRemember(true);
  const app=service(c,store,()=>now);const restored=app.load().experiment;
  assert.equal(restored.status,'available');assert.equal(restored.startDate,'2026-11-28');assert.equal(restored.baselineEndDate,'2026-11-26');
  now+=40*86400000;assert.equal(app.snapshot().experiment.status,'missing-data');
  assert.equal(app.snapshot().days.length,0);assert.equal(JSON.parse(a.read()).entries.length,0);
  assert.deepEqual(Object.keys(JSON.parse(a.read()).settings.nightTrial).sort(),['kind','startDate']);
});
