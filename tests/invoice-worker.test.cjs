/* Private OCR worker boundaries. Native calls are fakes; hashes use real SHA256. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),vendor=path.join(root,'dist/vendor/invoice-ocr');
const source=fs.readFileSync(path.join(root,'dist/modules/invoice-worker.js'),'utf8');
const wasmBytes=fs.readFileSync(path.join(vendor,'eaa-ocr-core.wasm'));
const modelBytes=fs.readFileSync(path.join(vendor,'deu.traineddata'));
const origin='https://ocr.example.test',base=origin+'/vendor/invoice-ocr/';
const tick=()=>new Promise(r=>setImmediate(r));
const payloads=()=>[
  {options:{lstmOnly:true,corePath:base+'eaa-ocr-core.js',logging:false}},
  {langs:'deu',options:{langPath:base,cacheMethod:'none',gzip:false,lstmOnly:true}},
  {langs:'deu',oem:1,config:{}},
  {params:{tessedit_pageseg_mode:'3',user_defined_dpi:'300'}},
  {image:{data:new Uint8Array([0,5,10,255]),width:1,height:1},options:{},output:{text:true}}
];
const actions=['load','loadLanguage','initialize','setParameters','recognize'];
function fixture(config={}){
  const state={responses:[],fetches:[],hashes:[],compiled:0,imports:[],inits:0,recognitions:[],malloc:[],frees:[],zeroAtFree:[],destroyed:0,cancelled:0,released:0,nativeCalls:[]};
  class Memory {constructor(){this.buffer=new ArrayBuffer(20*1024*1024);}}
  const memory=new Memory();
  const versionPointer=18*1024*1024,leptPointer=versionPointer+512,textPointer=versionPointer+1024;
  function writeText(pointer,text,terminated=true){
    const data=new TextEncoder().encode(text);new Uint8Array(memory.buffer,pointer,data.length).set(data);
    if(terminated)new Uint8Array(memory.buffer)[pointer+data.length]=0;
    return data.length;
  }
  writeText(versionPointer,config.version??'5.5.5');writeText(leptPointer,config.leptVersion??'leptonica-1.87.0');
  const text=config.text??'Erfundener Zählpunkt';
  const textLength=writeText(textPointer,text);
  if(config.invalidUtf8)new Uint8Array(memory.buffer,textPointer,2).set([0xc3,0x28]);
  const core={
    _malloc(size){state.malloc.push(size);return (state.malloc.length===1?config.modelPointer:config.pointer)??8;},
    _free(pointer){state.frees.push(pointer);state.zeroAtFree.push(new Uint8Array(memory.buffer,pointer,state.malloc.at(-1)).every(x=>x===0));},
    _eaa_version(){state.nativeCalls.push('version');return config.versionPointer??versionPointer;},
    _eaa_leptonica_version(){state.nativeCalls.push('leptonicaVersion');return leptPointer;},
    _eaa_init(...args){state.nativeCalls.push('init');state.inits++;state.initArgs=args;
      state.modelHashAtInit=crypto.createHash('sha256').update(new Uint8Array(memory.buffer,args[0],args[1])).digest('hex');
      if(config.nativeError==='init')throw Error('PRIVATE_ENGINE_DETAILS');return config.initStatus??0;
    },
    _eaa_recognize_rgba(...args){state.nativeCalls.push('recognize');state.recognitions.push(args);
      if(config.growMemoryOnRecognize){const next=new ArrayBuffer(memory.buffer.byteLength+4*1024*1024);new Uint8Array(next).set(new Uint8Array(memory.buffer));memory.buffer=next;state.grewMemory=true;}
      if(config.nativeError==='recognize')throw Error('PRIVATE_RECOGNIZE_DETAILS');return config.recognizeStatus??0;
    },
    _eaa_text_ptr(){if(config.nativeError==='text')throw Error('PRIVATE_TEXT_DETAILS');return config.textPointer??textPointer;},
    _eaa_text_length(){return config.textLength??textLength;},
    _eaa_confidence(){if(config.nativeError==='confidence')throw Error('PRIVATE_CONFIDENCE_DETAILS');return config.confidence??91;},
    _eaa_destroy(){state.nativeCalls.push('destroy');state.destroyed++;if(config.nativeError==='destroy')throw Error('PRIVATE_CLEANUP_DETAILS');}
  };
  class Instance {constructor(){if(config.nativeError==='instantiate')throw Error('PRIVATE_WASM_DETAILS');this.exports={memory};}}
  const self={location:new URL(config.location??origin+'/modules/invoice-worker.js'),crypto:{subtle:{async digest(algorithm,data){
    assert.equal(algorithm,'SHA-256');state.hashes.push(data.byteLength);const b=crypto.createHash('sha256').update(data).digest();return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  }}},postMessage(message){state.responses.push(message);}};
  const context=vm.createContext({self,URL,Uint8Array,ArrayBuffer,Number,Object,Promise,Error,TextDecoder,
    WebAssembly:{Memory,Instance,async compile(data){state.compiled++;assert.equal(data.byteLength,1905620);if(config.nativeError==='compile')throw Error('PRIVATE_COMPILE_DETAILS');return{};}},
    async fetch(url,options){
      assert.deepEqual(JSON.parse(JSON.stringify(options)),{credentials:'omit',cache:'no-store',redirect:'error'});state.fetches.push(url);
      const kind=url.endsWith('.wasm')?'wasm':'model',mutation=config[kind];
      assert.equal(url,base+(kind==='wasm'?'eaa-ocr-core.wasm':'deu.traineddata'));
      if(mutation==='error')throw Error('PRIVATE_FETCH_DETAILS');
      let data=new Uint8Array(kind==='wasm'?wasmBytes:modelBytes);
      if(mutation==='short')data=data.subarray(0,data.length-1);
      if(mutation==='long'){const extra=new Uint8Array(data.length+1);extra.set(data);data=extra;}
      if(mutation==='hash'){data=data.slice();data[Math.floor(data.length/2)]^=1;}
      let read=0;
      return {ok:mutation!=='status',redirected:mutation==='redirect',url:mutation==='url'?'https://other.invalid/private':url,
        body:mutation==='body'?null:{getReader(){return {async read(){
          if(read++===0){if(kind==='wasm'&&config.wasmReadGate)await config.wasmReadGate;return {done:false,value:mutation==='empty'?new Uint8Array():data};}
          return {done:true};
        },async cancel(){state.cancelled++;},releaseLock(){state.released++;}};}}};
    },
    importScripts(url){state.imports.push(url);assert.equal(url,base+'eaa-ocr-core.js');context.EAAOcrCore=async options=>{
      assert.equal(typeof options.locateFile,'function');assert.throws(()=>options.locateFile('private'),/invoice-ocr-failed/);
      await new Promise(resolve=>options.instantiateWasm({},()=>resolve()));return core;
    };}
  });
  vm.runInContext(source,context);
  async function send(index,payload=payloads()[index-1],extra={}){return self.onmessage({data:{workerId:'invoice',jobId:String(index),action:actions[index-1],payload,...extra}});}
  return {state,send,dispatch:message=>self.onmessage({data:message}),core,memory};
}
async function advance(f,steps=4){for(let i=1;i<=steps;i++){await f.send(i);assert.equal(f.state.responses.at(-1).status,'resolve','valid preparation step '+i);}}
function rejected(f){const response=f.state.responses.at(-1);assert.equal(response?.status,'reject');assert.deepEqual(JSON.parse(JSON.stringify(response.data)),{code:'invoice-ocr-failed'});assert.doesNotMatch(JSON.stringify(response),/PRIVATE|ENCODED|https:\/\/other/);}

test('Pinned raw model and WASM pass real SHA256 before narrow C-ABI init; only bounded RGBA reaches recognition',async()=>{
  const f=fixture();await advance(f);await f.send(5);
  assert.equal(f.state.responses.at(-1).status,'resolve');assert.equal(f.state.responses.at(-1).data.text,'Erfundener Zählpunkt');
  assert.deepEqual(f.state.hashes,[1905620,2070514]);assert.equal(f.state.compiled,1);
  assert.equal(f.state.inits,1);assert.deepEqual(f.state.initArgs,[8,2070514]);assert.deepEqual(f.state.recognitions,[[8,4,1,1]]);
  assert.equal(f.state.modelHashAtInit,'a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03');
  assert.deepEqual(f.state.nativeCalls,['version','leptonicaVersion','init','recognize','destroy']);
  assert.deepEqual(f.state.frees,[8,8]);assert.deepEqual(f.state.zeroAtFree,[true,true]);assert.equal(f.state.destroyed,1);
  assert.deepEqual(Object.keys(f.core).sort(),['_malloc','_free','_eaa_version','_eaa_leptonica_version','_eaa_init','_eaa_recognize_rgba','_eaa_text_ptr','_eaa_text_length','_eaa_confidence','_eaa_destroy'].sort());
});

for(const kind of ['wasm','model'])for(const mutation of ['hash','short','long','redirect','url','status','body','empty','error']){
  test(`${kind}: ${mutation} fails closed before compile or C-ABI init`,async()=>{
    const f=fixture({[kind]:mutation});if(kind==='model')await advance(f,1);await f.send(kind==='wasm'?1:2);rejected(f);
    assert.equal(f.state.inits,0);assert.equal(f.state.recognitions.length,0);assert.equal(f.state.malloc.length,0);
    if(kind==='wasm'){assert.equal(f.state.compiled,0);assert.equal(f.state.imports.length,0);}
    assert.equal(f.state.compiled,kind==='wasm'?0:1);
    if(['long','empty'].includes(mutation))assert.equal(f.state.cancelled,1);
  });
}

test('Out-of-order, repeated and parallel valid-looking jobs poison only this disposable worker',async()=>{
  for(const order of [[2],[1,1],[1,3]]){const f=fixture();for(const index of order)await f.send(index);rejected(f);const before=f.state.responses.length;await f.send(1);assert.equal(f.state.responses.length,before);assert.equal(f.state.inits,0);}
  let release;const gate=new Promise(r=>{release=r;}),f=fixture({wasmReadGate:gate});
  const first=f.send(1);await tick();await f.send(2);rejected(f);release();await first;
  assert.equal(f.state.responses.filter(x=>x.status==='resolve').length,0);assert.equal(f.state.inits,0);
});

test('Malformed envelopes and generic FS/language/URL actions cannot execute or expose an error detail',async()=>{
  const f=fixture();
  for(const message of [null,[],{}, {workerId:'other',jobId:'1',action:'load',payload:{}}, {workerId:'invoice',jobId:'1',action:'FS',payload:{method:'readFile',path:'/private'}}, {workerId:'invoice',jobId:'1',action:'load',payload:{},extra:'private'}, {workerId:'invoice',jobId:'6',action:'recognize',payload:{}}])await f.dispatch(message);
  assert.equal(f.state.responses.length,0);assert.equal(f.state.fetches.length,0);assert.equal(f.state.inits,0);
  await advance(f,1);assert.equal(f.state.responses[0].status,'resolve');
});

test('Core/model paths, language options, native config and additional fields are fixed',async()=>{
  const variants=[
    [1,p=>{p.options.corePath='https://other.invalid/core.js';}],
    [1,p=>{p.options.corePath=base+'../private';}],
    [1,p=>{p.options.logging=true;}],
    [1,p=>{p.options.private='secret';}],
    [2,p=>{p.langs='eng';}],
    [2,p=>{p.options.gzip=true;}],
    [2,p=>{p.options.langPath='file:///private/';}],
    [2,p=>{p.options.cacheMethod='write';}],
    [2,p=>{p.modelBytes=new Uint8Array([1]);}],
    [3,p=>{p.oem=0;}],
    [3,p=>{p.config.debug_file='/private';}],
    [4,p=>{p.params.tessedit_write_images='1';}],
    [4,p=>{p.params.user_defined_dpi='999';}]
  ];
  for(const [index,mutate] of variants){const f=fixture();await advance(f,index-1);const p=payloads()[index-1];mutate(p);await f.send(index,p);rejected(f);assert.equal(f.state.recognitions.length,0);}
  for(const location of [origin+'/modules/invoice-worker.js?path=private',origin+'/modules/invoice-worker.js#model']){const f=fixture({location});await f.send(1);rejected(f);assert.equal(f.state.fetches.length,0);}
});

test('RGBA dimensions, types, extra fields and byte length fail before native allocation',async()=>{
  const bad=[
    {data:new Uint8Array(4),width:0,height:1},{data:new Uint8Array(4),width:-1,height:1},
    {data:new Uint8Array(4),width:1.5,height:1},{data:new Uint8Array(4),width:'1',height:1},
    {data:new Uint8Array(4),width:3201,height:1},{data:new Uint8Array(4),width:2001,height:2000},
    {data:new Uint8Array(3),width:1,height:1},{data:new Uint8Array(5),width:1,height:1},
    {data:new Uint8ClampedArray(4),width:1,height:1},{data:'https://other.invalid/invoice',width:1,height:1},
    {data:new Uint8Array(4),width:1,height:1,path:'/private'}
  ];
  for(const image of bad){const f=fixture();await advance(f);const before=f.state.malloc.length;await f.send(5,{image,options:{},output:{text:true}});rejected(f);assert.equal(f.state.malloc.length,before);assert.equal(f.state.recognitions.length,0);}
  for(const mutate of [p=>{p.options.rectangle={left:0};},p=>{p.output.pdf=true;},p=>{p.path='/private';}]){const f=fixture();await advance(f);const before=f.state.malloc.length;const p=payloads()[4];mutate(p);await f.send(5,p);rejected(f);assert.equal(f.state.malloc.length,before);}
});

test('Exact four-million-pixel ceiling remains usable and the buffer is erased before free',async()=>{
  const f=fixture();await advance(f);await f.send(5,{image:{data:new Uint8Array(16000000).fill(17),width:2000,height:2000},options:{},output:{text:true}});
  assert.equal(f.state.responses.at(-1).status,'resolve');assert.deepEqual(f.state.recognitions,[[8,16000000,2000,2000]]);assert.deepEqual(f.state.zeroAtFree,[true,true]);
});

test('Native failures, wrong engine build and unsafe output are reduced to one fixed error',async()=>{
  for(const nativeError of ['compile','instantiate','init','recognize','text','confidence']){
    const f=fixture({nativeError});for(let index=1;index<=5;index++){await f.send(index);if(f.state.responses.at(-1).status==='reject')break;}rejected(f);
    assert.ok(f.state.zeroAtFree.every(Boolean));
  }
  for(const config of [{version:'unknown-private-build'},{leptVersion:'unknown-leptonica'},{initStatus:1},{recognizeStatus:1},{text:'x'.repeat(60001)},{confidence:NaN},{confidence:Infinity}]){
    const f=fixture(config);for(let index=1;index<=5;index++){await f.send(index);if(f.state.responses.at(-1).status==='reject')break;}rejected(f);
  }
});

test('ASCII, German UTF-8, emoji and an empty native result retain exact text and bounded confidence',async()=>{
  for(const text of ['STROMRECHNUNG 2026','Österreich – Grüße aus Wien € 🔋\n','']){
    const f=fixture({text});await advance(f);await f.send(5);
    assert.equal(f.state.responses.at(-1).status,'resolve');assert.equal(f.state.responses.at(-1).data.text,text);
    assert.equal(f.state.responses.at(-1).data.confidence,91);assert.equal(f.state.destroyed,1);
  }
  for(const [confidence,expected] of [[-1,0],[0,0],[100,100],[101,100]]){
    const f=fixture({confidence});await advance(f);await f.send(5);assert.equal(f.state.responses.at(-1).data.confidence,expected);
  }
});

test('Returned C-ABI pointers, lengths and UTF-8 are checked before exposing native text',async()=>{
  for(const config of [{textPointer:0},{textPointer:-1},{textPointer:20*1024*1024},{textLength:-1},{textLength:1.5},{textLength:'1'},{textLength:240001},{invalidUtf8:true}]){
    const f=fixture(config);await advance(f);await f.send(5);rejected(f);
    assert.deepEqual(f.state.zeroAtFree,[true,true]);assert.ok(f.state.destroyed>=1);
  }
});

test('A native memory growth uses fresh buffer views for result reading and pixel cleanup',async()=>{
  const f=fixture({growMemoryOnRecognize:true,text:'Frischer Speicher: Österreich'});await advance(f);await f.send(5);
  assert.equal(f.state.grewMemory,true);assert.equal(f.state.responses.at(-1).status,'resolve');
  assert.equal(f.state.responses.at(-1).data.text,'Frischer Speicher: Österreich');assert.deepEqual(f.state.zeroAtFree,[true,true]);
});

test('Missing C functions and an unterminated version cannot proceed to model initialization',async()=>{
  for(const missing of ['_eaa_init','_eaa_text_length','_eaa_destroy']){
    const f=fixture();delete f.core[missing];await f.send(1);rejected(f);assert.equal(f.state.inits,0);
  }
  const f=fixture({version:'v'.repeat(129)});await f.send(1);rejected(f);assert.equal(f.state.inits,0);
});

test('A failed native allocation never reaches init or recognition and closes the disposable engine',async()=>{
  const model=fixture({modelPointer:0});await advance(model,2);await model.send(3);rejected(model);
  assert.equal(model.state.inits,0);assert.deepEqual(model.state.frees,[]);assert.equal(model.state.destroyed,1);
  const image=fixture({pointer:0});await advance(image);await image.send(5);rejected(image);
  assert.equal(image.state.recognitions.length,0);assert.deepEqual(image.state.frees,[8]);assert.equal(image.state.destroyed,1);
});

test('A cleanup exception is contained and cannot replace a completed normal OCR result',async()=>{
  const f=fixture({nativeError:'destroy'});await advance(f);await f.send(5);
  assert.equal(f.state.responses.at(-1).status,'resolve');assert.equal(f.state.responses.at(-1).data.text,'Erfundener Zählpunkt');
  assert.equal(f.state.destroyed,1);assert.deepEqual(f.state.zeroAtFree,[true,true]);assert.doesNotMatch(JSON.stringify(f.state.responses),/PRIVATE/);
});

test('Worker has no persistent stores, dynamic model/config import, encoded-image path or logging API',()=>{
  for(const token of ['localStorage','sessionStorage','indexedDB','caches.','XMLHttpRequest','console.','SetImageFile(','pixReadMem(','FS.writeFile','FS.readFile','ReadConfigFile(','FS_createDataFile','TessBaseAPI'])assert.equal(source.includes(token),false,token);
  assert.match(source,/_eaa_init\(pointer,model\.byteLength\)/);
  assert.match(source,/_eaa_recognize_rgba\(pointer,data\.byteLength,width,height\)/);
});
