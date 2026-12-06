const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const NOW=Date.parse('2026-12-04T12:00:00Z'),METER='AT99999900000SYNTHETIC00000000001',OTHER='AT99999800000'+'0'.repeat(19)+'2';
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){const c=vm.createContext({Intl,Date});for(const name of ['operator-directory','day-analysis','source-registry','local-store','local-service'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),c);return c;}
function own(c){const data=c.EnergyLocalStore.blank(),day=c.EnergyDayAnalysis.example(NOW);delete day.demo;data.meterId=METER;data.entries=[{sourceId:'wienernetze.experimentalapi',receivedAt:NOW,day}];data.contract.supplier='Erfundener Testanbieter';data.settings.priceCt=12;return data;}
function app(c,store,clock=()=>NOW){return c.EnergyLocalService.create({store,clock,registry:{listSources:()=>[]}});}

test('Legacy profiles normalize an absent setup to null without altering household fields',()=>{
  const c=fixture(),model=own(c);delete model.invoiceSetup;
  const result=c.EnergyLocalStore.normalize(model,NOW);
  assert.equal(result.invoiceSetup,null);assert.equal(result.meterId,METER);assert.equal(result.entries.length,1);
  assert.deepEqual(copy(result.contract),copy(model.contract));assert.deepEqual(copy(result.settings),copy(model.settings));
});

test('A confirmed invoice setup is independent from measured meter identity and connection permission',()=>{
  const c=fixture(),adapter=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter,clock:()=>NOW}),service=app(c,store);
  const before=service.load(),result=service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true});
  assert.deepEqual(copy(result.invoiceSetup),{meterId:METER,operatorId:'wienernetze'});assert.equal(result.meterId,null);
  assert.deepEqual(copy(result.contract),copy(before.contract));assert.deepEqual(copy(result.settings),copy(before.settings));
  assert.equal(result.connection.canReadMeasurements,false);assert.equal(result.days.length,0);assert.equal(adapter.read(),null);
  result.invoiceSetup.meterId=OTHER;assert.equal(service.snapshot().invoiceSetup.meterId,METER);
});

test('Mandatory explicit confirmation and exact fields reject hidden OCR text, secrets and coercion',()=>{
  const c=fixture(),store=c.EnergyLocalStore.create({clock:()=>NOW}),service=app(c,store);service.load();
  let touched=0;
  for(const value of [null,[],{meterId:METER,operatorId:'wienernetze'},...[false,'true',1,null].map(confirmed=>({meterId:METER,operatorId:'wienernetze',confirmed})),
    {meterId:METER,operatorId:'wienernetze',confirmed:true,rawText:'private synthetic marker'},
    {meterId:METER,operatorId:'wienernetze',confirmed:true,apiKey:'invented'},
    {meterId:METER,operatorId:'wienernetze',confirmed:true,[Symbol('extra')]:1},
    Object.defineProperty({meterId:METER,operatorId:'wienernetze'},'confirmed',{get(){touched++;return true;}}),
    Object.create({meterId:METER,operatorId:'wienernetze',confirmed:true})])assert.throws(()=>service.saveInvoiceSetup(value));
  assert.equal(touched,0);assert.equal(service.snapshot().invoiceSetup,null);assert.equal(service.snapshot().meterId,null);
});

test('Only strict Austrian format and finite catalog identifiers can enter setup records',()=>{
  const c=fixture(),store=c.EnergyLocalStore.create({clock:()=>NOW}),service=app(c,store);service.load();
  for(const meterId of [null,METER.toLowerCase(),METER+'1',METER.slice(1),'AT'+'X'.repeat(31),'AT'+METER.slice(2,8)+'I'+METER.slice(9)])assert.throws(()=>service.saveInvoiceSetup({meterId,operatorId:'wienernetze',confirmed:true}));
  for(const operatorId of [null,'unknown','__proto__','invalid','https://example.invalid'])assert.throws(()=>service.saveInvoiceSetup({meterId:METER,operatorId,confirmed:true}));
  for(const operatorId of [...c.EnergyOperatorDirectory.entries.map(row=>row.id),'other']){
    assert.equal(service.saveInvoiceSetup({meterId:METER,operatorId,confirmed:true}).invoiceSetup.operatorId,operatorId);
  }
});

test('Persisted setup shape rejects getters, extra data and conflicting measurement-bound identities',()=>{
  const c=fixture();let touched=0;
  for(const setup of [{meterId:OTHER,operatorId:'wienernetze'},[],{meterId:METER,operatorId:'wienernetze',confirmed:true},
    Object.defineProperty({operatorId:'wienernetze'},'meterId',{get(){touched++;return METER;}})]){
    const model=own(c);model.invoiceSetup=setup;assert.throws(()=>c.EnergyLocalStore.normalize(model,NOW));
  }
  const outer=own(c);Object.defineProperty(outer,'invoiceSetup',{get(){touched++;return {meterId:METER,operatorId:'wienernetze'};}});
  assert.throws(()=>c.EnergyLocalStore.normalize(outer,NOW));assert.equal(touched,0);
});

