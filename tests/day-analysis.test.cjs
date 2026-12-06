const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {Intl, Date}; vm.createContext(context);
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../dist/modules/day-analysis.js'), 'utf8'), context);
const api = context.EnergyDayAnalysis;
function day(date) {
  const b = api.bounds(date), intervals = [];
  for (let start = b.start; start < b.end; start += 900000) intervals.push({start, end: start + 900000, kwh: 0.25, quality:'measured'});
  return {date, timeZone:'Europe/Vienna', ...b, intervals, complete:true, receivedIntervals:intervals.length, missingIntervals:0};
}
test('Only explicit documented method mapping converts L1/L2/L3; raw and unrelated codes are never stored qualities',()=>{
  for(const [code,quality] of [['L1','measured'],['L2','substitute'],['L3','provisional']]){
    assert.equal(api.qualityFromMeteringMethod(code),quality);
    const raw=day('2026-12-01');raw.intervals[0].quality=code;assert.throws(()=>api.validateDay(raw));
  }
  for(const value of ['VAL','EST','L4','l1',' L1','L1 ',null,{},1,'measured','__proto__'])assert.equal(api.qualityFromMeteringMethod(value),'unknown');
});
test('Quality summary counts received values independently from gaps and preserves Vienna DST day lengths',()=>{
  for(const [date,count] of [['2026-03-29',92],['2026-10-25',100],['2026-12-01',96]]){
    const d=day(date),measured=api.summarize(d).qualitySummary;
    assert.deepEqual(JSON.parse(JSON.stringify(measured)),{status:'measured',measuredCount:count,substituteCount:0,provisionalCount:0,unknownCount:0,totalCount:count,allMeasured:true,usableForPatternAdvice:true});
    d.intervals.pop();d.receivedIntervals--;d.missingIntervals++;d.complete=false;
    const partial=api.summarize(d);assert.equal(partial.qualitySummary.allMeasured,true);assert.equal(partial.qualitySummary.usableForPatternAdvice,false);assert.equal(partial.qualitySummary.totalCount,count-1);assert.equal(partial.peakKw,null);assert.equal(partial.peakStart,null);
    assert.equal(partial.insights.some(row=>/Nacht|Höchster/.test(row.title)),false);
    d.intervals=[];d.receivedIntervals=0;d.missingIntervals=count;
    const empty=api.summarize(d).qualitySummary;assert.equal(empty.status,'empty');assert.equal(empty.totalCount,0);assert.equal(empty.allMeasured,false);assert.equal(empty.usableForPatternAdvice,false);
  }
});
test('L2 and L3 stay visible estimates without safe load advice; L3 and unknown never become a cost estimate',()=>{
  for(const quality of ['substitute','provisional','unknown']){
    const d=day('2026-12-01');for(const row of d.intervals)row.quality=quality;
    const before=JSON.stringify(d),report=api.summarize(d,30);
    assert.equal(JSON.stringify(d),before);assert.equal(report.totalKwh,24);assert.equal(report.complete,true);
    assert.equal(report.qualitySummary.status,quality);assert.equal(report.qualitySummary[quality+'Count'],96);
    assert.equal(report.qualitySummary.usableForPatternAdvice,false);assert.equal(report.qualitySummary.allMeasured,false);
    assert.equal(report.peakKw,null);assert.equal(report.peakStart,null);
    assert.equal(report.insights.some(row=>/Nacht|Höchster/.test(row.title)),false);
    if(quality==='substitute')assert.equal(report.estimatedCostEur,7.2);else assert.equal(report.estimatedCostEur,null);
    assert.equal(api.comparePreviousWeek(d,day('2026-11-24')).status,'unknown-quality');
  }
  const mixed=day('2026-12-01');mixed.intervals[0].quality='substitute';mixed.intervals[1].quality='provisional';mixed.intervals[2].quality='unknown';
  const report=api.summarize(mixed,30);assert.equal(report.qualitySummary.status,'mixed');assert.equal(report.qualitySummary.measuredCount,93);assert.equal(report.qualitySummary.substituteCount,1);assert.equal(report.qualitySummary.provisionalCount,1);assert.equal(report.qualitySummary.unknownCount,1);assert.equal(report.estimatedCostEur,null);
});
test('Vienna calendar days include both changes of clock, not a fixed 96 values', () => {
  for (const [date, count] of [['2026-03-29',92],['2026-10-25',100],['2026-12-01',96]]) {
    const result = api.summarize(day(date), 30);
    assert.equal(result.expectedIntervals, count); assert.equal(result.slots.length,count);
    assert.equal(result.totalKwh,count/4); assert.equal(result.peakKw,1); assert.ok(Math.abs(result.estimatedCostEur-count/4*0.3)<1e-10);
  }
});
test('Yesterday follows Vienna midnight even when UTC still has the preceding date', () => {
  assert.equal(api.yesterday(Date.parse('2026-12-01T23:30:00Z')),'2026-12-01');
  assert.equal(api.yesterday(Date.parse('2026-03-29T22:30:00Z')),'2026-03-29');
  const viennaAfterMidnight = Date.parse('2026-03-29T22:30:00Z');
  assert.equal(api.daysAgo('2026-03-30', viennaAfterMidnight), 0);
  assert.equal(api.daysAgo('2026-03-29', viennaAfterMidnight), 1);
  assert.equal(api.daysAgo('2026-03-28', viennaAfterMidnight), 2);
});
test('Missing readings are gaps, zero is real data, empty days are not zero', () => {
  const d=day('2026-12-01'); d.intervals.splice(1,1); d.receivedIntervals--; d.missingIntervals++; d.complete=false;
  d.intervals[0].kwh=0;
  const result=api.summarize(d);
  assert.equal(result.slots[0].kwh,0); assert.equal(result.slots[1].kwh,null);
  assert.equal(result.complete,false); assert.equal(result.totalKwh,23.5); assert.equal(result.estimatedCostEur,null);
  assert.equal(result.insights.some(i=>i.title==='Ein Blick auf die Nacht'),false);
  d.intervals=[]; d.receivedIntervals=0; d.missingIntervals=96;
  const empty=api.summarize(d,0);
  assert.equal(empty.totalKwh,null); assert.equal(empty.peakKw,null); assert.equal(empty.estimatedCostEur,null);
});
test('Conflicting, impossible or misaligned intervals and lying completeness fail closed', () => {
  for (const mutate of [d=>d.intervals.push(d.intervals[0]), d=>d.intervals[0].kwh=-1,
    d=>d.intervals[0].kwh=NaN, d=>d.intervals[0].start++,d=>d.intervals[0].end++,
    d=>d.start+=3600000,d=>d.expectedIntervals=92,d=>d.missingIntervals=1,d=>d.complete=false,
    d=>d.intervals[0].quality='secret',d=>d.date='2026-02-30']) {
    const d=day('2026-12-01'); mutate(d); assert.throws(()=>api.summarize(d));
  }
});
test('Demo is explicit, finite and DST-correct; uncertain quality is visible', () => {
  const d=api.example(Date.parse('2026-10-26T11:00:00Z'));
  assert.equal(d.demo,true); assert.equal(d.date,'2026-10-25'); assert.equal(d.intervals.length,100);
  d.intervals[0].quality='unknown';
  assert.ok(api.summarize(d).insights.some(i=>i.title==='Qualität prüfen'));
  assert.equal(api.summarize(d,'30').estimatedCostEur,null);
});

