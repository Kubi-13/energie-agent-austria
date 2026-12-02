const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../dist/modules/bridge-client.js'),'utf8');
const invitation='a'.repeat(32);
function status() {
  return {simulation:true,now:1806754500000,paired:false,linkUp:true,
    basement:{id:'basement-test',name:'Kellerstation',powered:true,rows:0,retentionDays:90},
    hub:{id:'hub-test',name:'Wohnungsbox',powered:true,rows:[],retentionDays:90},pendingRows:0,policyPending:false,lastDelivery:null,
    deletion:{state:'none',basementConfirmed:false,hubConfirmed:false},sequence:0};
}
function setup(href='http://127.0.0.1:8842/bridge.html',reply=()=>({ok:true,json:async()=>status()})) {
  const calls=[],timers=new Map();let counter=0;
  const context={URL,AbortController,Uint8Array,crypto:require('node:crypto').webcrypto,location:{href},
    setTimeout(fn,delay){timers.set(++counter,{fn,delay});return counter;},clearTimeout(id){timers.delete(id);},
    async fetch(url,options){calls.push({url,options});return reply(url,options);}};
  vm.createContext(context);vm.runInContext(source,context);
  return {client:context.EnergyBridgeClient.create(),api:context.EnergyBridgeClient,calls,timers};
}

