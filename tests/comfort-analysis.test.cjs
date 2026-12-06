const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
let io=0;
const denied=()=>{io++;throw Error('I/O forbidden');};
const context=vm.createContext({Intl,Date,fetch:denied,XMLHttpRequest:denied,localStorage:{getItem:denied,setItem:denied},navigator:{sendBeacon:denied}});
for(const name of ['day-analysis','comfort-analysis'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),context);
const C=context.EnergyComfort,A=context.EnergyDayAnalysis,NOW=Date.parse('2026-12-04T12:00:00Z');
const copy=value=>JSON.parse(JSON.stringify(value));
const shift=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
function day(date,kwh=.25){
  const b=A.bounds(date),intervals=[];
  for(let start=b.start;start<b.end;start+=900000)intervals.push({start,end:start+900000,kwh,quality:'measured'});
  return {date,timeZone:'Europe/Vienna',...b,intervals,complete:true,receivedIntervals:intervals.length,missingIntervals:0};
}
function history(startDate='2026-11-27',before=.25,after=.125){return Array.from({length:14},(_,i)=>day(shift(startDate,i-7),i<7?before:after));}
function numbersNull(result){for(const key of ['baselineKwh','observationKwh','deltaKwh','percentageChange'])assert.equal(result[key],null,key);}
test('a complete L2 or L3 day never yields weekly savings or night advice and the briefing explains its quality',()=>{
  for(const [quality,label] of [['substitute',/Ersatzwerte/],['provisional',/Vorläufige/],['unknown',/unbestätigt/]]){
    const days=history();for(const row of days.at(-1).intervals)row.quality=quality;
    const before=JSON.stringify(days),briefing=C.briefing({day:days.at(-1),days,now:NOW}),trial=C.experiment({days,startDate:'2026-11-27',now:NOW});
    assert.equal(briefing.week.status,'unknown-quality');numbersNull(briefing.week);assert.match(briefing.items[0].text,label);
    assert.doesNotMatch(briefing.items[2].text,/waren es|eingeschaltet|weniger|mehr/);assert.equal(trial.status,'unknown-quality');numbersNull(trial);
    assert.equal(JSON.stringify(days),before);assert.equal(io,0);
  }
});

test('Briefing has exactly three statements about selected date, two real weeks and a local hint',()=>{
  const days=history(),value=C.briefing({day:days.at(-1),days,now:NOW});
  assert.deepEqual(copy(value.items.map(row=>row.id)),['day','week','hint']);
  assert.match(value.items[0].title,/03\.12\.2026/);assert.match(value.items[0].text,/12 kWh/);assert.match(value.items[0].text,/96 von 96/);
  assert.equal(value.week.status,'available');assert.equal(value.week.unit,'kWh / 7 Tage');
  assert.equal(value.week.baselineKwh,168);assert.equal(value.week.observationKwh,84);assert.equal(value.week.deltaKwh,-84);
  assert.equal(value.week.percentageChange,-50);assert.match(value.items[1].text,/insgesamt/);assert.match(value.items[2].text,/00:00 bis 05:00/);
  assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.items)&&Object.isFrozen(value.week));
});

test('One prior weekday is never presented as a completed week',()=>{
  const days=[day('2026-12-03'),day('2026-11-26')],value=C.briefing({day:days[0],days,now:NOW});
  assert.equal(value.week.status,'missing-data');assert.equal(value.week.baselineCount,1);assert.equal(value.week.observationCount,1);numbersNull(value.week);
  assert.match(value.items[1].text,/je 7 vollständige/);assert.ok(!value.items[1].text.includes('168'));
  const disabled=C.briefing({day:days[0],days,now:NOW,agentEnabled:false});
  assert.match(disabled.items[2].title,/ausgeschaltet/);assert.ok(!disabled.items[2].text.includes('eingeschaltet bleibt'));
});

test('No data and incomplete selected dates remain distinct from zero consumption',()=>{
  assert.equal(C.briefing({now:NOW}).items.length,3);
  const value=day('2026-12-03');value.intervals.splice(0,1);value.receivedIntervals--;value.missingIntervals++;value.complete=false;
  const brief=C.briefing({day:value,days:[value],now:NOW});
  assert.match(brief.items[0].text,/Summe der vorhandenen Werte/);assert.match(brief.items[0].text,/95 von 96/);
  assert.equal(brief.week.status,'incomplete');numbersNull(brief.week);
  assert.ok(!brief.items[2].text.includes('waren es'));
  const zero=day('2026-12-03',0);assert.match(C.briefing({day:zero,now:NOW}).items[0].text,/Tagesverbrauch: 0 kWh/);
});

