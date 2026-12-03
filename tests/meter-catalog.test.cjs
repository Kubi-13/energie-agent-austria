const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/operator-directory.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/meter-catalog.js'),'utf8'),context);
const catalog=context.EnergyMeterCatalog,copy=value=>JSON.parse(JSON.stringify(value));
test('Documented models are separate from transport, credentials and confirmed support',()=>{
  assert.equal(catalog.models('wienernetze').length,7);
  assert.equal(catalog.models('netz-noe').length,5);
  for(const provider of catalog.operators())for(const model of catalog.models(provider.id))for(const platform of ['browser','android','windows-private']){
    const result=catalog.assess({operatorId:provider.id,modelId:model.id,platform});
    assert.equal(result.connectionConfirmed,false);
    assert.equal(result.verifiedAt,'2026-12-03');
    assert.equal(Object.isFrozen(result.routes),true);
    for(const route of result.routes){assert.equal(Object.isFrozen(route),true);assert.ok([null,'portal','api'].includes(route.action));}
  }
});
test('Unknown and other operators never silently receive a Wiener-Netze connection action',()=>{
  for(const id of ['unknown','other','netz-noe']){
    assert.ok(!catalog.assess({operatorId:id}).routes.some(route=>route.action));
  }
  assert.throws(()=>catalog.assess({operatorId:'untrusted-provider'}),e=>e.code==='invalid-meter-selection');
  assert.throws(()=>catalog.assess({operatorId:'netz-noe',modelId:'iskraemeco-am550'}));
});
test('Portal and API paths depend on the operator and actual application runtime, not a guessed model',()=>{
  const base={operatorId:'wienernetze',modelId:'unknown'};
  assert.equal(catalog.assess({...base,platform:'browser'}).routes.find(route=>route.id==='wienernetze.experimentalapi').action,'api');
  for(const platform of ['android','windows-private']){
    const result=catalog.assess({...base,platform});
    assert.equal(result.routes.find(route=>route.id==='wienernetze.experimentalapi').action,null);
    assert.equal(result.routes.find(route=>route.id==='wienernetze.portal').action,'portal');
    assert.ok(!result.routes.find(route=>route.id==='wienernetze.local-interface').action);
  }
  assert.deepEqual(copy(catalog.assess(base).routes),copy(catalog.assess({...base,modelId:'iskraemeco-am550'}).routes));
});
test('Untrusted selection fields and accessors cannot inject a destination or execute code',()=>{
  let touched=0;
  for(const value of [null,[],{operatorId:null},{modelId:null},{platform:null},{operatorId:'__proto__'},{modelId:'<img src=x>'},{platform:'ios-assumed-compatible'},{url:'https://evil.invalid'},
    Object.defineProperty({},'operatorId',{get(){touched++;return 'wienernetze';}})])assert.throws(()=>catalog.assess(value));
  assert.equal(touched,0);
  assert.ok(!JSON.stringify(catalog.assess({operatorId:'wienernetze'})).includes('evil.invalid'));
});
test('Consumer mutation cannot alter official models or enable unsupported routes',()=>{
  const initial=copy(catalog.models('wienernetze'));
  const values=catalog.models('wienernetze');
  assert.throws(()=>values.push({id:'injected',label:'Injected'}));
  try{values[1].id='changed';}catch{}
  assert.deepEqual(copy(catalog.models('wienernetze')),initial);
  assert.match(catalog.assess({operatorId:'wienernetze',modelId:'landis-gyr-e570'}).modelNote,/Messwandler/);
});

test('Directory distinguishes published company records from verified app connections',()=>{
  const directory=context.EnergyOperatorDirectory;
  assert.equal(directory.complete,false);
  assert.deepEqual(copy(directory.entries.map(row => row.id).sort()), ['evk', 'netz-noe', 'wienernetze']);
  const sourceHosts = {
    evk: 'www.evk.at',
    'netz-noe': 'netz-noe.at',
    wienernetze: 'www.wienernetze.at'
  };
  for(const entry of directory.entries){
    assert.ok(Object.isFrozen(entry));
    assert.deepEqual(Object.keys(entry).sort(),['id','label','sourceUrl']);
    assert.equal(new URL(entry.sourceUrl).hostname, sourceHosts[entry.id]);
    if(entry.id!=='wienernetze')assert.ok(!catalog.assess({operatorId:entry.id}).routes.some(route=>route.action));
  }
});

test('All nine regions prioritize evidence without filtering out other regional or small operators',()=>{
  const unfiltered=catalog.searchOperators();
  assert.equal(unfiltered.complete,false);assert.equal(unfiltered.matchedCount,3);
  assert.equal(catalog.regions().length,10);
  const ids=result=>result.choices.map(row=>row.id).sort();
  for(const region of catalog.regions().filter(row=>row.id!=='all')){
    const result=catalog.searchOperators({regionId:region.id});
    if (['kaernten','salzburg'].includes(region.id)) assert.equal(result.prioritizedCount, 0);
    else assert.ok(result.prioritizedCount > 0, region.id);
    assert.deepEqual(ids(result),ids(unfiltered),region.id+' must not exclude a territory');
    assert.equal(result.choices[0].id,'unknown');assert.equal(result.choices.at(-1).id,'other');
  }
  for(const regionId of ['wien','niederoesterreich','burgenland']){
    const result=catalog.searchOperators({regionId});
    assert.ok(result.choices.slice(1,1+result.prioritizedCount).some(row=>row.id==='wienernetze'));
  }
  for(const regionId of ['tirol','vorarlberg']){
    const result=catalog.searchOperators({regionId});
    assert.ok(result.choices.slice(1,1+result.prioritizedCount).some(row=>row.id==='evk'));
  }
});

test('Offline search accepts familiar group names and umlauts without authorizing or guessing a provider',()=>{
  const evn=catalog.searchOperators({query:' EVN ',regionId:'wien'});
  assert.deepEqual(copy(evn.choices.map(row=>row.id)),['unknown','netz-noe','other']);
  assert.equal(evn.prioritizedCount,0);
  assert.deepEqual(copy(catalog.searchOperators({query:'Netz NÖ'})),copy(catalog.searchOperators({query:'netz noe'})));
  assert.deepEqual(copy(catalog.searchOperators({query:'Jungholz'}).choices.map(row=>row.id)), ['unknown','evk','other']);
  const missing=catalog.searchOperators({query:'garantiertnichtvorhanden'});
  assert.equal(missing.matchedCount,0);assert.deepEqual(copy(missing.choices.map(row=>row.id)),['unknown','other']);
  assert.equal(catalog.assess({operatorId:'netz-noe'}).connectionConfirmed,false);
});

test('Untrusted filters stay bounded and cannot execute accessors or supply URLs or location',()=>{
  let called=0;
  for(const value of [null,[],{query:null},{query:'a'.repeat(81)},{regionId:'__proto__'},{regionId:null},{latitude:48},{url:'https://example.invalid'},
    Object.defineProperty({},'query',{get(){called++;return 'EVN';}})])assert.throws(()=>catalog.searchOperators(value));
  assert.equal(called,0);
  const result=catalog.searchOperators({query:'<img src=x onerror=alert(1)>'});
  assert.equal(result.matchedCount,0);assert.ok(Object.isFrozen(result.choices));
});