test('Simulation benutzt nur eigene Endpunkte ohne Cookies oder echte Stationszugänge',async()=>{
  const {client,calls}=setup();
  await client.status();await client.action('pair',{invitation});await client.action('pair',{invitation});
  for(const {url,options} of calls){
    assert.equal(url.origin,'http://127.0.0.1:8842');assert.match(url.pathname,/^\/api\/bridge\//);
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
    assert.equal(options.headers?.Authorization,undefined);
  }
  const pair=JSON.parse(calls[1].options.body);
  assert.deepEqual(Object.keys(pair).sort(),['action','client','invitation']);
  assert.match(pair.client,/^[0-9a-f]{32}$/);assert.equal(pair.client,JSON.parse(calls[2].options.body).client);
  assert.notEqual(pair.client,JSON.parse((await (async()=>{const other=setup();await other.client.action('pair',{invitation});return other.calls[0];})()).options.body).client);
});

test('QR-Karten akzeptieren ausschließlich die aktuelle Wohnungsbox und gültige Einladungen',()=>{
  const {client}=setup();
  assert.equal(client.parseInvitation('http://127.0.0.1:8842/bridge.html#bruecke='+invitation),invitation);
  for(const value of [
    'https://other.invalid/bridge.html#bruecke='+invitation,
    'http://user:pass@127.0.0.1:8842/bridge.html#bruecke='+invitation,
    'http://127.0.0.1:8842/index.html#bruecke='+invitation,
    'http://127.0.0.1:8842/bridge.html?token=x#bruecke='+invitation,
    '#bruecke='+invitation,'javascript:alert(1)',[],null,
    'http://127.0.0.1:8842/bridge.html#bruecke=wrong'
  ]) assert.throws(()=>client.parseInvitation(value));
});

test('Fremdes HTTP und ungültige Aktionen senden keine Anfrage',async()=>{
  const unsafe=setup('http://192.168.1.40:8842/bridge.html');
  await assert.rejects(unsafe.client.status(),error=>error.status===426);assert.equal(unsafe.calls.length,0);
  const {client,calls}=setup();
  for(const [name,fields] of [['invite',{action:'erase'}],['advance',{quarters:97}],['advance',{quarters:1.5}],
    ['pair',{invitation:[invitation]}],['erase',{confirmation:'short'}],['retention',{days:0}],
    ['power',{device:'router',on:true}],['link',{up:'yes'}],['reboot',{}]]) {
    await assert.rejects(client.action(name,fields));
  }
  assert.equal(calls.length,0);
});

test('Nur eindeutig simulierte konsistente Viertelstunden gelangen in die Anzeige',()=>{
  const {api}=setup();const good=status();
  good.hub.rows=[{time:1806753600000,kwh:0.21,sequence:1,secret:'ignored'}];good.sequence=1;
  assert.equal(api.snapshot(good).hub.rows[0].secret,undefined);
  good.policyPending=true;good.hub.retentionDays=30;
  assert.equal(api.snapshot(good).policyPending,true);
  assert.equal(api.snapshot(good).basement.retentionDays,90);
  for(const change of [s=>{s.simulation=false;},s=>{s.hub.rows[0].time+=1;},s=>{s.hub.rows[0].kwh=NaN;},
    s=>{s.hub.rows.push({...s.hub.rows[0]});},s=>{s.deletion.state='success-ish';},s=>{s.basement.retentionDays=0;}]) {
    const data=structuredClone(good);change(data);assert.throws(()=>api.snapshot(data));
  }
});

test('Karten und Löschbestätigungen werden geprüft; Zusatzfelder werden verworfen',async()=>{
  const qrUrl='http://127.0.0.1:8842/bridge.html#bruecke='+invitation;
  const data={invitation,expiresIn:900,qrUrl,qrSvg:'<svg xmlns="http://www.w3.org/2000/svg"/>',status:status(),secret:'discard'};
  const connection=setup(undefined,()=>({ok:true,json:async()=>data}));
  assert.equal((await connection.client.action('invite')).secret,undefined);
  data.qrSvg='<svg onload="alert(1)"/>';await assert.rejects(connection.client.action('invite'));
  const badConfirmation=setup(undefined,()=>({ok:true,json:async()=>({confirmation:[invitation],expiresIn:120,status:status()})}));
  await assert.rejects(badConfirmation.client.action('erase-prepare'));
});

test('Zeitüberschreitungen und abgelaufene Karten wiederholen keine mutierenden Aktionen',async()=>{
  const expired=setup(undefined,()=>({ok:false,status:410}));
  await assert.rejects(expired.client.action('pair',{invitation}),error=>error.status===410);
  assert.equal(expired.calls.length,1);assert.equal(expired.timers.size,0);
  const waiting=setup(undefined,(_url,options)=>new Promise((resolve,reject)=>{
    options.signal.addEventListener('abort',()=>reject(Error('timeout')),{once:true});
  }));
  const request=waiting.client.action('advance',{quarters:1});
  assert.equal([...waiting.timers.values()][0].delay,9000);[...waiting.timers.values()][0].fn();
  await assert.rejects(request,/timeout/);assert.equal(waiting.timers.size,0);assert.equal(waiting.calls.length,1);
});

test('QR-Start entfernt das Fragment vor der Anzeige und Browser-Zurück stellt die Ansicht wieder her',()=>{
  const boot=fs.readFileSync(path.join(__dirname,'../dist/modules/bridge-boot.js'),'utf8');
  const handlers=new Map(),events=[];let mounts=0,destroys=0;
  const href='http://127.0.0.1:8842/bridge.html#bruecke='+invitation;
  const client={parseInvitation(value){assert.equal(value,href);return invitation;}};
  vm.runInNewContext(boot,{
    location:{href,hash:'#bruecke='+invitation},
    history:{replaceState(_state,_title,url){events.push('clean');assert.equal(url,href.split('#')[0]);}},
    document:{getElementById(){return {}; }},
    window:{addEventListener(name,fn){handlers.set(name,fn);}},
    EnergyBridgeClient:{create(){return client;}},
    EnergyBridgeView:{mount(_container,options){
      events.push('mount');mounts++;assert.equal(options.client.invitation,invitation);
      return {destroy(){destroys++;}};
    }}
  });
  assert.deepEqual(events,['clean','mount']);
  handlers.get('pageshow')();assert.equal(mounts,1);
  handlers.get('pagehide')();assert.equal(destroys,1);
  handlers.get('pageshow')();assert.equal(mounts,2);
});
