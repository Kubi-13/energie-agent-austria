/* Preparation hints are never a provider capability proof or authorization. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const marker='AT99999900000SYNTHETIC00000000001';
let network=0,storage=0;
const forbidden=()=>{network++;throw Error('Network forbidden');};
const context=vm.createContext({fetch:forbidden,XMLHttpRequest:forbidden,WebSocket:forbidden,navigator:{sendBeacon:forbidden},localStorage:{getItem(){storage++;throw Error('Storage forbidden');},setItem(){storage++;throw Error('Storage forbidden');}}});
for(const name of ['operator-directory','connection-readiness'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),context);
const api=context.EnergyConnectionReadiness;
const options={operatorId:'wienernetze',meterId:marker,deviceType:'IME',portalInterval:'quarter-hour',deliveryFrequency:'day'};
const copy=value=>JSON.parse(JSON.stringify(value));

test('default and missing connection details identify the next simple step without granting access',()=>{
  assert.equal(api.assess().status,'needs-operator');
  assert.equal(api.assess({operatorId:'wienernetze'}).status,'needs-meter');
  const unknown=api.assess({operatorId:'wienernetze',meterId:marker});
  assert.equal(unknown.status,'needs-details');assert.equal(unknown.nextAction,'check-portal');
  assert.equal(unknown.intervalLabel,'Noch nicht bestätigt');assert.equal(unknown.deliveryLabel,'Noch nicht bestätigt');
  assert.doesNotMatch(JSON.stringify(unknown),new RegExp(marker));
});

test('all supplied hints still yield only preparation and never an imported or live source',()=>{
  const data=api.assess(options);
  assert.equal(data.status,'prepared');assert.equal(data.nextAction,'await-approved-access');
  assert.equal(data.evidence,'user-hints');assert.equal(data.connectionConfirmed,false);
  assert.equal(data.canImport,false);assert.equal(data.canReadLive,false);
  assert.match(data.summary,/noch.*zugelassenen Datenzugang/);
  assert.match(data.intervalLabel,/im Portal angegeben/);assert.match(data.deliveryLabel,/angegeben/);
  assert.doesNotMatch(JSON.stringify(data),new RegExp(marker));
});

test('IME alone never confirms quarters or the previous day, while monthly transmission is explicit',()=>{
  const incomplete=api.assess({operatorId:'wienernetze',meterId:marker,deviceType:'IME'});
  assert.equal(incomplete.status,'needs-details');assert.match(incomplete.warnings.join(' '),/tatsächlich.*noch offen/);
  const monthly=api.assess({...options,deliveryFrequency:'month'});
  assert.equal(monthly.status,'prepared');assert.equal(monthly.deliveryLabel,'Monatliche Bereitstellung angegeben');
  assert.match(monthly.warnings.join(' '),/nicht automatisch jeden Vortag/);
  assert.equal(monthly.canReadLive,false);
});

test('IMS is a daily configuration; conflicting quarter-hour hints remain unresolved',()=>{
  const daily=api.assess({...options,deviceType:'IMS',portalInterval:'day'});
  assert.equal(daily.status,'prepared');assert.match(daily.warnings.join(' '),/keine erfundene Viertelstundenkurve/);
  const conflict=api.assess({...options,deviceType:'IMS'});
  assert.equal(conflict.status,'conflicting-details');assert.equal(conflict.nextAction,'verify-details');
  assert.equal(conflict.intervalLabel,'Widersprüchliche Angaben');assert.equal(conflict.canImport,false);
});

test('restricted, communication-unknown and distinct meter cases never silently become normal smartmeter supply',()=>{
  for(const deviceType of ['DSZ','NONSMART','LPZ','PAUSCHAL']){
    const data=api.assess({operatorId:'wienernetze',meterId:marker,deviceType});
    assert.equal(data.status,'limited-data',deviceType);assert.equal(data.nextAction,'verify-details');
    assert.equal(data.canReadLive,false);
  }
  for(const deviceType of ['DSZ','NONSMART','PAUSCHAL'])assert.equal(api.assess({...options,deviceType}).status,'conflicting-details');
  assert.match(api.assess({...options,deviceType:'NONSMART'}).warnings.join(' '),/weder einen fehlenden Smartmeter noch einen defekten Zähler/);
  assert.equal(api.assess({...options,deviceType:'LPZ'}).status,'limited-data');
});

test('all listed Austrian operators remain hints, including unknown models and other operators',()=>{
  for(const entry of context.EnergyOperatorDirectory.entries){
    const data=api.assess({...options,operatorId:entry.id,deviceType:'unknown'});
    assert.equal(data.operatorLabel,entry.label);assert.equal(data.status,'prepared');
    assert.equal(data.connectionConfirmed,false);assert.equal(data.canImport,false);assert.equal(data.canReadLive,false);
  }
  const other=api.assess({...options,operatorId:'other'});
  assert.equal(other.status,'needs-details');assert.match(other.warnings.join(' '),/kein Wiener-Netze-Zugang als Ersatz/);
});

test('the full device, resolution and transmission matrix has no authority or meter disclosure',()=>{
  const statuses=new Set(['needs-operator','needs-meter','needs-details','conflicting-details','limited-data','prepared']);
  for(const deviceType of ['unknown','IME','IMS','DSZ','NONSMART','LPZ','PAUSCHAL'])for(const portalInterval of ['unknown','day','quarter-hour'])for(const deliveryFrequency of ['unknown','day','month']){
    const data=api.assess({...options,deviceType,portalInterval,deliveryFrequency});
    assert.ok(statuses.has(data.status));assert.equal(data.connectionConfirmed,false);assert.equal(data.canImport,false);assert.equal(data.canReadLive,false);
    assert.doesNotMatch(JSON.stringify(data),new RegExp(marker));
  }
  assert.equal(network,0);assert.equal(storage,0);
});

test('malformed, inherited, extra and secret-shaped inputs fail closed without echoing their contents',()=>{
  for(const input of [null,[],true,42,'IME',{operatorId:'EVN-untrusted'},{operatorId:'__proto__'},{meterId:'ATBAD-PRIVATE'},
    {meterId:'ATABCDEFGHIJKABCDEFGHIJKLMNOPQRST'},{meterId:marker.toLowerCase()},{meterId:' '+marker},
    {deviceType:'am550'},{deviceType:'IMN'},{deviceType:'ime'},{portalInterval:'15min'},{deliveryFrequency:'live'},
    {url:'https://private.invalid'},{secret:'DO-NOT-ECHO'},Object.create({operatorId:'wienernetze'}),{[Symbol('private')]:true}]){
    assert.throws(()=>api.assess(input),error=>error.code==='invalid-connection-readiness'&&!/PRIVATE|DO-NOT-ECHO|private\.invalid|ATBAD/.test(error.message));
  }
});

test('getters on any recognized or unknown field never execute',()=>{
  let touched=0;
  for(const key of ['operatorId','meterId','deviceType','portalInterval','deliveryFrequency','secret']){
    const input=Object.defineProperty({},key,{get(){touched++;return 'secret';},enumerable:true});
    assert.throws(()=>api.assess(input),error=>error.code==='invalid-connection-readiness');
  }
  assert.equal(touched,0);
});

test('results are deeply immutable and assessment has no mutable session or clock dependency',()=>{
  const before=copy(api.assess(options)),result=api.assess(options);
  assert.equal(Object.isFrozen(api),true);assert.equal(Object.isFrozen(result),true);assert.equal(Object.isFrozen(result.warnings),true);
  assert.throws(()=>result.warnings.push('forged'));
  try{result.status='connected';}catch{}
  assert.deepEqual(copy(api.assess(options)),before);
  assert.equal(api.assess(Object.assign(Object.create(null),options)).status,'prepared');
});
