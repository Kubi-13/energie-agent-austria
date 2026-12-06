/* Real WebCrypto with generated test codes. No account, password or user file. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash,hkdfSync,createCipheriv}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../dist/modules/backup-crypto.js'),'utf8');
const prefix='EAA-BACKUP-1:',alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const payload=JSON.stringify({kind:'synthetic-device-move',name:'Erfundener Haushalt',meter:'AT99999900000SYNTHETIC00000000001',note:'Grüße ⚡'});
function moduleFor({subtle={},random,available=true,address='https://first-device.example'}={}){
  const calls=[];
  const wrapper={};
  for(const name of ['digest','importKey','deriveKey','encrypt','decrypt'])wrapper[name]=(...args)=>{calls.push({name,args});return (subtle[name]||webcrypto.subtle[name].bind(webcrypto.subtle))(...args);};
  const context={TextEncoder,TextDecoder,AbortSignal,DOMException,atob,btoa,location:new URL(address),
    crypto:available?{subtle:wrapper,getRandomValues:random||webcrypto.getRandomValues.bind(webcrypto)}:undefined,
    fetch(){assert.fail('Crypto must never fetch');},localStorage:new Proxy({},{get(){assert.fail('Crypto must never access storage');}})};
  vm.createContext(context);vm.runInContext(source,context);return {api:context.EnergyBackupCrypto,calls,context};
}
const parsed=file=>JSON.parse(file.slice(prefix.length));
const fileFor=record=>prefix+JSON.stringify(record);
function flipped(value){const bytes=Buffer.from(value,'base64url');bytes[0]^=1;return bytes.toString('base64url');}

test('Generated recovery codes have 160 random bits and a checksum, allow plain typing, and never repair lookalikes',async()=>{
  const {api,calls}=moduleFor();const unique=new Set();
  for(let i=0;i<24;i++){
    const code=await api.createCode();assert.match(code,/^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){8}$/);
    assert.equal(await api.validateCode(code),true);unique.add(code);
    assert.equal(await api.validateCode(code.toLowerCase().replace(/-/g,'\u00a0\n')),true);
    const compact=code.replace(/-/g,''),last=compact.at(-1),changed=compact.slice(0,-1)+alphabet[(alphabet.indexOf(last)+1)%32];
    assert.equal(await api.validateCode(changed),false);
    for(const lookalike of ['O','I','L','U','ß','𝓐','\u200b'])assert.equal(await api.validateCode(lookalike+compact.slice(1)),false);
  }
  assert.equal(unique.size,24);assert.equal(calls.some(c=>c.name==='deriveKey'||c.name==='encrypt'),false);
  for(const value of [null,undefined,42,{},[],''.padEnd(201,'A')])assert.equal(await api.validateCode(value),false);
});

test('Generated code preserves every entropy bit and the documented file format interoperates with the separate Node cipher API',async()=>{
  const raw=Buffer.from(Array.from({length:20},(_,i)=>i)),c=moduleFor({random(bytes){assert.equal(bytes.length,20);bytes.set(raw);return bytes;}});
  function independentBase32(bytes,length){let value=BigInt('0x'+bytes.toString('hex')),text='';for(let i=0;i<length;i++){text=alphabet[Number(value%32n)]+text;value/=32n;}return text;}
  const body=independentBase32(raw,32),digest=createHash('sha256').update('EAA-BACKUP-CODE-1:').update(raw).digest();
  let checksumValue=(digest[0]<<12)|(digest[1]<<4)|(digest[2]>>>4),checksum='';
  for(let i=0;i<4;i++){checksum=alphabet[checksumValue&31]+checksum;checksumValue>>>=5;}
  const code=await c.api.createCode();assert.equal(code.replace(/-/g,''),body+checksum);
  const salt=Buffer.alloc(32,23),iv=Buffer.alloc(12,45),info=Buffer.from('Energie Agent Austria | portable backup | v1 | HKDF-SHA256 | AES-256-GCM');
  const key=hkdfSync('sha256',raw,salt,info,32),record={format:'EAA-BACKUP',version:1,kdf:'HKDF-SHA256',cipher:'AES-256-GCM',salt:salt.toString('base64url'),iv:iv.toString('base64url')};
  const engine=createCipheriv('aes-256-gcm',key,iv,{authTagLength:16});
  engine.setAAD(Buffer.from(JSON.stringify([record.format,record.version,record.kdf,record.cipher,record.salt,record.iv])));
  record.data=Buffer.concat([engine.update(payload,'utf8'),engine.final(),engine.getAuthTag()]).toString('base64url');
  assert.equal(await moduleFor().api.open(fileFor(record),code),payload);
});

test('Real encryption restores on an independent origin without the first passkey, and creates fresh salt/IV each time',async()=>{
  const first=moduleFor(),second=moduleFor({address:'https://replacement-device.example'}),code=await first.api.createCode();
  const files=[];
  for(let i=0;i<8;i++)files.push(await first.api.seal(payload,code));
  assert.equal(new Set(files).size,8);assert.equal(new Set(files.map(x=>parsed(x).salt)).size,8);assert.equal(new Set(files.map(x=>parsed(x).iv)).size,8);
  for(const file of files){assert.equal(await second.api.open(file,code),payload);assert.ok(!file.includes('Erfundener')&&!file.includes('SYNTHETIC')&&!file.includes(code.replace(/-/g,'')));}
  const record=parsed(files[0]);assert.deepEqual(Object.keys(record),['format','version','kdf','cipher','salt','iv','data']);
  assert.equal(Buffer.from(record.salt,'base64url').length,32);assert.equal(Buffer.from(record.iv,'base64url').length,12);
  for(const c of first.calls.filter(c=>c.name==='deriveKey')){assert.equal(c.args[0].name,'HKDF');assert.equal(c.args[0].hash,'SHA-256');assert.equal(c.args[2].length,256);assert.equal(c.args[3],false);}
  for(const c of first.calls.filter(c=>c.name==='encrypt')){assert.equal(c.args[0].tagLength,128);assert.equal(c.args[1].extractable,false);}
});

test('Every cryptographic envelope component and a different valid code fail closed without plaintext',async()=>{
  const {api}=moduleFor(),code=await api.createCode(),other=await api.createCode(),file=await api.seal(payload,code),record=parsed(file);
  await assert.rejects(api.open(file,other),error=>error.code==='backup-open-failed'&&!error.message.includes('Erfundener'));
  for(const key of ['salt','iv','data'])await assert.rejects(api.open(fileFor({...record,[key]:flipped(record[key])}),code),{code:'backup-open-failed'});
  for(const change of [{format:'Other App'},{version:2},{kdf:'PBKDF2'},{cipher:'AES-CBC'}])await assert.rejects(api.open(fileFor({...record,...change}),code),{code:'backup-invalid-file'});
});

test('Malformed, duplicate, noncanonical and oversized files are rejected before key derivation',async()=>{
  const {api,calls}=moduleFor(),code=await api.createCode(),file=await api.seal(payload,code),record=parsed(file);calls.length=0;
  const duplicates=file.replace('"version":1','"version":1,"version":1');
  const alternateSalt=record.salt.slice(0,-1)+'B';
  const bad=[null,{},[],file+'\n',' '+file,prefix+'null',prefix+'{}',prefix+'[]',prefix+'{',file.replace(prefix,'EAA-BACKUP-2:'),
    duplicates,file.replace('"version":1','"version":1.0'),file.replace('EAA-BACKUP"','EAA-BA\\u0043KUP"'),
    fileFor({...record,salt:record.salt+'='}),fileFor({...record,iv:record.iv+'='}),fileFor({...record,data:'AA'}),
    fileFor({...record,data:'A'.repeat(api.maxFileBytes)}),fileFor({...record,extra:'ignored?'}),file.replace('"version":1','"__proto__":{"polluted":true},"version":1'),
    prefix+' '.repeat(api.maxFileBytes),fileFor({...record,salt:'A'.repeat(43)})+' '];
  for(const value of bad)await assert.rejects(api.open(value,code),{code:'backup-invalid-file'});
  // A 32-byte salt occupies 43 base64 symbols; its last two padding bits must be zero.
  await assert.rejects(api.open(fileFor({...record,salt:alternateSalt}),code),{code:'backup-invalid-file'});
  assert.equal(calls.length,0);assert.equal({}.polluted,undefined);
});

test('Unsupported payloads, unpaired surrogates, options getters and arbitrary pseudo-signals cannot be coerced',async()=>{
  const {api}=moduleFor(),code=await api.createCode();let touched=0;
  for(const value of ['',null,[],{},7,'\ud800','X'.repeat(api.maxText+1),{toString(){touched++;return payload;}}])await assert.rejects(api.seal(value,code),{code:'backup-invalid-data'});
  const options=Object.defineProperty({},'signal',{get(){touched++;return undefined;}});
  await assert.rejects(api.seal(payload,code,options),{code:'backup-invalid-data'});
  await assert.rejects(api.seal(payload,code,{signal:{aborted:false}}),{code:'backup-invalid-data'});
  assert.equal(touched,0);
  const text='\ufeffGrüße\n⚡';assert.equal(await api.open(await api.seal(text,code),code),text);
});

test('Legacy maximum Unicode payload remains readable without leaking its contents into the file',async()=>{
  const {api}=moduleFor(),code=await api.createCode(),text='界'.repeat(1200000),file=await api.seal(text,code);
  assert.ok(file.length<=api.maxFileBytes);assert.ok(!file.includes('界'));
  assert.equal(await api.open(file,code),text);
});

test('Photo-sized text and UTF8-byte limits reject overflow without encrypting',async()=>{
  const {api,calls}=moduleFor(),code=await api.createCode();calls.length=0;
  await assert.rejects(api.seal('X'.repeat(api.maxText+1),code),{code:'backup-invalid-data'});
  await assert.rejects(api.seal('界'.repeat(Math.floor(api.maxClearBytes/3)+1),code),{code:'backup-invalid-data'});
  assert.equal(calls.some(call=>call.name==='deriveKey'||call.name==='encrypt'),false);
});

test('Abort before work and after encryption never releases an envelope, and busy protection lasts until crypto settles',async()=>{
  let release,started;const began=new Promise(resolve=>{started=resolve;});
  const hold=new Promise(resolve=>{release=resolve;});
  const {api}=moduleFor({subtle:{async encrypt(...args){const result=await webcrypto.subtle.encrypt(...args);started();await hold;return result;}}});
  const code=await api.createCode(),cancelled=new AbortController();cancelled.abort();
  await assert.rejects(api.seal(payload,code,{signal:cancelled.signal}),{name:'AbortError'});
  const controller=new AbortController(),pending=api.seal(payload,code,{signal:controller.signal});await began;
  await assert.rejects(api.seal(payload,code),{code:'backup-busy'});await assert.rejects(api.open(prefix+'{}',code),{code:'backup-busy'});
  controller.abort();await assert.rejects(api.seal(payload,code),{code:'backup-busy'});
  release();await assert.rejects(pending,{name:'AbortError'});
  assert.equal(await api.open(await api.seal(payload,code),code),payload);
});

test('Abort after decryption drops the clear result and clears owned transient arrays',async()=>{
  let controller,decrypted;const {api,calls}=moduleFor({subtle:{async decrypt(...args){decrypted=await webcrypto.subtle.decrypt(...args);controller.abort();return decrypted;}}});
  const code=await api.createCode(),file=await api.seal(payload,code);controller=new AbortController();
  await assert.rejects(api.open(file,code,{signal:controller.signal}),{name:'AbortError'});
  assert.ok(new Uint8Array(decrypted).every(value=>value===0));
  for(const call of calls.filter(call=>call.name==='importKey'))assert.ok(call.args[1].every(value=>value===0));
  for(const call of calls.filter(call=>call.name==='encrypt'))assert.ok(call.args[2].every(value=>value===0));
});

test('Missing crypto and engine failures produce only fixed safe errors and release the operation lock',async()=>{
  const absent=moduleFor({available:false});assert.equal(absent.api.supported(),false);await assert.rejects(absent.api.createCode(),{code:'backup-unavailable'});
  const brokenRandom=moduleFor({random(){throw Error('SYNTHETIC PRIVATE ENGINE DETAIL');}});
  await assert.rejects(brokenRandom.api.createCode(),error=>error.code==='backup-unavailable'&&!error.message.includes('PRIVATE'));
  let fail=true;const c=moduleFor({subtle:{encrypt(...args){if(fail)throw Error('SYNTHETIC PRIVATE ENGINE DETAIL');return webcrypto.subtle.encrypt(...args);}}});
  const code=await c.api.createCode();await assert.rejects(c.api.seal(payload,code),error=>error.code==='backup-unavailable'&&!error.message.includes('PRIVATE'));
  fail=false;assert.equal(await c.api.open(await c.api.seal(payload,code),code),payload);
});
