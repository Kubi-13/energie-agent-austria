/* Private Windows experiment. No intentional password/cookie persistence or protocol logs.
   Only the fixed meter endpoint is observed after manual login. Matching requests can
   still contain credentials in process RAM; this is not a provider-scoped read token.
   CDP is on inherited pipes, never a TCP debugging port. Provider protocol is unverified live. */
'use strict';
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const https=require('node:https');
const model=require('./read-model.cjs');
const {createProfileStore}=require('./paths.cjs');
const MAX_BYTES=1024*1024;
const MAX_PAUSED_REQUESTS=32;
// Fetch patterns are globs: escape the literal query delimiter, never broaden the host/path.
const READ_PATTERNS=['XHR','Fetch'].map(resourceType=>({
  urlPattern:model.SERVICE_ORIGIN+model.READ_PATH+'\\?*',resourceType,requestStage:'Request'
}));
const safeError=()=>new Error('portal-unavailable');
const sourceProfiles=createProfileStore();

function selectionIds(value){
  // The confirmed choice is data, never a request, token, or getter supplied by a caller.
  if(!value||typeof value!=='object'||Array.isArray(value))throw safeError();
  const proto=Object.getPrototypeOf(value);
  if(proto!==Object.prototype&&proto!==null)throw safeError();
  const descriptors=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(descriptors);
  if(keys.length!==2||keys.some(key=>!['account','meter'].includes(key)||!Object.hasOwn(descriptors[key],'value')))throw safeError();
  const account=descriptors.account?.value,meter=descriptors.meter?.value;
  if(typeof account!=='string'||!/^\d{1,20}$/.test(account)||typeof meter!=='string'||!/^AT[0-9A-Z]{31}$/.test(meter))throw safeError();
  return {account,meter};
}

class Pipe {
  constructor(child) {
    this.child=child;this.next=0;this.pending=new Map();this.listeners=new Set();this.buffer=Buffer.alloc(0);this.closed=false;
    child.stdio[4].on('data',data=>{
      if(this.closed){data.fill(0);return;}
      if(this.buffer.length+data.length>4*MAX_BYTES){data.fill(0);this.fail();return;}
      const previous=this.buffer;
      this.buffer=Buffer.concat([previous,data]);previous.fill(0);data.fill(0);
      let end;
      while((end=this.buffer.indexOf(0))!==-1){
        const consumed=this.buffer,packet=consumed.subarray(0,end);
        // Copy the unparsed tail before overwriting the consumed backing buffer.
        this.buffer=Buffer.from(consumed.subarray(end+1));
        let value;
        try {
          value=JSON.parse(packet.toString('utf8'));
        }catch{this.fail();return;/* Never log protocol packets: they can contain credentials. */}
        finally{consumed.fill(0);}
        if(!value||typeof value!=='object'||Array.isArray(value)){this.fail();return;}
        if(value.id){const p=this.pending.get(value.id);if(p){clearTimeout(p.timer);this.pending.delete(value.id);value.error?p.reject(safeError()):p.resolve(value.result);}}
        else for(const listener of this.listeners){try{listener(value);}catch{}}
        if(this.closed)return;
      }
    });
    child.on('exit',()=>this.fail());child.on('error',()=>this.fail());
    child.stdio[3].on('error',()=>this.fail());child.stdio[4].on('error',()=>this.fail());
    // Deliberately discard browser stderr; no traces, screenshots, HAR, crash uploads.
    child.stderr.on('data',()=>{});
  }
  fail(){
    if(this.closed)return;
    this.closed=true;
    for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(safeError());}
    this.pending.clear();this.buffer.fill(0);this.buffer=Buffer.alloc(0);
    // Close the inherited transport too: disposeOnDetach contexts must not keep
    // observing a later login after a protocol failure. No reconnect is attempted.
    try{this.child.stdio[3].destroy?.();}catch{}
    try{this.child.stdio[4].destroy?.();}catch{}
    for(const listener of this.listeners){try{listener({method:'EAA.pipeClosed'});}catch{}}
    this.listeners.clear();
  }
  send(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      if(this.closed){reject(safeError());return;}
      const id=++this.next;
      const timer=setTimeout(()=>this.fail(),12000);
      this.pending.set(id,{resolve,reject,timer});
      try{
        this.child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0',error=>{if(error)this.fail();});
      }catch{this.fail();}
    });
  }
}

