const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../dist/modules/invoice-ocr.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const reply=(message,status,data)=>({workerId:message.workerId,jobId:message.jobId,action:message.action,status,data});
function png(width=1200,height=800){
  const bytes=new Uint8Array(24),view=new DataView(bytes.buffer);
  bytes.set([137,80,78,71,13,10,26,10]);bytes.set([73,72,68,82],12);
  view.setUint32(16,width);view.setUint32(20,height);return new Blob([bytes],{type:'image/png'});
}
function setup(config={}){
  const state={workers:[],messages:[],decodeCount:0,closeCount:0,canvases:[],timers:new Map(),counter:0};
  const c=vm.createContext({Blob,URL,DOMException,Uint8Array,DataView,Math,Number,AbortController,AbortSignal,EventTarget,
    location:{origin:config.origin||'https://local.example'},
    document:{currentScript:{src:'https://local.example/modules/invoice-ocr.js'},createElement(tag){
      assert.equal(tag,'canvas');const canvas={width:0,height:0,getContext(){return {fillRect(){},drawImage(){},getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(255)};}};}};
      state.canvases.push(canvas);return canvas;
    }},
    createImageBitmap:async()=>{state.decodeCount++;if(config.decode)await config.decode();return {width:config.width||1200,height:config.height||800,close(){state.closeCount++;}};},
    setTimeout(fn,delay){assert.equal(delay,90000);const id=++state.counter;state.timers.set(id,fn);return id;},clearTimeout(id){state.timers.delete(id);},
    Worker:class{
      constructor(url,options){this.url=url;this.options=options;this.terminated=false;state.workers.push(this);}
      terminate(){this.terminated=true;}
      postMessage(message,transfer){if(message.action==='recognize'){assert.equal(transfer.length,1);assert.equal(transfer[0],message.payload.image.data.buffer);}else assert.equal(transfer,undefined);state.messages.push(message);queueMicrotask(()=>{
        if(config.respond)return config.respond(this,message);
        this.onmessage({data:reply(message,'resolve',message.action==='recognize'?(config.result||{text:'Netzbetreiber: Beispiel',confidence:93}):{})});
      });}
    }
  });
  vm.runInContext(source,c);return {api:c.EnergyInvoiceOcr,state};
}
test('Only fresh raw RGBA reaches fixed local worker/core/language URLs, without persistent cache',async()=>{
  const {api,state}=setup(),result=await api.recognize(png());
  assert.equal(result.confidence,.93);assert.ok(Object.isFrozen(result));assert.equal(state.closeCount,1);
  assert.equal(state.workers[0].url,'https://local.example/modules/invoice-worker.js');
  assert.deepEqual(state.messages.map(v=>v.action),['load','loadLanguage','initialize','setParameters','recognize']);
  assert.equal(state.messages[0].payload.options.corePath,'https://local.example/vendor/invoice-ocr/eaa-ocr-core.js');
  assert.equal(state.messages[1].payload.options.langPath,'https://local.example/vendor/invoice-ocr/');
  assert.equal(state.messages[1].payload.options.cacheMethod,'none');
  assert.equal(state.messages[1].payload.options.gzip,false);
  const image=state.messages[4].payload.image;
  assert.equal(image.width,1200);assert.equal(image.height,800);assert.equal(image.data.length,1200*800*4);
  assert.ok(image.data.every(value=>value===255));
  assert.ok(state.workers[0].terminated);assert.equal(state.canvases[0].width,1);assert.equal(state.timers.size,0);
});
test('Rejects unsupported formats, oversized dimensions and non-local hosting before worker creation',async()=>{
  const {api,state}=setup();
  for(const file of [new Blob(['<svg/>'],{type:'image/svg+xml'}),new Blob(['%PDF'],{type:'application/pdf'}),new Blob([],{type:'image/png'}),'https://elsewhere/image.png'])await assert.rejects(api.recognize(file),{code:'invoice-image-invalid'});
  for(const file of [png(10000,5000),png(20001,1),png(0,100)])await assert.rejects(api.recognize(file),{code:'invoice-image-too-large'});
  assert.equal(state.decodeCount,0);assert.equal(state.workers.length,0);
  await assert.rejects(setup({origin:'file://'}).api.recognize(png()),{code:'invoice-unavailable'});
});
test('Common 16:9 photos and square images never round past the four-million raw-pixel boundary',async()=>{
  for(const [width,height] of [[4000,2250],[4032,3024],[3000,3000],[20000,2000]]){
    const {api,state}=setup({width,height});await api.recognize(png(width,height));
    const image=state.messages.find(message=>message.action==='recognize').payload.image;
    assert.ok(image.width*image.height<=4000000);
    assert.ok(image.width<=3200&&image.height<=3200);
    assert.equal(image.data.byteLength,image.width*image.height*4);
    assert.equal(state.closeCount,1);
  }
});
test('Decoder DOMException numeric codes are sanitized, not returned as a secondary TypeError',async()=>{
  const {api,state}=setup({decode:()=>{throw new DOMException('private decoder details','InvalidStateError');}});
  await assert.rejects(api.recognize(png()),error=>error.code==='invoice-ocr-failed'&&error.message==='invoice-ocr-failed');
  assert.equal(state.workers.length,0);
});
test('Cancellation returns promptly but holds busy lock until outstanding browser decode is cleaned up',async()=>{
  let release;const decode=new Promise(resolve=>{release=resolve;}),{api,state}=setup({decode:()=>decode}),controller=new AbortController();
  const running=api.recognize(png(),{signal:controller.signal});await tick();assert.equal(state.decodeCount,1);
  controller.abort();await assert.rejects(running,{name:'AbortError'});
  await assert.rejects(api.recognize(png()),{code:'invoice-busy'});assert.equal(state.decodeCount,1);
  release();await tick();assert.equal(state.closeCount,1);assert.equal(state.workers.length,0);
  await api.recognize(png());assert.equal(state.decodeCount,2);
});
test('Timeout also holds decode lock until cleanup and cannot spawn another worker',async()=>{
  let release;const decode=new Promise(resolve=>{release=resolve;}),{api,state}=setup({decode:()=>decode});
  const running=api.recognize(png());await tick();[...state.timers.values()][0]();
  await assert.rejects(running,{code:'invoice-timeout'});await assert.rejects(api.recognize(png()),{code:'invoice-busy'});
  release();await tick();assert.equal(state.closeCount,1);assert.equal(state.workers.length,0);assert.equal(state.timers.size,0);
});
test('Worker rejection discards arbitrary error text and terminates the worker',async()=>{
  const {api,state}=setup({respond(worker,message){worker.onmessage({data:reply(message,'reject','private invoice contents')});}});
  await assert.rejects(api.recognize(png()),error=>error.code==='invoice-ocr-failed'&&!error.message.includes('private'));
  assert.ok(state.workers[0].terminated);
});
test('Worker output length is bounded and non-finite confidence is never a successful confidence claim',async()=>{
  for(const text of ['x'.repeat(60001),null])await assert.rejects(setup({result:{text,confidence:100}}).api.recognize(png()),{code:'invoice-ocr-failed'});
  for(const confidence of [Infinity,NaN,'not a number'])assert.equal((await setup({result:{text:'invented',confidence}}).api.recognize(png())).confidence,0);
});
test('Wrong job replies are ignored and cancellation terminates the pending worker',async()=>{
  const {api,state}=setup({respond(worker,message){worker.onmessage({data:{...reply(message,'resolve',{}),jobId:'wrong'}});}}),controller=new AbortController();
  const running=api.recognize(png(),{signal:controller.signal});await tick();assert.equal(state.messages.length,1);
  controller.abort();await assert.rejects(running,{name:'AbortError'});assert.ok(state.workers[0].terminated);
});
test('Invalid and lookalike signals fail before acquiring the OCR lock',async()=>{
  for(const signal of [{},0,'signal',()=>{},Object.create(AbortSignal.prototype),{aborted:false,addEventListener(){throw Error('lookalike invoked');},removeEventListener(){}}]){
    const {api,state}=setup();
    await assert.rejects(api.recognize(png(),{signal}),{code:'invoice-ocr-failed'});
    assert.equal(state.decodeCount,0);assert.equal(state.workers.length,0);
    await api.recognize(png());assert.equal(state.workers.length,1);assert.ok(state.workers[0].terminated);
  }
  for(const options of [null,1,'options',{get signal(){throw Error('private signal details');}}]){
    const {api}=setup();
    await assert.rejects(api.recognize(png(),options),error=>error.code==='invoice-ocr-failed'&&error.message==='invoice-ocr-failed');
    await api.recognize(png());
  }
});
test('Real AbortSignal brands use native accessors and listeners instead of instance lookalikes',async()=>{
  const controller=new AbortController(),{api,state}=setup();
  Object.defineProperty(controller.signal,'aborted',{get(){throw Error('instance getter invoked');}});
  controller.signal.addEventListener=controller.signal.removeEventListener=()=>{throw Error('instance listener invoked');};
  await api.recognize(png(),{signal:controller.signal});assert.ok(state.workers[0].terminated);
  const stopped=new AbortController();stopped.abort();
  await assert.rejects(api.recognize(png(),{signal:stopped.signal}),{name:'AbortError'});
  assert.equal(state.decodeCount,1);assert.equal(state.timers.size,0);
});
test('Foreign worker, wrong action and stale jobs cannot resolve the current job',async()=>{
  const {api,state}=setup({respond(worker,message){
    const result=message.action==='recognize'?{text:'Expected result',confidence:80}:{};
    worker.onmessage({data:{...reply(message,'resolve',{text:'foreign',confidence:100}),workerId:'other-worker'}});
    worker.onmessage({data:{...reply(message,'resolve',{text:'wrong-action',confidence:100}),action:'FS'}});
    worker.onmessage({data:{...reply(message,'resolve',{text:'stale',confidence:100}),jobId:'0'}});
    worker.onmessage({data:reply(message,'resolve',result)});
  }});
  const result=await api.recognize(png());assert.equal(result.text,'Expected result');assert.equal(result.confidence,.8);
  assert.equal(state.messages.length,5);assert.ok(state.workers[0].terminated);
});
test('Matched malformed envelopes and invalid progress fail closed without provider text',async()=>{
  const mutations=[
    message=>({...reply(message,'resolve',{}),privateDetails:'do not expose'}),
    message=>{const value=reply(message,'resolve',{});delete value.data;return value;},
    message=>reply(message,'unknown-status','private engine details'),
    message=>reply(message,'progress',{progress:'0.8'}),
    message=>reply(message,'progress',{progress:Infinity}),
    message=>reply(message,'progress',null)
  ];
  for(const mutate of mutations){
    const {api,state}=setup({respond(worker,message){worker.onmessage({data:mutate(message)});}});
    await assert.rejects(api.recognize(png()),error=>error.code==='invoice-ocr-failed'&&error.message==='invoice-ocr-failed');
    assert.equal(state.timers.size,0);assert.ok(state.workers[0].terminated);
  }
});
test('Valid progress is clamped and a failed progress callback cannot alter the result',async()=>{
  const values=[];
  const {api}=setup({respond(worker,message){
    worker.onmessage({data:reply(message,'progress',{progress:-1})});
    worker.onmessage({data:reply(message,'progress',{progress:2})});
    worker.onmessage({data:reply(message,'resolve',message.action==='recognize'?{text:'Expected',confidence:90}:{})});
  }});
  const result=await api.recognize(png(),{onProgress(value){values.push(value);throw Error('private callback details');}});
  assert.equal(result.text,'Expected');assert.deepEqual(values,Array.from({length:5},()=>[0,1]).flat());
});
test('Worker error and deserialization failure reject the pending job and release the lock',async()=>{
  for(const kind of ['onerror','onmessageerror']){
    let fail=true,prevented=false;
    const {api,state}=setup({respond(worker,message){
      if(fail){worker[kind]({preventDefault(){prevented=true;}});return;}
      worker.onmessage({data:reply(message,'resolve',message.action==='recognize'?{text:'Recovered',confidence:90}:{})});
    }});
    await assert.rejects(api.recognize(png()),error=>error.code==='invoice-ocr-failed'&&error.message==='invoice-ocr-failed');
    assert.ok(state.workers[0].terminated);assert.equal(state.timers.size,0);
    if(kind==='onerror')assert.equal(prevented,true);
    fail=false;assert.equal((await api.recognize(png())).text,'Recovered');
  }
});
test('Unknown invoice-prefixed decoder errors never escape as trusted app errors',async()=>{
  const error=new Error('private decoder details');error.code='invoice-private-details';
  const {api}=setup({decode:()=>{throw error;}});
  await assert.rejects(api.recognize(png()),value=>value.code==='invoice-ocr-failed'&&value.message==='invoice-ocr-failed');
});
