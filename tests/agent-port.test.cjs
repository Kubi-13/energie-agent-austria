const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function setup(){const c={Intl,Date};vm.createContext(c);for(const n of ['day-analysis','agent-port'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+n+'.js'),'utf8'),c);return c;}
test('A disabled local agent provides no hints; arithmetic remains available',()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example(),off=c.EnergyAgentPort.local(d,{enabled:false});
  assert.equal(off.insights.length,0);assert.ok(off.totalKwh>0);assert.ok(c.EnergyAgentPort.local(d).insights.length>0);
});
test('External analysis has no configured provider and requires explicit per-call confirmation',async()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example();assert.equal(c.EnergyAgentPort.createExternal().available,false);
  await assert.rejects(c.EnergyAgentPort.createExternal().analyze(d,{confirmed:true}));
  let calls=0;const api=c.EnergyAgentPort.createExternal(async()=>{calls++;return {insights:[]};});
  await assert.rejects(api.analyze(d));await assert.rejects(api.analyze(d,{confirmed:'yes'}));assert.equal(calls,0);
  await api.analyze(d,{confirmed:true});assert.equal(calls,1);await assert.rejects(api.analyze(d));assert.equal(calls,1);
});
test('The external boundary excludes identity/raw intervals and never exposes provider errors or actions',async()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example();d.meterId='private';d.clientSecret='private';let sent;
  const api=c.EnergyAgentPort.createExternal(async payload=>{sent=payload;return {insights:[{title:'Hinweis',text:'Prüfen.',action:'write'}],apiKey:'discard'};});
  const result=await api.analyze(d,{confirmed:true});assert.equal(sent.meterId,undefined);assert.equal(sent.clientSecret,undefined);assert.equal(sent.intervals,undefined);
  assert.equal(result.apiKey,undefined);assert.equal(result.insights[0].action,undefined);
  await assert.rejects(c.EnergyAgentPort.createExternal(async()=>{throw Error('private-key');}).analyze(d,{confirmed:true}),e=>!e.message.includes('private-key'));
});

test('Weekly hints name the actual reference date, explain missing history, and obey the switch',()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example(Date.parse('2026-12-02T12:00:00Z'));
  const reference=c.EnergyDayAnalysis.example(Date.parse('2026-11-25T12:00:00Z'));
  reference.intervals.forEach(row=>{row.kwh/=2;});
  const without=c.EnergyAgentPort.local(d);
  assert.equal(without.comparison.status,'missing-reference');
  assert.match(without.insights.find(i=>i.title==='Vergleich zur Vorwoche').text,/24\. November 2026/);
  const compared=c.EnergyAgentPort.local(d,{referenceDay:reference});
  assert.equal(compared.comparison.status,'available');
  assert.ok(Math.abs(compared.comparison.percentageChange-100)<1e-10);
  const hint=compared.insights.find(i=>i.title==='Vergleich zur Vorwoche');
  assert.match(hint.text,/3,78 kWh \(100 %\) mehr/);
  assert.match(hint.text,/Ursache lässt sich daraus allein nicht bestimmen/);
  assert.doesNotMatch(hint.text,/Euro|€|einsparen|Gerät erkannt/);
  const disabled=c.EnergyAgentPort.local(d,{referenceDay:reference,enabled:false});
  assert.equal(disabled.insights.length,0);
  assert.equal(disabled.comparison.status,'available');
});

test('Zero reference and tiny differences never produce misleading percentages or zero-more wording',()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example(Date.parse('2026-12-02T12:00:00Z'));
  const reference=c.EnergyDayAnalysis.example(Date.parse('2026-11-25T12:00:00Z'));
  reference.intervals.forEach(row=>{row.kwh=0;});
  let hint=c.EnergyAgentPort.local(d,{referenceDay:reference}).insights.find(i=>i.title==='Vergleich zur Vorwoche').text;
  assert.match(hint,/keine Prozentangabe/);assert.doesNotMatch(hint,/%|Infinity|NaN/);
  reference.intervals.forEach((row,index)=>{row.kwh=d.intervals[index].kwh;});
  reference.intervals[0].kwh+=0.0001;
  hint=c.EnergyAgentPort.local(d,{referenceDay:reference}).insights.find(i=>i.title==='Vergleich zur Vorwoche').text;
  assert.match(hint,/ungefähr gleich viel/);assert.doesNotMatch(hint,/kWh mehr|kWh weniger|%/);
});

test('Weekly local comparison never expands the external payload',async()=>{
  const c=setup(),d=c.EnergyDayAnalysis.example(),reference=c.EnergyDayAnalysis.example();let sent;
  const external=c.EnergyAgentPort.createExternal(async payload=>{sent=payload;return {insights:[]};});
  await external.analyze(d,{confirmed:true,referenceDay:reference});
  assert.deepEqual(Object.keys(sent).sort(),['date','timeZone','totalKwh','complete','receivedIntervals','expectedIntervals','peakQuarterAverageKw','energyPriceCt'].sort());
});
