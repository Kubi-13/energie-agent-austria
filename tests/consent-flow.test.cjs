const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const context={URL};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/consent-flow.js'),'utf8'),context);
const api=context.EnergyConsentFlow;
test('example confirmation is not permission; only the correlated adapter reply grants it',async()=>{
 let now=1000;const flow=api.createExample({now:()=>now});
 assert.equal(flow.snapshot().status,'idle');assert.equal((await flow.request()).status,'waiting');
 assert.equal((await flow.respond('granted')).status,'granted');now+=86400000;
 assert.equal(flow.snapshot().status,'expired');assert.equal((await flow.respond('granted')).status,'expired');
 await flow.request();assert.equal((await flow.respond('rejected')).status,'rejected');
 await flow.request();await flow.respond('granted');assert.equal((await flow.respond('revoked')).status,'revoked');
 assert.equal(flow.cancel().status,'idle');flow.destroy();await assert.rejects(flow.request(),/flow-closed/);
});
test('waiting times out and late permission cannot revive it',async()=>{
 let now=1000;const flow=api.createExample({now:()=>now,timeoutMs:100});await flow.request();now+=100;
 assert.equal(flow.snapshot().status,'timeout');assert.equal((await flow.respond('granted')).status,'timeout');
 await flow.request();assert.equal((await flow.respond('granted')).status,'granted');
});
test('back, cancel, replacement and teardown discard delayed replies',async()=>{
 const pending=[];const adapter={mode:'example',request(id){return new Promise(resolve=>pending.push({id,resolve}));},read(){throw Error('not used');},cancel(){}};
 const flow=api.create({adapter,now:()=>1000}),first=flow.request();flow.cancel();
 pending[0].resolve({mode:'example',requestId:pending[0].id,status:'granted',expiresAt:2000});await first;assert.equal(flow.snapshot().status,'idle');
 const second=flow.request(),third=flow.request();pending[1].resolve({mode:'example',requestId:pending[1].id,status:'granted',expiresAt:2000});await second;assert.equal(flow.snapshot().status,'waiting');
 flow.destroy();pending[2].resolve({mode:'example',requestId:pending[2].id,status:'granted',expiresAt:2000});await third;assert.equal(flow.snapshot().status,'idle');
});
test('wrong request, mode, invalid status and expired answers fail closed',async()=>{
 for(const patch of [{requestId:'other'},{mode:'real'},{status:'approved'},{expiresAt:999}]){
  const adapter={mode:'example',request(id){return{mode:'example',requestId:id,status:'granted',expiresAt:2000,...patch};},read(){},cancel(){}};
  assert.equal((await api.create({adapter,now:()=>1000}).request()).status,'rejected');
 }
 assert.throws(()=>api.create({adapter:{mode:'real'}}),/example-adapter-required/);
});
test('future portal URLs require exact bundled HTTPS origins; no credential or URL-suffix bypass',()=>{
 const allowed=['https://freigabe.beispiel.test'];
 assert.equal(api.validatePortalApprovalUrl('https://freigabe.beispiel.test/approval?id=example',allowed),'https://freigabe.beispiel.test/approval?id=example');
 for(const url of ['http://freigabe.beispiel.test/','javascript:alert(1)','file:///tmp/x','https://freigabe.beispiel.test.evil.test/','https://evil.test/?next=https://freigabe.beispiel.test','https://freigabe.beispiel.test@evil.test/','https://user:pass@freigabe.beispiel.test/','https://freigabe.beispiel.test/#secret','https://freigabe.beispiel.test:8443/','https://freigabe.beispiel.test./','https://freigabe.beispiel.test\\@evil.test/'])assert.equal(api.validatePortalApprovalUrl(url,allowed),null,url);
 assert.equal(api.validatePortalApprovalUrl('https://freigabe.beispiel.test/',[]),null);
});