async function removeProfile(profile){
  return sourceProfiles.remove(profile);
}

function getJson(url,authorization,signal){
  // Only a URL freshly constructed by the model is accepted; no redirects/proxies.
  const parsed=new URL(url);
  if(parsed.origin!==model.SERVICE_ORIGIN||parsed.pathname!==model.READ_PATH||parsed.username||parsed.password||parsed.hash)throw safeError();
  return new Promise((resolve,reject)=>{
    let done=false,deadline;const finish=(error,value)=>{if(done)return;done=true;clearTimeout(deadline);error?reject(safeError()):resolve(value);};
    const request=https.get(parsed,{signal,rejectUnauthorized:true,headers:{Accept:'application/json','Accept-Encoding':'identity',Authorization:authorization}},response=>{
      const type=(response.headers['content-type']||'').split(';')[0].trim().toLowerCase();
      const encoding=response.headers['content-encoding'];
      const length=response.headers['content-length'];
      if(response.statusCode!==200||type!=='application/json'||(encoding&&encoding!=='identity')||(length&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))){response.destroy();finish(true);return;}
      let size=0;const chunks=[];
      response.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES){response.destroy();finish(true);}else chunks.push(chunk);});
      response.on('end',()=>{try{finish(false,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{finish(true);}});
      response.on('error',()=>finish(true));response.on('aborted',()=>finish(true));
    });
    if(!done)deadline=setTimeout(()=>{request.destroy();finish(true);},20000);
    request.on('error',()=>finish(true));
  });
}

async function abortableRead(operation,signal){
  if(signal.aborted)throw safeError();
  let onAbort;
  const cancelled=new Promise((resolve,reject)=>{
    onAbort=()=>reject(safeError());signal.addEventListener('abort',onAbort,{once:true});
  });
  // The promise race observes a late rejection too. A provider adapter that ignores
  // AbortSignal cannot hold clear()/close() hostage or return a late successful day.
  try{return await Promise.race([Promise.resolve().then(()=>{
    if(signal.aborted)throw safeError();return operation();
  }),cancelled]);}
  finally{signal.removeEventListener('abort',onAbort);}
}

