const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function empty() { return {connected:false,meters:[],selectedMeterId:null,day:null,lastSyncAt:null,nextSyncAt:null,sessionExpiresAt:null,retentionDays:30,storage:'memory'}; }
function setup(href='http://127.0.0.1:8845/day.html', reply=()=>empty()) {
  const calls=[], timers=new Set();
  const context={Intl,Date,URL,AbortController,location:{href},setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);},
    async fetch(url,options){calls.push({url,options});const r=reply();return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify(r)};}};
  vm.createContext(context);
  for(const name of ['day-analysis','day-client']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),context);
  return {api:context.EnergyDayClient,analysis:context.EnergyDayAnalysis,client:context.EnergyDayClient.create(),calls,timers,context};
}
test('Client sends secrets only in same-origin POST body, never query or logs; clears timeouts',async()=>{
  const {client,calls,timers}=setup();
  await client.connect({clientId:'example-id',clientSecret:'synthetic-secret',apiKey:'synthetic-key',unexpected:'discard'});
  const {url,options}=calls[0];
  assert.equal(url.href,'http://127.0.0.1:8845/api/wn/connect');
  assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
  assert.deepEqual(Object.keys(JSON.parse(options.body)).sort(),['apiKey','clientId','clientSecret']);assert.equal(timers.size,0);
});
test('Unsecured remote origin and malformed credentials make no requests',async()=>{
  for(const href of ['http://192.168.1.3:8845/day.html','file:///day.html','http://name:secret@localhost/day.html']) {
    const {client,calls}=setup(href);await assert.rejects(client.connect({clientId:'id',clientSecret:'s',apiKey:'k'}),e=>e.code==='unsafe-origin');assert.equal(calls.length,0);
  }
  const {client,calls}=setup();
  await assert.rejects(client.connect({clientId:'id',clientSecret:'\r\n',apiKey:'k'}));
  await assert.rejects(client.select({id:'bad'}));assert.equal(calls.length,0);
});
test('Personal data are validated and sanitized; public status exposes no details',async()=>{
  const {api,analysis}=setup(); const s={...empty(),connected:true,sessionExpiresAt:Date.now()+86400000,meters:[{id:'meter',label:'Wohnung',secret:'discard'}],selectedMeterId:'meter',day:analysis.example(),clientSecret:'discard'};
  assert.throws(()=>api.snapshot(s),e=>e.code==='unexpected-response');
  delete s.day.demo; // The following fixture models a provider response, not the app demo.
  const good=api.snapshot(s);assert.equal(good.clientSecret,undefined);assert.equal(good.meters[0].secret,undefined);assert.equal(good.day.demo,undefined);
  s.day.intervals[0].kwh=-1;assert.throws(()=>api.snapshot(s));
  const {client}=setup(undefined,()=>({available:true,connected:false,secret:'discard'}));
  assert.deepEqual(JSON.parse(JSON.stringify(await client.status())),{available:true,connected:false});
});
test('Unknown raw provider errors never appear in UI; no blind retries on mutation',async()=>{
  const {client,calls,context,timers}=setup();
  context.fetch=async()=>{calls.push(1);return {ok:false,status:502,headers:{get:()=>null},text:async()=>JSON.stringify({error:'secret-token-visible-at-provider',details:'secret'})};};
  await assert.rejects(client.sync(),e=>e.code==='unexpected-response'&&!e.message.includes('secret'));
  assert.equal(calls.length,1);assert.equal(timers.size,0);
});