test('Remembered setup survives reload and removing it leaves contract, measurements and binding intact',()=>{
  const c=fixture(),adapter=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter,clock:()=>NOW});store.load();store.save(own(c));
  const service=app(c,store);service.load();service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true});service.setRemember(true);
  const saved=JSON.parse(adapter.read());assert.deepEqual(Object.keys(saved.invoiceSetup).sort(),['meterId','operatorId']);
  const reopened=app(c,c.EnergyLocalStore.create({adapter,clock:()=>NOW}));assert.equal(reopened.load().invoiceSetup.meterId,METER);
  const result=reopened.clearInvoiceSetup();assert.equal(result.invoiceSetup,null);assert.equal(result.meterId,METER);assert.equal(result.days.length,1);
  const after=JSON.parse(adapter.read());assert.deepEqual(after.entries,saved.entries);assert.deepEqual(after.settings,saved.settings);assert.deepEqual(after.contract,saved.contract);
});

test('Saving a different setup never replaces an existing household or makes a provider request',()=>{
  const c=fixture(),store=c.EnergyLocalStore.create({clock:()=>NOW});store.load();store.save(own(c));const service=app(c,store),before=service.exportData();
  assert.throws(()=>service.saveInvoiceSetup({meterId:OTHER,operatorId:'netz-noe',confirmed:true}),/passt nicht/);
  assert.equal(service.exportData(),before);assert.equal(service.snapshot().meterId,METER);
});

test('Demo neither displays nor modifies invoice setup from the personal profile',()=>{
  const c=fixture(),adapter=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter,clock:()=>NOW});store.load();store.save(own(c));const service=app(c,store);
  service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true});service.setRemember(true);const before=adapter.read();
  assert.equal(service.example().invoiceSetup,null);
  assert.throws(()=>service.saveInvoiceSetup({meterId:OTHER,operatorId:'netz-noe',confirmed:true}));assert.throws(()=>service.clearInvoiceSetup());
  assert.equal(adapter.read(),before);assert.equal(service.leaveExample().invoiceSetup.meterId,METER);
  const demo=c.EnergyLocalService.createDemo({registry:{listSources:()=>[]},clock:()=>NOW});
  assert.equal(demo.load().invoiceSetup,null);assert.equal(demo.saveInvoiceSetup,undefined);assert.equal(demo.clearInvoiceSetup,undefined);
});

test('Failed persistence preserves both prior setup and personal data',()=>{
  const c=fixture();let raw=null,broken=false;const adapter={read:()=>raw,write:value=>{if(broken)throw Error('Full');raw=value;},remove:()=>{raw=null;}};
  const store=c.EnergyLocalStore.create({adapter,clock:()=>NOW}),service=app(c,store);service.load();service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true});service.setRemember(true);
  const before=raw;broken=true;assert.throws(()=>service.saveInvoiceSetup({meterId:OTHER,operatorId:'netz-noe',confirmed:true}));assert.throws(()=>service.clearInvoiceSetup());
  assert.equal(raw,before);assert.equal(service.snapshot().invoiceSetup.meterId,METER);
});

test('Measurement expiry does not invent hidden data; full deletion clears the separate setup too',()=>{
  const c=fixture(),adapter=c.EnergyLocalStore.memoryAdapter();let now=NOW;const store=c.EnergyLocalStore.create({adapter,clock:()=>now});store.load();store.save(own(c));const service=app(c,store,()=>now);
  service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true});service.setRemember(true);now+=40*86400000;
  const expired=service.snapshot();assert.equal(expired.days.length,0);assert.equal(expired.meterId,METER);assert.equal(expired.invoiceSetup.meterId,METER);
  assert.equal(JSON.parse(adapter.read()).entries.length,0);service.clear();assert.equal(adapter.read(),null);assert.equal(service.snapshot().invoiceSetup,null);assert.equal(service.snapshot().meterId,null);
});

test('Tampered persisted setup is kept unchanged and unavailable rather than silently loaded',()=>{
  const c=fixture(),adapter=c.EnergyLocalStore.memoryAdapter(),model=own(c);model.invoiceSetup={meterId:OTHER,operatorId:'wienernetze'};const raw=JSON.stringify(model);adapter.write(raw);
  const store=c.EnergyLocalStore.create({adapter,clock:()=>NOW}),result=store.load();assert.equal(result.storageStatus,'unavailable');assert.equal(result.data.invoiceSetup,null);assert.equal(adapter.read(),raw);
});

test('Unreadable stored profiles cannot report invoice save or removal as successful',()=>{
  for(const kind of ['invalid','read-failure']){
    const c=fixture(),model=own(c);model.invoiceSetup={meterId:OTHER,operatorId:'wienernetze'};
    let raw=JSON.stringify(model),writes=0,removes=0;
    const adapter={read:()=>{if(kind==='read-failure')throw Error('locked');return raw;},write:value=>{writes++;raw=value;},remove:()=>{removes++;raw=null;}};
    const original=raw,store=c.EnergyLocalStore.create({adapter,clock:()=>NOW}),service=app(c,store);
    assert.equal(service.load().storageStatus,'unavailable');
    assert.throws(()=>service.saveInvoiceSetup({meterId:METER,operatorId:'wienernetze',confirmed:true}),/nicht lesbar/);
    assert.throws(()=>service.clearInvoiceSetup(),/nicht lesbar/);
    assert.equal(raw,original);assert.equal(writes,0);assert.equal(removes,0);assert.equal(service.snapshot().invoiceSetup,null);
  }
});