class PrivateBrowser {
  constructor({readJson=getJson,installed=false}={}){
    if(typeof readJson!=='function')throw safeError();
    this.profileStore=createProfileStore({installed});
    this.pipe=null;this.child=null;this.profile=null;this.portal=null;this.portalContext=null;this.abort=null;this.cancelCapture=null;this.closed=false;
    this.generation=0;this.opening=null;this.clearing=null;this.capturing=null;this.contexts=new Map();this.readJson=readJson;
  }
  async launch(controlUrl){
    if(process.platform!=='win32')throw safeError();
    const candidates=['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'];
    let executable;for(const value of candidates){try{await fs.access(value);executable=value;break;}catch{}}
    if(!executable)throw new Error('browser-missing');
    this.profile=await fs.mkdtemp(path.join(await this.profileStore.root(true),'run-'));
    await fs.mkdir(path.join(this.profile,'Default'));
    await fs.writeFile(path.join(this.profile,'Default','Preferences'),JSON.stringify({credentials_enable_service:false,profile:{password_manager_enabled:false},autofill:{profile_enabled:false,credit_card_enabled:false}}));
    this.child=spawn(executable,['--remote-debugging-pipe','--user-data-dir='+this.profile,'--no-first-run','--no-default-browser-check','--no-startup-window','--disable-sync','--disable-extensions','--disable-background-networking','--disable-component-update','--disable-breakpad','--disable-crash-reporter'],{stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:false});
    this.pipe=new Pipe(this.child);await this.pipe.send('Browser.getVersion');
    const context=await this.pipe.send('Target.createBrowserContext',{disposeOnDetach:true});
    await this.pipe.send('Browser.setDownloadBehavior',{behavior:'deny',browserContextId:context.browserContextId});
    await this.pipe.send('Target.createTarget',{url:controlUrl,browserContextId:context.browserContextId,newWindow:true});
  }
  async open(){
    if(this.closed||!this.pipe||this.pipe.closed||this.clearing)throw safeError();
    if(this.opening)return this.opening;
    const pipe=this.pipe,generation=this.generation;
    const valid=()=>{if(this.closed||this.pipe!==pipe||pipe.closed||this.generation!==generation)throw safeError();};
    if(this.portal){
      const portal=this.portal;await pipe.send('Target.activateTarget',{targetId:portal.targetId});
      valid();if(this.portal!==portal)throw safeError();return;
    }
    if(this.contexts.size)throw safeError(); // An unsuccessful previous cleanup needs a retry first.
    const operation=(async()=>{
      let contextId=null,committed=false;
      try{
        const context=await pipe.send('Target.createBrowserContext',{disposeOnDetach:true});
        contextId=context?.browserContextId;
        if(typeof contextId!=='string'||!contextId||contextId.length>200)throw safeError();
        this.contexts.set(contextId,pipe);valid();
        await pipe.send('Browser.setDownloadBehavior',{behavior:'deny',browserContextId:contextId});valid();
        const target=await pipe.send('Target.createTarget',{url:model.PORTAL_ORIGIN+'/',browserContextId:contextId,newWindow:true});valid();
        if(typeof target?.targetId!=='string'||!target.targetId)throw safeError();
        this.portal={targetId:target.targetId};this.portalContext=contextId;committed=true;
        // No target attachment or observation during manual authentication.
      }finally{
        if(contextId&&!committed)await this.disposeContext(contextId,pipe);
      }
    })();
    this.opening=operation;
    try{return await operation;}finally{if(this.opening===operation)this.opening=null;}
  }
  async disposeContext(contextId,pipe){
    await pipe.send('Target.disposeBrowserContext',{browserContextId:contextId});
    if(this.contexts.get(contextId)===pipe)this.contexts.delete(contextId);
  }
  async detect(){
    return this.#runCapture(null,null,true);
  }
  async read(date,expected){
    const confirmed=selectionIds(expected);
    // Validate the date before observation, without reading any portal-controlled date.
    model.buildReadUrl(confirmed,date);
    return this.#runCapture(date,confirmed,false);
  }
  async #runCapture(date,expected,detectOnly){
    if(this.capturing)throw safeError();
    const operation=this.#capture(date,expected,detectOnly);this.capturing=operation;
    try{return await operation;}finally{if(this.capturing===operation)this.capturing=null;}
  }
  async #capture(date,expected,detectOnly){
    if(this.closed||!this.pipe||this.pipe.closed||!this.portal||this.abort||this.opening||this.clearing)throw safeError();
    const pipe=this.pipe,portal=this.portal,generation=this.generation;
    const controller=new AbortController();this.abort=controller;
    let selected,captureDone=false,captureTimer,captureResolve,captureReject,stopped=false;
    let sessionId=null,fetchTouched=false,pageTouched=false,detaching=false,actionFailed=false,result,error;
    const seenRequests=new Set(),actions=new Set();
    const isPortal=url=>{try{const parsed=new URL(url);return parsed.origin===model.PORTAL_ORIGIN&&!parsed.username&&!parsed.password;}catch{return false;}};
    const active=()=>{if(stopped||controller.signal.aborted||this.closed||pipe.closed||this.pipe!==pipe||this.portal!==portal||this.generation!==generation)throw safeError();};
    const disableFetch=()=>!sessionId||!fetchTouched?Promise.resolve():pipe.send('Fetch.disable',{},sessionId).catch(()=>{
      // If scoped observation cannot be disabled, terminate its transport instead.
      pipe.fail?.();throw safeError();
    });
    const capture=new Promise((resolve,reject)=>{captureResolve=resolve;captureReject=reject;});
    capture.catch(()=>{}); // Cancellation can happen while an earlier CDP command is pending.
    const endCapture=result=>{
      if(captureDone)return;
      captureDone=true;clearTimeout(captureTimer);
      if(result){selected=result;captureResolve(result);}else captureReject(safeError());
    };
    const stop=()=>{
      if(stopped)return;
      stopped=true;controller.abort();if(selected)selected.authorization='';endCapture(null);
      // Matching endpoint packets may already contain credentials in RAM.
      void disableFetch().catch(()=>{}); // Background cancellation must not reject unhandled.
    };
    const settleRequest=(requestId,continueRequest)=>{
      // Never override a portal request's URL, method, headers or authentication.
      const action=pipe.send(continueRequest?'Fetch.continueRequest':'Fetch.failRequest',
        continueRequest?{requestId}:{requestId,errorReason:'Aborted'},sessionId);
      actions.add(action);
      action.then(()=>actions.delete(action),()=>{
        actions.delete(action);actionFailed=true;stop();pipe.fail?.();
      });
      return action;
    };
    const drainActions=async()=>{
      while(actions.size)await Promise.allSettled([...actions]);
      if(actionFailed)throw safeError();
    };
    const listener=value=>{
      if(value.method==='EAA.pipeClosed'||
          (!detaching&&sessionId&&value.method==='Target.detachedFromTarget'&&value.params?.sessionId===sessionId)||
          (value.method==='Target.targetDestroyed'&&value.params?.targetId===portal.targetId)) {stop();return;}
      if(value.method==='Target.targetInfoChanged'&&value.params?.targetInfo?.targetId===portal.targetId&&!isPortal(value.params.targetInfo.url)){stop();return;}
      if(!sessionId||value.sessionId!==sessionId)return;
      if(value.method==='Inspector.detached'){stop();return;}
      if(value.method==='Page.frameNavigated'&&!isPortal(value.params?.frame?.url)){stop();return;}
      if(value.method!=='Fetch.requestPaused')return;
      const params=value.params,requestId=params?.requestId;
      // An unknown/duplicate ID cannot be safely resumed. Closing the pipe disposes
      // our isolated browser contexts rather than leaving requests suspended.
      if(typeof requestId!=='string'||!requestId||requestId.length>200||seenRequests.has(requestId)||seenRequests.size>=MAX_PAUSED_REQUESTS){stop();pipe.fail?.();return;}
      seenRequests.add(requestId);
      const reject=()=>{void settleRequest(requestId,false);stop();};
      if(stopped){void settleRequest(requestId,false);return;}
      const request=params.request;
      // No Network domain is enabled: other endpoint traffic and ExtraInfo are not
      // subscribed. A matching request may still include headers/body in the raw
      // packet; check its shape/method/stage before selecting its bearer header.
      if(!['XHR','Fetch'].includes(params.resourceType)||Object.hasOwn(params,'responseStatusCode')||
          Object.hasOwn(params,'responseErrorReason')||Object.hasOwn(params,'redirectedRequestId')||
          !request||request.method!=='GET'||Object.hasOwn(request,'postData')||
          Object.hasOwn(request,'postDataEntries')||request.hasPostData===true){reject();return;}
      if(typeof request.url!=='string'||request.url.length>4096||
          !request.url.startsWith(model.SERVICE_ORIGIN+model.READ_PATH+'?')){reject();return;}
      let candidate;
      try{candidate=model.captureRequest(request.url,request.method,request.headers);}catch{reject();return;}
      if(!candidate){reject();return;}
      const first=!selected;
      if(first)selected=candidate;
      const continued=settleRequest(requestId,true);
      // Resolve only after Chromium acknowledges releasing the original request.
      // A later matching observation cannot replace the first confirmed selection.
      if(first)continued.then(()=>{if(!stopped)endCapture(selected);},()=>{});
    };
    pipe.listeners.add(listener);this.cancelCapture=stop;
    captureTimer=setTimeout(stop,35000);
    try{
      const targets=await pipe.send('Target.getTargetInfo',{targetId:portal.targetId});active();
      if(!isPortal(targets?.targetInfo?.url)){stop();throw safeError();}
      const session=await pipe.send('Target.attachToTarget',{targetId:portal.targetId,flatten:true});
      if(typeof session?.sessionId!=='string'||!session.sessionId||session.sessionId.length>200){pipe.fail?.();throw safeError();}
      sessionId=session.sessionId;active();
      pageTouched=true;await pipe.send('Page.enable',{},sessionId);active();
      // Recheck after attaching: the user may have navigated while attach was pending.
      const current=await pipe.send('Target.getTargetInfo',{targetId:portal.targetId});active();
      if(!isPortal(current?.targetInfo?.url)){stop();throw safeError();}
      fetchTouched=true;
      await pipe.send('Fetch.enable',{patterns:READ_PATTERNS.map(pattern=>({...pattern})),handleAuthRequests:false},sessionId);active();
      await pipe.send('Page.reload',{ignoreCache:true},sessionId);active();
      selected=await capture;
      // A refused disable must fail closed: do not read while observation stays on.
      await disableFetch();await drainActions();active();
      const observed=selectionIds({account:selected.account,meter:selected.meter});
      if(detectOnly)result=observed;
      else{
        // A portal switch cannot silently read another account or meter.
        if(observed.account!==expected.account||observed.meter!==expected.meter)throw new Error('selection-changed');
        const payload=await abortableRead(()=>this.readJson(model.buildReadUrl(selected,date),selected.authorization,controller.signal),controller.signal);active();
        result={day:model.normalizeResponse(payload,selected,date),meterSuffix:selected.meter.slice(-6)};active();
      }
    }catch(cause){error=cause?.message==='selection-changed'?new Error('selection-changed'):safeError();}
    finally {
      if(selected)selected.authorization='';
      endCapture(null);clearTimeout(captureTimer);
      let cleanupFailed=false;
      const cleanup=async operation=>{try{await operation();}catch{cleanupFailed=true;pipe.fail?.();}};
      try{
        // Keep listening until disabling and draining have settled every owned pause.
        await cleanup(disableFetch);
        await cleanup(drainActions);
        if(sessionId&&pageTouched)await cleanup(()=>pipe.send('Page.disable',{},sessionId));
        if(sessionId){
          detaching=true;
          await cleanup(()=>pipe.send('Target.detachFromTarget',{sessionId}));
        }
        // A final event queued before detach's acknowledgement may have added an
        // action while Page.disable/detach was pending. Do not release the lock early.
        await cleanup(drainActions);
        if(cleanupFailed)throw safeError();
        if(!error)active();
      }finally{
        controller.abort();pipe.listeners.delete(listener);
        // Locks cover disable, paused-request settlement and target detachment.
        if(this.cancelCapture===stop)this.cancelCapture=null;
        if(this.abort===controller)this.abort=null;
      }
    }
    if(error)throw error;
    return result;
  }
  async clear(){
    if(this.clearing)return this.clearing;
    this.generation++;this.cancelCapture?.();this.abort?.abort();
    if(this.portalContext&&this.pipe)this.contexts.set(this.portalContext,this.pipe);
    this.portal=null;this.portalContext=null;
    const opening=this.opening,capturing=this.capturing;
    const operation=(async()=>{
      // A context creation already in flight must settle, then its owner disposes it.
      // Otherwise a late response could resurrect a session after the UI said "cleared".
      if(opening)await opening.catch(()=>{});
      // Capture must disable Fetch/Page and detach while its target still exists.
      // Disposing first would turn a normal cancel into a protocol failure and tear
      // down the control window as well. The reader is abortable even if its adapter
      // ignores cancellation; pending CDP commands retain their bounded timeout.
      if(capturing)await capturing.catch(()=>{});
      const results=await Promise.allSettled([...this.contexts].map(([id,pipe])=>this.disposeContext(id,pipe)));
      if(results.some(result=>result.status==='rejected'))throw safeError();
    })();
    this.clearing=operation;
    try{return await operation;}finally{if(this.clearing===operation)this.clearing=null;}
  }
  async close(){
    this.closed=true;await this.clear().catch(()=>{});
    if(this.child){
      const child=this.child;
      const exited=new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});
      await this.pipe.send('Browser.close').catch(()=>{});
      const killer=setTimeout(()=>child.kill(),2500);await exited;clearTimeout(killer);
    }
    this.pipe?.fail();this.pipe=null;
    if(this.profile){await this.profileStore.remove(this.profile);this.profile=null;}
  }
}
module.exports={PrivateBrowser,removeProfile,getJson,Pipe};