test('Night experiment compares seven complete nights as daily averages, not totals',()=>{
  const days=history(),value=C.experiment({days,startDate:'2026-11-27',now:NOW});
  assert.equal(value.status,'available');assert.equal(value.baselineCount,7);assert.equal(value.observationCount,7);
  assert.equal(value.baselineKwh,5);assert.equal(value.observationKwh,2.5);assert.equal(value.deltaKwh,-2.5);assert.equal(value.percentageChange,-50);
  assert.equal(value.unit,'kWh / Nacht (Durchschnitt)');assert.equal(value.baselineStartDate,'2026-11-20');assert.equal(value.endDate,'2026-12-03');
  assert.match(value.text,/durchschnittlich 5 kWh pro Nacht/);assert.match(value.text,/keinen bewiesenen Effekt/);assert.match(value.text,/garantierte Ersparnis/);
  assert.equal(io,0);
});

test('Night experiment ignores changes at and after 05:00 and uses Vienna local hours',()=>{
  const days=history('2026-11-27',.1,.1),format=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vienna',hour:'2-digit',hourCycle:'h23'});
  for(const value of days.slice(7))for(const row of value.intervals)if(Number(format.format(row.start))>=5)row.kwh=100;
  const value=C.experiment({days,startDate:'2026-11-27',now:NOW});
  assert.equal(value.status,'available');assert.equal(value.deltaKwh,0);
  assert.ok(Math.abs(value.baselineKwh-2)<1e-10);
});

test('Current and future days never finish a trial, even with fabricated complete readings',()=>{
  const days=history(),value=C.experiment({days,startDate:'2026-11-27',now:Date.parse('2026-12-03T22:59:59Z')});
  assert.equal(value.status,'collecting');assert.equal(value.observationCount,6);numbersNull(value);
  assert.equal(C.experiment({days,startDate:'2026-11-27',now:Date.parse('2026-12-03T23:00:00Z')}).status,'available');
  const future=C.experiment({days:history('2026-12-10'),startDate:'2026-12-10',now:NOW});
  assert.equal(future.status,'collecting');assert.equal(future.observationCount,0);numbersNull(future);
  const brief=C.briefing({day:day('2026-12-04'),now:NOW});assert.match(brief.items[0].text,/noch nicht abgeschlossen/);
});

test('Missing days and measurement uncertainty prevent comparison even if nights alone exist',()=>{
  const missing=history();missing.splice(2,1);
  assert.equal(C.experiment({days:missing,startDate:'2026-11-27',now:NOW}).status,'missing-data');
  for(const [mutate,status] of [
    [d=>{d.intervals.pop();d.receivedIntervals--;d.missingIntervals++;d.complete=false;},'incomplete'],
    [d=>{d.intervals.at(-1).quality='unknown';},'unknown-quality']
  ]){
    const days=history();mutate(days[1]);const result=C.experiment({days,startDate:'2026-11-27',now:NOW});
    assert.equal(result.status,status);assert.equal(result.baselineCount,6);numbersNull(result);
  }
});

test('Spring and autumn DST have four/six-hour night windows and incomparable totals',()=>{
  for(const [startDate,now] of [['2026-03-26','2026-04-04T12:00:00Z'],['2026-10-22','2026-10-31T12:00:00Z']]){
    const days=history(startDate),time=Date.parse(now),result=C.experiment({days,startDate,now:time});
    assert.equal(result.status,'different-duration');assert.equal(result.baselineCount,7);assert.equal(result.observationCount,7);numbersNull(result);
    const week=C.briefing({day:days.at(-1),days,now:time}).week;assert.equal(week.status,'different-duration');numbersNull(week);
  }
});