function scaledDay(date, factor) {
  const result = day(date);
  result.intervals.forEach(row => {row.kwh *= factor;});
  return result;
}
function expectUnavailable(result, status, referenceDate = '2026-11-24') {
  assert.equal(result.status, status);
  assert.equal(result.referenceDate, referenceDate);
  for (const field of ['currentTotalKwh', 'referenceTotalKwh', 'deltaKwh', 'percentageChange']) assert.equal(result[field], null);
}

test('Previous week means seven calendar dates across DST, year and leap-day boundaries', () => {
  for (const [date, expected] of [
    ['2026-03-29', '2026-03-22'], ['2026-03-30', '2026-03-23'],
    ['2026-10-25', '2026-10-18'], ['2026-10-26', '2026-10-19'],
    ['2027-01-03', '2026-12-27'], ['2024-03-04', '2024-02-26']
  ]) assert.equal(api.previousWeekDate(date), expected);
  for (const invalid of [null, 0, '2026-2-01', '2026-02-30', '2026-12-01T00:00:00Z', '0000-01-01']) {
    assert.throws(() => api.previousWeekDate(invalid));
  }
});

test('Previous-week comparison returns raw totals and signed changes without mutating days', () => {
  const current = scaledDay('2026-12-01', 1.5), reference = day('2026-11-24');
  for (const value of [current, reference]) {
    value.intervals.forEach(Object.freeze);
    Object.freeze(value.intervals);
    Object.freeze(value);
  }
  const result = api.comparePreviousWeek(current, reference);
  assert.equal(result.status, 'available');
  assert.equal(result.referenceDate, '2026-11-24');
  assert.equal(result.currentTotalKwh, 36);
  assert.equal(result.referenceTotalKwh, 24);
  assert.equal(result.deltaKwh, 12);
  assert.equal(result.percentageChange, 50);
  const lower = api.comparePreviousWeek(scaledDay('2026-12-01', .5), reference);
  assert.equal(lower.deltaKwh, -12);
  assert.equal(lower.percentageChange, -50);
});

