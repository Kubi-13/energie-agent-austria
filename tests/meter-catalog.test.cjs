const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/operator-directory.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/meter-catalog.js'),'utf8'),context);
const catalog=context.EnergyMeterCatalog,copy=value=>JSON.parse(JSON.stringify(value));
test('Documented models are separate from transport, credentials and confirmed support',()=>{
  assert.equal(catalog.models('wienernetze').length,7);
  assert.equal(catalog.models('netz-noe').length,5);
  for(const provider of catalog.operators())for(const model of catalog.models(provider.id))for(const platform of ['browser','android','windows-private','windows-demo']){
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
  assert.equal(catalog.assess({...base,platform:'browser'}).routes.find(route=>route.id==='wienernetze.experimentalapi').action,null);
  assert.equal(catalog.assess({...base,platform:'browser',apiAvailable:true}).routes.find(route=>route.id==='wienernetze.experimentalapi').action,'api');
  for(const platform of ['android','windows-private','windows-demo']){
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
  assert.equal(directory.checkedAt,'2026-12-04');
  const sourceHosts = {
    evk: 'www.evk.at',
    'netz-noe': 'netz-noe.at',
    wienernetze: 'www.wienernetze.at',
    'netz-burgenland':'www.netzburgenland.at',
    'kaernten-netz':'kaerntennetz.at',
    'netz-ooe':'www.netzooe.at',
    'salzburg-netz':'www.salzburgnetz.at',
    'energienetze-steiermark':'www.e-netze.at',
    tinetz:'www.tinetz.at',
    'vorarlberg-netz':'www.vorarlbergnetz.at',
    'linz-netz':'www.linznetz.at',
    'stromnetz-graz':'www.stromnetz-graz.at',
    ikb:'www.ikb.at',
    'energie-klagenfurt':'www.stw.at',
    eww:'www.eww.at',
    feistritzwerke:'www.feistritzwerke.at',
    'stadtwerke-feldkirch':'www.stadtwerke-feldkirch.at',
    hallag:'www.hall.ag',
    'stadtwerke-judenburg':'stadtwerke.co.at',
    'stadtwerke-kapfenberg':'stadtwerke-kapfenberg.at'
  };
  const marketCodes = directory.entries.filter(row => row.id.startsWith('markt-at')).map(row => row.id.slice(8)).sort();
  const nativeSource = fs.readFileSync(path.join(__dirname, '../android/src/at/energieagent/austria/InvoicePolicy.java'), 'utf8');
  const nativeCodes = [...nativeSource.matchAll(/"(\d{6})"/g)].map(([, code]) => code).sort();
  assert.deepEqual(copy(marketCodes), nativeCodes);
  assert.equal(marketCodes.length, 97);
  assert.deepEqual(copy(directory.entries.filter(row => !row.id.startsWith('markt-at')).map(row => row.id).sort()), Object.keys(sourceHosts).sort());
  assert.ok(directory.suppliers.includes('Wien Energie'));
  assert.ok(directory.suppliers.includes('EVN'));
  assert.ok(!directory.suppliers.includes('Wiener Netze'));
  for(const entry of directory.entries){
    assert.ok(Object.isFrozen(entry));
    assert.deepEqual(Object.keys(entry).sort(),['aliases','id','label','regions','sourceUrl']);
    assert.ok(Object.isFrozen(entry.regions));assert.ok(Object.isFrozen(entry.aliases));
    assert.equal(new URL(entry.sourceUrl).protocol,'https:');
    assert.equal(new URL(entry.sourceUrl).hostname, sourceHosts[entry.id] || 'www.ebutilities.at');
    if(entry.id!=='wienernetze')assert.ok(!catalog.assess({operatorId:entry.id}).routes.some(route=>route.action));
  }
});

test('All nine regions prioritize evidence without filtering out other regional or small operators',()=>{
  const unfiltered=catalog.searchOperators();
  assert.equal(unfiltered.complete,false);assert.equal(unfiltered.matchedCount,117);
  assert.equal(catalog.regions().length,10);
  const ids=result=>result.choices.map(row=>row.id).sort();
  for(const region of catalog.regions().filter(row=>row.id!=='all')){
    const result=catalog.searchOperators({regionId:region.id});
    assert.ok(result.prioritizedCount > 0, region.id);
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
  for(const [query,id] of [['Kelag','kaernten-netz'],['Energie AG','netz-ooe'],['Salzburg AG','salzburg-netz'],['TIWAG','tinetz'],['illwerke vkw','vorarlberg-netz'],['Energie Steiermark','energienetze-steiermark'],['Burgenland Energie','netz-burgenland']]){
    assert.deepEqual(copy(catalog.searchOperators({query}).choices.map(row=>row.id)),['unknown',id,'other']);
    assert.equal(catalog.checkAvailability({operatorId:id}).connectionConfirmed,false);
  }
  const missing=catalog.searchOperators({query:'garantiertnichtvorhanden'});
  assert.equal(missing.matchedCount,0);assert.deepEqual(copy(missing.choices.map(row=>row.id)),['unknown','other']);
  assert.equal(catalog.assess({operatorId:'netz-noe'}).connectionConfirmed,false);
});

test('City operators stay distinct from the surrounding provincial networks',()=>{
  for(const [query,id,regionId] of [['Linz Strom','linz-netz','oberoesterreich'],['Stromnetz Graz','stromnetz-graz','steiermark'],
    ['IKB','ikb','tirol'],['Klagenfurt','energie-klagenfurt','kaernten'],['Wels Strom','eww','oberoesterreich']]){
    const matches=catalog.searchOperators({query,regionId});
    assert.deepEqual(copy(matches.choices.map(row=>row.id)),['unknown',id,'other']);
    assert.equal(matches.prioritizedCount,1);
    assert.equal(catalog.checkAvailability({operatorId:id,platform:'android'}).canImport,false);
  }
});

test('Availability checks bundled capabilities with safe defaults and no claimed connection',()=>{
  for(const {id:operatorId} of catalog.operators())for(const platform of ['browser','android','windows-private','windows-demo'])for(const apiAvailable of [false,true]){
    const result=catalog.checkAvailability({operatorId,platform,apiAvailable});
    assert.equal(Object.isFrozen(result),true);
    assert.equal(result.checkKind,'bundled-app-capabilities');
    assert.equal(result.verifiedAt,'2026-12-04');
    assert.equal(result.canImport,false);assert.equal(result.connectionConfirmed,false);
    assert.equal(result.portalUrl,null);
    const experimental=operatorId==='wienernetze'&&platform==='browser'&&apiAvailable;
    assert.equal(result.nextAction==='api',experimental);
    assert.equal(result.status==='experimental',experimental);
    if(operatorId==='unknown')assert.equal(result.nextAction,'choose');
    else if(!experimental)assert.equal(result.nextAction,'demo');
    assert.ok(!['available','connected','ready'].includes(result.status));
    assert.equal(catalog.assess({operatorId,platform,apiAvailable}).routes.some(route=>route.action==='api'),experimental);
  }
  assert.equal(catalog.checkAvailability().status,'unknown');
  assert.equal(catalog.checkAvailability({operatorId:'wienernetze'}).status,'demo-only');
});

test('Invalid availability requests cannot enable setup or inject network destinations',()=>{
  let touched=0;
  const invalid=[null,[],{operatorId:'__proto__'},{operatorId:'invalid'},{platform:'ios'},{platform:null},{apiAvailable:'true'},{apiAvailable:1},{apiAvailable:null},{url:'https://evil.invalid'},{backendStatus:'connected'},{[Symbol('operatorId')]:'wienernetze'},
    Object.defineProperty({},'apiAvailable',{get(){touched++;return true;}})];
  for(const value of invalid)assert.throws(()=>catalog.checkAvailability(value),e=>e.code==='invalid-meter-selection');
  for(const apiAvailable of ['true',1,null])assert.throws(()=>catalog.assess({apiAvailable}));
  assert.equal(touched,0);
  const inherited=Object.create({operatorId:'wienernetze',platform:'browser',apiAvailable:true});
  assert.equal(catalog.checkAvailability(inherited).status,'unknown');
});

test('Untrusted filters stay bounded and cannot execute accessors or supply URLs or location',()=>{
  let called=0;
  for(const value of [null,[],{query:null},{query:'a'.repeat(81)},{regionId:'__proto__'},{regionId:null},{latitude:48},{url:'https://example.invalid'},
    Object.defineProperty({},'query',{get(){called++;return 'EVN';}})])assert.throws(()=>catalog.searchOperators(value));
  assert.equal(called,0);
  const result=catalog.searchOperators({query:'<img src=x onerror=alert(1)>'});
  assert.equal(result.matchedCount,0);assert.ok(Object.isFrozen(result.choices));
});
