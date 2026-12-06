/* Synthetic portable-photo payloads and actual WebCrypto. No device, profile or file picker. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const NOW=Date.parse('2026-12-05T12:00:00Z'),DAY=86400000,METER='AT0010001010012345678901234567890';
// Original, generated two-pixel JPEG containing only a purple square.
const SMALL_JPEG='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxyiiivqj0T//Z';
const photo=(index=1,extra={})=>({id:index.toString(16).padStart(32,'0'),createdAt:NOW-1000,operatorId:'wienernetze',meterId:METER,serialNumber:'ISKTEST20261205',model:'AM550 Beispiel',image:'data:image/jpeg;base64,'+SMALL_JPEG,...extra});
function environment(){
  const c=vm.createContext({Intl,Date,TextEncoder,TextDecoder,AbortSignal,DOMException,atob,btoa,crypto:webcrypto,
    fetch(){assert.fail('Portable photo backup must not use a network');},localStorage:new Proxy({},{get(){assert.fail('Portable data must not access any profile');}})});
  for(const name of ['operator-directory','day-analysis','source-registry','local-store','backup-data','backup-crypto'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  const household=()=>{const p=c.EnergyLocalStore.blank();p.meterId=METER;p.invoiceSetup={meterId:METER,operatorId:'wienernetze'};p.contract.supplier='Erfundener Haushalt';return p;};
  return {data:c.EnergyBackupData,crypto:c.EnergyBackupCrypto,household,c};
}
const clone=value=>JSON.parse(JSON.stringify(value));

test('Photo payload v2 keeps complete image and attribution; legacy household/setup files remain readable',()=>{
  const {data,household}=environment(),model=household();
  const legacy=data.pack('household',model,{now:NOW}),v1=data.unpack(legacy,{now:NOW});
  assert.equal(JSON.parse(legacy).version,1);assert.equal(v1.documents,null);assert.equal(v1.summary.photoCount,0);assert.equal(v1.summary.hasPhotoArchive,false);
  const setup=data.unpack(data.pack('invoice-setup',{version:1,meterId:METER,operatorId:'wienernetze'},{now:NOW}),{now:NOW});assert.equal(setup.documents,null);
  const text=data.pack('household',model,{now:NOW,documents:[photo()]}),body=data.unpack(text,{now:NOW});
  assert.deepEqual(Object.keys(JSON.parse(text)),['version','kind','example','createdAt','data','documents']);
  assert.equal(JSON.parse(text).version,2);assert.equal(body.summary.photoCount,1);assert.equal(body.summary.hasPhotoArchive,true);
  assert.deepEqual(clone(body.data),clone(model));assert.deepEqual(clone(body.documents),[photo()]);
  assert.equal(Object.isFrozen(body.documents),true);assert.equal(Object.isFrozen(body.documents[0]),true);
});

test('Only exact bounded photo records can be decoded; paths, secrets and duplicate IDs are rejected',()=>{
  const {data,household}=environment(),valid=JSON.parse(data.pack('household',household(),{now:NOW,documents:[photo()]}));
  const edits=[b=>b.apiKey='invented',b=>b.documents[0].secret='invented',b=>delete b.documents[0].image,
    b=>b.documents[0].image='file:///not-an-image',b=>b.documents[0].image='https://invalid.example/photo',
    b=>b.documents[0].id='../private',b=>b.documents[0].createdAt=NOW+300001,b=>b.documents[0].createdAt=-1,
    b=>b.documents[0].meterId='AT123',b=>b.documents[0].serialNumber='NO-DIGITS',b=>b.documents[0].serialNumber='AB/123',
    b=>b.documents[0].model='\ud800',b=>b.documents[0].model='name\nline',b=>b.documents[0].model='x'.repeat(101),
    b=>b.documents[0].operatorId='x'.repeat(65),b=>b.documents.push({...b.documents[0]}),b=>b.documents=Array(21).fill(photo()),
    b=>b.kind='invoice-setup',b=>b.version=3,b=>b.documents={},b=>{b.documents[0].meterId=null;b.documents[0].serialNumber=null;}];
  for(const edit of edits){const body=clone(valid);edit(body);assert.throws(()=>data.unpack(JSON.stringify(body),{now:NOW}),{code:'backup-invalid-data'});}
  for(const invalid of ['data:image/jpeg;base64,/9j//9l=','data:image/jpeg;base64,AAAA','data:image/svg+xml;base64,/9j//9k=','data:image/jpeg;base64,/9j//9k=\n']){
    assert.throws(()=>data.pack('household',household(),{now:NOW,documents:[photo(1,{image:invalid})]}),{code:'backup-invalid-data'});
  }
});

test('Photo v2 rejects duplicate JSON keys and alternate representations while preserving legacy formatting',()=>{
  const {data,household}=environment(),text=data.pack('household',household(),{now:NOW,documents:[photo()]});
  for(const altered of [text.replace('"version":2','"version":2,"version":2'),text.replace('"id":','"id":"'+'0'.repeat(32)+'","id":'),
    text.replace('"version":2','"version":2.0'),text+'\n',' '+text,text.replace('AM550 Beispiel','AM550 Be\\u0069spiel')]){
    assert.throws(()=>data.unpack(altered,{now:NOW}),{code:'backup-invalid-data'});
  }
  const v1=JSON.parse(data.pack('household',household(),{now:NOW}));assert.equal(data.unpack(JSON.stringify(v1,null,2),{now:NOW}).documents,null);
});

test('Photo count never turns an example rehearsal into a personal-photo backup',()=>{
  const {data,household}=environment();assert.throws(()=>data.pack('household',household(),{now:NOW,example:true,documents:[photo()]}),{code:'backup-invalid-data'});
  const own=JSON.parse(data.pack('household',household(),{now:NOW,documents:[photo()]}));own.example=true;
  assert.throws(()=>data.unpack(JSON.stringify(own),{now:NOW}),{code:'backup-invalid-data'});
  assert.equal(data.unpack(data.example(NOW),{now:NOW}).documents,null);
  const empty=data.unpack(data.pack('household',household(),{now:NOW,example:true,documents:[]}),{now:NOW});assert.equal(empty.summary.photoCount,0);
});

test('Photos retain old dates independently of consumption retention and do not widen household limits',()=>{
  const {data,household,c}=environment(),old=NOW-31*DAY,profile=household();
  const day=c.EnergyDayAnalysis.example(old);delete day.demo;profile.entries=[{sourceId:'wienernetze.experimentalapi',receivedAt:old,day}];
  const text=data.pack('household',profile,{now:old,documents:[photo(1,{createdAt:old})]});
  const restored=data.unpack(text,{now:NOW});assert.equal(restored.data.entries.length,0);assert.equal(restored.documents.length,1);assert.equal(restored.documents[0].createdAt,old);
  assert.throws(()=>data.pack('household',{...household(),unexpected:'x'.repeat(data.maxHouseholdText)},{now:NOW,documents:[photo()]}),{code:'backup-invalid-data'});
  const getter=photo();let touched=0;Object.defineProperty(getter,'model',{get(){touched++;return 'secret';},enumerable:true});
  assert.throws(()=>data.pack('household',household(),{now:NOW,documents:[getter]}),{code:'backup-invalid-data'});assert.equal(touched,0);
});

test('Actual photo backup encryption restores in an independent crypto context; wrong code and tampering reject',async()=>{
  const first=environment(),second=environment(),text=first.data.pack('household',first.household(),{now:NOW,documents:[photo()]}),code=await first.crypto.createCode(),other=await first.crypto.createCode();
  const file=await first.crypto.seal(text,code);assert.ok(!file.includes(METER)&&!file.includes('ISKTEST')&&!file.includes(SMALL_JPEG)&&!file.includes(code));
  const restored=second.data.unpack(await second.crypto.open(file,code),{now:NOW});assert.deepEqual(clone(restored.documents),[photo()]);
  await assert.rejects(second.crypto.open(file,other),{code:'backup-open-failed'});
  const prefix='EAA-BACKUP-1:',record=JSON.parse(file.slice(prefix.length)),bytes=Buffer.from(record.data,'base64url');bytes[42]^=1;record.data=bytes.toString('base64url');
  await assert.rejects(second.crypto.open(prefix+JSON.stringify(record),code),{code:'backup-open-failed'});
});

test('Twenty maximum-sized photo envelopes fit and survive actual encrypt/decrypt without loss',async t=>{
  const started=Date.now(),e=environment(),raw=Buffer.alloc(e.data.maxPhotoBytes,0);
  raw[0]=255;raw[1]=216;raw[2]=255;raw[raw.length-2]=255;raw[raw.length-1]=217;
  // Deliberately tests the bounded portable JPEG envelope, not Android bitmap
  // validity; native decoding/re-encoding is tested on the device separately.
  const image='data:image/jpeg;base64,'+raw.toString('base64'),documents=Array.from({length:20},(_,i)=>photo(i+1,{image}));
  const text=e.data.pack('household',e.household(),{now:NOW,documents}),code=await e.crypto.createCode(),file=await e.crypto.seal(text,code);
  assert.ok(text.length>16*1024*1024);assert.ok(text.length<=e.data.maxText);assert.ok(file.length>20*1024*1024);assert.ok(file.length<=e.crypto.maxFileBytes);
  const opened=await e.crypto.open(file,code);assert.equal(opened,text);
  const restored=e.data.unpack(opened,{now:NOW});assert.equal(restored.documents.length,20);
  const sha=createHash('sha256').update(raw).digest('hex');
  for(const entry of restored.documents)assert.equal(createHash('sha256').update(Buffer.from(entry.image.slice(23),'base64')).digest('hex'),sha);
  const oversized='data:image/jpeg;base64,'+Buffer.concat([raw.subarray(0,-2),Buffer.from([0,255,217])]).toString('base64');
  assert.throws(()=>e.data.pack('household',e.household(),{now:NOW,documents:[photo(1,{image:oversized})]}),{code:'backup-invalid-data'});
  t.diagnostic(`20 photo envelopes, ${text.length} clear characters and ${file.length} ciphertext-file bytes; ${Date.now()-started} ms on host. No Android memory claim.`);
});