test('A measured zero is comparable, a zero baseline has no percentage, and missing is not zero', () => {
  const zero = scaledDay('2026-12-01', 0), referenceZero = scaledDay('2026-11-24', 0);
  const lower = api.comparePreviousWeek(zero, day('2026-11-24'));
  assert.equal(lower.status, 'available');
  assert.equal(lower.currentTotalKwh, 0);
  assert.equal(lower.deltaKwh, -24);
  assert.equal(lower.percentageChange, -100);
  const raised = api.comparePreviousWeek(day('2026-12-01'), referenceZero);
  assert.equal(raised.status, 'available');
  assert.equal(raised.deltaKwh, 24);
  assert.equal(raised.referenceTotalKwh, 0);
  assert.equal(raised.percentageChange, null);
  const unchanged = api.comparePreviousWeek(zero, referenceZero);
  assert.equal(unchanged.status, 'available');
  assert.equal(unchanged.deltaKwh, 0);
  assert.equal(unchanged.percentageChange, null);
  expectUnavailable(api.comparePreviousWeek(zero), 'missing-reference');
  expectUnavailable(api.comparePreviousWeek(zero, null), 'missing-reference');
  expectUnavailable(api.comparePreviousWeek(zero, 0), 'invalid-data');
  const missing = day('2026-11-24');
  missing.intervals = []; missing.receivedIntervals = 0; missing.missingIntervals = 96; missing.complete = false;
  expectUnavailable(api.comparePreviousWeek(zero, missing), 'incomplete');
});

test('Both DST dates and a DST reference are excluded, but equal-length days across a clock change work', () => {
  for (const [date, reference] of [
    ['2026-03-29', '2026-03-22'], ['2026-04-05', '2026-03-29'],
    ['2026-10-25', '2026-10-18'], ['2026-11-01', '2026-10-25']
  ]) expectUnavailable(api.comparePreviousWeek(day(date), day(reference)), 'different-duration', reference);
  for (const [date, reference] of [['2026-03-30', '2026-03-23'], ['2026-10-26', '2026-10-19']]) {
    const currentDay = day(date), referenceDay = day(reference);
    assert.notEqual(currentDay.start - referenceDay.start, 7 * 86400000);
    assert.equal(api.comparePreviousWeek(currentDay, referenceDay).status, 'available');
  }
});

test('Either incomplete day or unconfirmed measurement quality prevents numerical comparison', () => {
  for (const index of [0, 1]) {
    const pair = [day('2026-12-01'), day('2026-11-24')];
    const incomplete = pair[index];
    incomplete.intervals.splice(8, 1); incomplete.receivedIntervals--; incomplete.missingIntervals++; incomplete.complete = false;
    expectUnavailable(api.comparePreviousWeek(...pair), 'incomplete');
    const qualityPair = [day('2026-12-01'), day('2026-11-24')];
    qualityPair[index].intervals[8].quality = 'unknown';
    expectUnavailable(api.comparePreviousWeek(...qualityPair), 'unknown-quality');
  }
});

test('Comparison accepts only the exact reference date and matching explicit example provenance', () => {
  for (const reference of ['2026-11-25', '2026-11-17', '2026-12-08']) {
    expectUnavailable(api.comparePreviousWeek(day('2026-12-01'), day(reference)), 'wrong-reference');
  }
  const current = day('2026-12-01'), reference = day('2026-11-24');
  current.demo = true;
  expectUnavailable(api.comparePreviousWeek(current, reference), 'provenance-mismatch');
  reference.demo = true;
  assert.equal(api.comparePreviousWeek(current, reference).status, 'available');
  delete current.demo;
  expectUnavailable(api.comparePreviousWeek(current, reference), 'provenance-mismatch');
  reference.demo = false;
  assert.equal(api.comparePreviousWeek(current, reference).status, 'available');
  for (const flag of ['true', 1, null, undefined]) {
    reference.demo = flag;
    expectUnavailable(api.comparePreviousWeek(current, reference), 'invalid-data');
  }
  const inheritedDemo = Object.assign(Object.create({demo: true}), day('2026-11-24'));
  expectUnavailable(api.comparePreviousWeek(current, inheritedDemo), 'invalid-data');
});

test('Contradictory or invalid current and reference records never return comparison numbers', () => {
  for (const index of [0, 1]) {
    for (const mutate of [
      value => {value.intervals[0].kwh = null;}, value => {value.intervals[0].kwh = Infinity;},
      value => {value.intervals.push(value.intervals[0]);}, value => {value.complete = false;},
      value => {value.missingIntervals = 1;}, value => {value.end += 3600000;}
    ]) {
      const pair = [day('2026-12-01'), day('2026-11-24')];
      mutate(pair[index]);
      expectUnavailable(api.comparePreviousWeek(...pair), 'invalid-data');
    }
  }
  expectUnavailable(api.comparePreviousWeek(null, day('2026-11-24')), 'invalid-data', null);
  const invalidDate = day('2026-12-01'); invalidDate.date = '2026-02-30';
  expectUnavailable(api.comparePreviousWeek(invalidDate, day('2026-11-24')), 'invalid-data', null);
});

test('A positive but extremely small baseline cannot expose an infinite percentage', () => {
  const reference = day('2026-11-24');
  reference.intervals.forEach(row => {row.kwh = Number.MIN_VALUE;});
  const result = api.comparePreviousWeek(day('2026-12-01'), reference);
  assert.equal(result.status, 'available');
  assert.ok(result.referenceTotalKwh > 0);
  assert.ok(Number.isFinite(result.deltaKwh));
  assert.equal(result.percentageChange, null);
});
