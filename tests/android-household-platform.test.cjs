const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../android/web/household-platform.js'),'utf8');
function fixture(){
  let text=null,counter=0;const calls=[];let damaged=false,writeFailure=false;
  const revision=()=> 'a'.repeat(32)+'-'+counter;
  const host={
    read(){calls.push('read');return JSON.stringify(damaged?{ok:false,revision:revision()}:{ok:true,value:text,revision:revision()});},
    write(value,proof){calls.push('write');if(proof!==revision())return '{"ok":false}';counter++;if(writeFailure)return JSON.stringify({ok:false,revision:revision()});text=value;return JSON.stringify({ok:true,revision:revision()});},
    remove(proof){calls.push('remove');if(proof!==revision())return '{"ok":false}';counter++;text=null;damaged=false;return JSON.stringify({ok:true,revision:revision()});}
  };
  const context=vm.createContext({Date,Intl,HouseholdHost:host,
    localStorage:new Proxy({},{get(){assert.fail('No browser storage');}}),
    EnergyAndroidHost:new Proxy({},{get(){assert.fail('No old native store');}}),
    InvoiceSetupHost:new Proxy({},{get(){assert.fail('No invoice migration');}}),
    fetch(){assert.fail('No network');}});
  for(const name of ['operator-directory','day-analysis','source-registry','local-store'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),context);
  vm.runInContext(source,context);
  return {context,host,calls,api:context.EnergyAndroidHousehold,model:()=>JSON.stringify(context.EnergyLocalStore.blank()),raw:()=>text,modify(){counter++;},damage(){damaged=true;},failWrites(){writeFailure=true;}};
}
test('new Android household capability is lazy, bounded and never opens either previous store',()=>{
  const f=fixture(),lease=f.api.acquire();assert.deepEqual(f.calls,[]);const a=lease.storageAdapter;
  assert.throws(()=>a.write(f.model()),{code:'storage-unavailable'});assert.deepEqual(f.calls,[]);
  assert.equal(a.read(),null);assert.equal(a.changed(),false);a.write(f.model());assert.equal(a.read(),f.model());
  a.remove();assert.equal(a.read(),null);lease.close();
  for(const operation of [()=>a.read(),()=>a.changed(),()=>a.write(f.model()),()=>a.remove()])assert.throws(operation,{code:'storage-unavailable'});
});
test('only the current JS owner can write and stale native revisions cannot replace a record',()=>{
  const f=fixture(),old=f.api.acquire();old.storageAdapter.read();
  const next=f.api.acquire();assert.throws(()=>old.storageAdapter.remove(),{code:'storage-unavailable'});
  const a=next.storageAdapter;a.read();a.write(f.model());const before=f.raw();f.modify();assert.equal(a.changed(),true);
  assert.throws(()=>a.write(f.model()),{code:'storage-unavailable'});assert.equal(f.raw(),before);
  a.read();assert.equal(a.changed(),false);a.remove();assert.equal(f.raw(),null);
});
test('native corrupt data can only be cleared explicitly, never overwritten or silently reset',()=>{
  const f=fixture(),a=f.api.acquire().storageAdapter;f.damage();
  assert.throws(()=>a.read(),{code:'storage-unavailable'});assert.equal(f.calls.includes('remove'),false);
  // The domain store is responsible for not writing an unreadable model. Explicit removal
  // can still use the revision returned with the native read error.
  a.remove();assert.equal(a.read(),null);
  f.failWrites();assert.throws(()=>a.write(f.model()),{code:'storage-unavailable'});
  assert.equal(a.changed(),true,'a failed native write invalidates previous previews');
});
test('native replies, arbitrary profile fields and oversized inputs fail with a fixed safe error',()=>{
  for(const reply of [null,'private path','{}','{"ok":true}',JSON.stringify({ok:true,value:null,revision:'bad'}),JSON.stringify({ok:true,value:null,revision:'a'.repeat(32)+'-0',secret:'private'}),JSON.stringify({ok:true,value:'x'.repeat(1200001),revision:'a'.repeat(32)+'-0'})]){
    const f=fixture();f.host.read=()=>reply;
    assert.throws(()=>f.api.acquire().storageAdapter.read(),err=>err.code==='storage-unavailable'&&!err.message.includes('private path'));
  }
  const f=fixture(),a=f.api.acquire().storageAdapter;a.read();
  for(const text of ['x'.repeat(1200001),JSON.stringify({...JSON.parse(f.model()),apiKey:'invented-forbidden-key'}),'null','[]'])assert.throws(()=>a.write(text),{code:'storage-unavailable'});
  assert.equal(f.calls.includes('write'),false);
  f.host.write=()=>JSON.stringify({ok:true,revision:'a'.repeat(32)+'-0'});
  assert.throws(()=>a.write(f.model()),{code:'storage-unavailable'},'unchanged revision is not a success');
});
