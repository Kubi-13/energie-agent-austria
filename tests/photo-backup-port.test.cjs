/* Coordinator tests with synthetic native replies. Native image/storage proof is separate. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const NOW=Date.parse('2026-12-05T12:00:00Z');
function fixture(){
  let time=NOW,profile=null,version=0,photoRevision='a'.repeat(64),writes=0,restores=0,snapshots=0,plans=0,planError=false,writeError=false,photoError=false;
  const c=vm.createContext({Date,Intl,crypto:webcrypto,atob,btoa,fetch(){assert.fail('No network');}});
  for(const name of ['operator-directory','day-analysis','source-registry','local-store','local-service','backup-data','backup-port'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  const photo={id:'1'.repeat(32),createdAt:NOW,operatorId:'wienernetze',meterId:'AT0010001010012345678901234567890',serialNumber:null,model:'Erfunden',image:'data:image/jpeg;base64,'+btoa('\xff\xd8\xff\xd9')};
  const target={async read(){return{data:profile||c.EnergyLocalStore.blank(),proof:String(version),hasData:profile!==null};},async replace(data,options){
    assert.equal(options.confirmed,true);assert.equal(options.isActive(),true);assert.equal(options.proof,String(version));
    if(writeError)throw Error('private disk diagnostic');profile=data;version++;writes++;return{remembered:false};}};
  const documents={available:()=>true,async snapshot(){snapshots++;return{revision:photoRevision,documents:[photo]};},async planRestore(list){plans++;assert.equal(list.length,1);if(planError)throw Error('private full disk');return{revision:photoRevision,imported:1,skipped:0,total:1};},
    async restore(payload,options){restores++;assert.equal(writes,1);assert.equal(payload.confirmed,true);assert.equal(payload.expectedRevision,photoRevision);assert.equal(payload.documents.length,1);assert.equal(options.signal?.aborted||false,false);if(photoError)throw Error('private photo diagnostic');return{imported:1,skipped:0,total:1};}};
  const make=(options={})=>c.EnergyBackupPort.create({target,documents,clock:()=>time,...options});
  const text=()=>c.EnergyBackupData.pack('household',c.EnergyLocalStore.blank(),{documents:[photo],now:NOW});
  return{c,documents,target,make,text,get writes(){return writes;},get restores(){return restores;},get snapshots(){return snapshots;},get plans(){return plans;},
    changePhotos(){photoRevision='b'.repeat(64);},failPlan(){planError=true;},failHousehold(){writeError=true;},failPhotos(){photoError=true;},setTime(value){time=value;}};
}
test('one encrypted payload includes photos while practice never reads the photo collection',async()=>{
  const f=fixture(),p=f.make(),prepared=await p.prepare();
  const decoded=f.c.EnergyBackupData.unpack(prepared.text,{now:NOW});
  assert.equal(decoded.documents.length,1);assert.equal(prepared.summary.photoCount,1);assert.equal(prepared.summary.hasPhotoArchive,true);assert.equal(f.snapshots,1);
  const example=await p.prepare({example:true});assert.equal(example.summary.photoCount,0);assert.equal(f.snapshots,1);assert.equal(f.writes,0);
  const browser=f.make({documents:null});assert.equal(browser.inspect(prepared.text).summary.photoCount,1);
  let reads=0;const unsupported=f.make({documents:null,target:{read(){reads++;throw Error('must not read');},replace(){assert.fail('must not write');}}});
  await assert.rejects(unsupported.preview(prepared.text),{code:'backup-photos-unavailable'});assert.equal(reads,0);
});
test('photo preflight and household revisions bind the confirmation before either store changes',async()=>{
  const f=fixture(),p=f.make(),preview=await p.preview(f.text());assert.equal(f.writes,0);assert.equal(f.restores,0);
  await assert.rejects(p.commit(preview.id,{confirmed:false}),{code:'backup-confirmation-required'});
  f.changePhotos();await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'backup-target-changed'});
  assert.equal(f.writes,0);assert.equal(f.restores,0);
  const blocked=fixture();blocked.failPlan();await assert.rejects(blocked.make().preview(blocked.text()));assert.equal(blocked.writes,0);
});
test('successful import explicitly confirms the append and preserves the household storage choice',async()=>{
  const f=fixture(),p=f.make(),preview=await p.preview(f.text());
  const result=await p.commit(preview.id,{confirmed:true});assert.equal(result.remembered,false);assert.equal(result.restored,true);
  assert.equal(result.photos.imported,1);assert.equal(result.photos.skipped,0);assert.equal(result.photoCount,1);assert.equal(f.restores,1);
  await assert.rejects(p.commit(preview.id,{confirmed:true}),{code:'backup-confirmation-required'});
});
test('household write failure never starts a photo write; later photo failure is explicit partial success',async()=>{
  const f=fixture(),p=f.make(),preview=await p.preview(f.text());f.failHousehold();await assert.rejects(p.commit(preview.id,{confirmed:true}));assert.equal(f.restores,0);
  const g=fixture(),q=g.make(),candidate=await q.preview(g.text());g.failPhotos();const result=await q.commit(candidate.id,{confirmed:true});
  assert.equal(g.writes,1);assert.equal(result.restored,true);assert.equal(result.photosPending,true);assert.equal(result.photos,undefined);assert.doesNotMatch(JSON.stringify(result),/private/);
});
test('closing or expiring during read-only preflight prevents both subsequent writes',async()=>{
  const f=fixture();let complete;
  f.documents.planRestore=()=>new Promise(resolve=>{complete=resolve;});const p=f.make();const checking=p.preview(f.text());
  for(let i=0;i<10;i++)await Promise.resolve();p.close();complete({revision:'a'.repeat(64),imported:1,skipped:0,total:1});
  await assert.rejects(checking,{code:'backup-cancelled'});assert.equal(f.writes,0);assert.equal(f.restores,0);
  const g=fixture(),q=g.make(),preview=await q.preview(g.text());
  g.documents.planRestore=async()=>{g.setTime(NOW+300000);return{revision:'a'.repeat(64),imported:1,skipped:0,total:1};};
  await assert.rejects(q.commit(preview.id,{confirmed:true}),{code:'backup-preview-expired'});assert.equal(g.writes,0);assert.equal(g.restores,0);
});