test('Duplicate dates, contradictory selected days and mixed provenance fail closed',()=>{
  const days=history();
  assert.equal(C.experiment({days:[...days,days[0]],startDate:'2026-11-27',now:NOW}).status,'duplicate-days');
  const mixed=copy(days);mixed[0].demo=true;
  assert.equal(C.experiment({days:mixed,startDate:'2026-11-27',now:NOW}).status,'provenance-mismatch');
  const selected=copy(days.at(-1));selected.intervals[0].kwh=9;
  assert.equal(C.briefing({day:selected,days,now:NOW}).week.status,'invalid-data');
  const reordered=Object.fromEntries(Object.entries(days.at(-1)).reverse());reordered.intervals=[...reordered.intervals].reverse();
  assert.equal(C.briefing({day:reordered,days,now:NOW}).week.status,'available');
});

test('Zero reference yields finite energy difference and no invented percentage',()=>{
  const raised=C.experiment({days:history('2026-11-27',0,.1),startDate:'2026-11-27',now:NOW});
  assert.equal(raised.status,'available');assert.equal(raised.baselineKwh,0);assert.equal(raised.percentageChange,null);assert.ok(Number.isFinite(raised.deltaKwh));
  const same=C.experiment({days:history('2026-11-27',0,0),startDate:'2026-11-27',now:NOW});
  assert.equal(same.status,'available');assert.equal(same.deltaKwh,0);assert.match(same.text,/Differenz beträgt 0/);
});

test('Invalid date, nonfinite values, overly large inputs and getters cannot produce a result',()=>{
  const days=history();let called=0;
  for(const value of [null,[],{startDate:'2026-02-30'},{startDate:'2026-1-01'},{startDate:'bad'},{startDate:17},{startDate:'2026-11-27',now:NaN},
    {startDate:'2026-11-27',days:Array(33).fill(days[0])},{startDate:'2026-11-27',days:[null]},
    {startDate:'2026-11-27',url:'https://example.invalid'},Object.defineProperty({},'startDate',{get(){called++;return '2026-11-27';}})]){
    const result=C.experiment(value);assert.equal(result.status,'invalid-data');numbersNull(result);
  }
  for(const invalid of [NaN,Infinity,null,-1]){
    const invalidDays=copy(days);invalidDays[0].intervals[0].kwh=invalid;
    assert.equal(C.experiment({days:invalidDays,startDate:'2026-11-27',now:NOW}).status,'invalid-data');
  }
  const getter=copy(days);Object.defineProperty(getter[0].intervals[0],'kwh',{get(){called++;return 1;}});
  assert.equal(C.experiment({days:getter,startDate:'2026-11-27',now:NOW}).status,'invalid-data');
  const coercion=copy(days);coercion[0].intervals[0].start={valueOf(){called++;return 1;}};
  assert.equal(C.experiment({days:coercion,startDate:'2026-11-27',now:NOW}).status,'invalid-data');
  assert.equal(called,0);assert.equal(io,0);
});

test('Example history is independent, fully fictional, bounded and consistent with current example day',()=>{
  const result=C.exampleHistory(NOW);assert.equal(result.days.length,14);assert.equal(result.startDate,'2026-11-27');assert.equal(result.endDate,'2026-12-03');
  assert.deepEqual(copy(result.days.at(-1)),copy(A.example(NOW)));
  for(const value of result.days){assert.equal(value.demo,true);assert.ok(A.validateDay(value));assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.intervals));}
  const trial=C.experiment({...result,now:NOW});assert.equal(trial.status,'invalid-data','caller must pass only declared options');
  const correct=C.experiment({days:result.days,startDate:result.startDate,now:NOW});assert.equal(correct.status,'available');assert.ok(correct.deltaKwh<0);assert.equal(correct.demo,true);assert.match(correct.text,/erfunden/);
  assert.equal(C.experiment({now:NOW}).status,'not-started');
  assert.equal(C.experiment({startDate:null,now:NOW}).status,'not-started');
});

test('Immutable inputs stay unchanged and valid 32-day retention is accepted',()=>{
  const trial=history(),extra=Array.from({length:18},(_,i)=>day(shift('2026-11-20',-i-1))),all=[...extra,...trial],before=JSON.stringify(all);
  all.forEach(value=>{value.intervals.forEach(Object.freeze);Object.freeze(value.intervals);Object.freeze(value);});Object.freeze(all);
  const result=C.experiment({days:all,startDate:'2026-11-27',now:NOW});assert.equal(result.status,'available');assert.equal(JSON.stringify(all),before);assert.equal(io,0);
});
