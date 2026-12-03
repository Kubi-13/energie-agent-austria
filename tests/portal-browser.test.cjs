'use strict';
// Every browser/transport event below is synthetic. No browser process, provider,
// account, network connection or real private-directory link is used by this file.
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs/promises');
const path=require('node:path');
const {PrivateBrowser,Pipe,removeProfile}=require('../portal_test/browser.cjs');
const model=require('../portal_test/read-model.cjs');
const date='2026-12-02';
const selection={account:'1234567890',meter:'AT'+'0'.repeat(31)};
const authorization='Bearer SYNTHETIC_TEST_ONLY.no-real-session';
const portal={targetId:'synthetic-target',sessionId:'synthetic-session'};
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function payload(){
  const {start}=globalThis.EnergyDayAnalysis.bounds(date);
  return {descriptor:{geschaeftspartnernummer:selection.account,zaehlpunktnummer:selection.meter,rolle:'V002',aggregat:'NONE',granularitaet:'QH',einheit:'KWH'},
    values:[{wert:0.125,zeitpunktVon:new Date(start).toISOString(),zeitpunktBis:new Date(start+900000).toISOString(),geschaetzt:false}]};
}
function fakePipe(handler=()=>undefined){
  return {listeners:new Set(),calls:[],closed:false,
    emit(value){for(const listener of [...this.listeners])listener(value);},
    async send(method,params={},sessionId){
      this.calls.push({method,params,sessionId});
      const custom=handler(method,params,sessionId,this);
      if(custom!==undefined)return await custom;
      if(method==='Target.createBrowserContext')return {browserContextId:'synthetic-context'};
      if(method==='Target.createTarget')return {targetId:portal.targetId};
      if(method==='Target.attachToTarget')return {sessionId:portal.sessionId};
      if(method==='Target.getTargetInfo')return {targetInfo:{url:model.PORTAL_ORIGIN+'/'}};
      return {};
    },
    fail(){this.closed=true;this.emit({method:'EAA.pipeClosed'});this.listeners.clear();}
  };
}
function event(method,params){return {sessionId:portal.sessionId,method,params};}
let nextRequest=0;
function goodRequest(observed=selection,token=authorization){return event('Fetch.requestPaused',{requestId:'synthetic-request-'+(++nextRequest),resourceType:'Fetch',request:{method:'GET',url:model.buildReadUrl(observed,date),headers:{Authorization:token}}});}
function browserWith(pipe,readJson=async()=>payload()){
  const browser=new PrivateBrowser({readJson});browser.pipe=pipe;browser.portal={targetId:portal.targetId};return browser;
}
async function promptly(promise){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('synthetic-operation-did-not-settle')),1000);})]);}
  finally{clearTimeout(timer);}
}

test('Manual login starts with observation off and concurrent opens create only one isolated context',async()=>{
  const pipe=fakePipe(),browser=new PrivateBrowser();browser.pipe=pipe;
  await Promise.all([browser.open(),browser.open()]);
  assert.deepEqual(browser.portal,{targetId:portal.targetId});
  assert.equal(pipe.calls.filter(call=>call.method==='Target.createBrowserContext').length,1);
  assert.ok(!pipe.calls.some(call=>/^(Network|Fetch|Runtime|DOM|Storage)\./.test(call.method)||call.method==='Target.attachToTarget'));
  assert.ok(pipe.calls.some(call=>call.method==='Browser.setDownloadBehavior'&&call.params.behavior==='deny'));
  await browser.clear();
  assert.equal(browser.portal,null);assert.equal(browser.contexts.size,0);
});

test('Clearing during any asynchronous opening phase revokes and disposes the late context',async()=>{
  for(const phase of ['Target.createBrowserContext','Browser.setDownloadBehavior','Target.createTarget']){
    const entered=deferred(),gate=deferred();
    const pipe=fakePipe(method=>{if(method===phase){entered.resolve();return gate.promise;}});
    const browser=new PrivateBrowser();browser.pipe=pipe;
    const opening=browser.open();const rejected=assert.rejects(opening,/portal-unavailable/);
    await entered.promise;
    const clearing=browser.clear();
    await assert.rejects(browser.open(),/portal-unavailable/);
    gate.resolve(phase==='Target.createBrowserContext'?{browserContextId:'synthetic-context'}:
      phase==='Target.createTarget'?{targetId:portal.targetId}:{});
    await promptly(Promise.all([rejected,clearing]));
    assert.equal(browser.portal,null,phase);assert.equal(browser.portalContext,null,phase);
    assert.equal(browser.contexts.size,0,phase);assert.equal(browser.opening,null,phase);
    assert.ok(pipe.calls.some(call=>call.method==='Target.disposeBrowserContext'&&call.params.browserContextId==='synthetic-context'),phase);
  }
});

test('A failed context cleanup remains retryable and prevents replacement sessions',async()=>{
  let failures=1;
  const pipe=fakePipe(method=>{if(method==='Target.disposeBrowserContext'&&failures-->0)return Promise.reject(new Error('synthetic-cleanup-failed'));});
  const browser=new PrivateBrowser();browser.pipe=pipe;await browser.open();
  await assert.rejects(browser.clear(),/portal-unavailable/);
  assert.equal(browser.portal,null);assert.equal(browser.contexts.size,1);
  await assert.rejects(browser.open(),/portal-unavailable/);
  await browser.clear();assert.equal(browser.contexts.size,0);
  await browser.open();await browser.clear();
});

test('A late activation cannot revive the portal cleared while activation was pending',async()=>{
  const entered=deferred(),gate=deferred();
  const pipe=fakePipe(method=>{if(method==='Target.activateTarget'){entered.resolve();return gate.promise;}});
  const browser=new PrivateBrowser();browser.pipe=pipe;await browser.open();
  const opening=browser.open();const rejected=assert.rejects(opening,/portal-unavailable/);
  await entered.promise;await browser.clear();gate.resolve({});await rejected;
  assert.equal(browser.portal,null);assert.equal(browser.contexts.size,0);
});

test('Scoped Fetch observes only the fixed query endpoint and releases requests before the GET reader',async()=>{
  let forbiddenAccess=0,reads=0;
  const preflight=event('Network.requestWillBeSent',{type:'Other',request:{method:'OPTIONS',url:model.buildReadUrl(selection,date),
    get headers(){forbiddenAccess++;throw new Error('must-not-read');},get postData(){forbiddenAccess++;throw new Error('must-not-read');}}});
  const pipe=fakePipe((method,params,session,pipe)=>{
    if(method==='Page.reload')queueMicrotask(()=>{pipe.emit(preflight);pipe.emit(goodRequest());});
  });
  const browser=browserWith(pipe,async(url,token,signal)=>{
    reads++;assert.equal(url,model.buildReadUrl(selection,date));assert.equal(token,authorization);assert.equal(signal.aborted,false);
    assert.equal(pipe.calls.at(-1).method,'Fetch.disable');return payload();
  });
  const result=await promptly(browser.read(date,selection));
  assert.equal(reads,1);assert.equal(forbiddenAccess,0);assert.equal(result.meterSuffix,'000000');
  assert.equal(result.day.date,date);assert.ok(!JSON.stringify(result).includes('SYNTHETIC'));
  const enable=pipe.calls.find(call=>call.method==='Fetch.enable');
  assert.deepEqual(enable.params,{patterns:['XHR','Fetch'].map(resourceType=>({
    urlPattern:model.SERVICE_ORIGIN+model.READ_PATH+'\\?*',resourceType,requestStage:'Request'
  })),handleAuthRequests:false});
  assert.ok(!pipe.calls.some(call=>call.method.startsWith('Network.')));
  const continued=pipe.calls.find(call=>call.method==='Fetch.continueRequest');
  assert.deepEqual(Object.keys(continued.params),['requestId']);
  assert.ok(pipe.calls.some(call=>call.method==='Target.detachFromTarget'&&call.params.sessionId===portal.sessionId));
  assert.equal(pipe.listeners.size,0);assert.equal(browser.abort,null);assert.equal(browser.cancelCapture,null);
});

test('Discovery returns only validated account and meter IDs and never performs its own data GET',async()=>{
  let reads=0;
  const pipe=fakePipe((method,params,session,pipe)=>{if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));});
  const browser=browserWith(pipe,async()=>{reads++;return payload();});
  const result=await promptly(browser.detect());
  assert.deepEqual(result,selection);assert.equal(reads,0);
  assert.ok(!JSON.stringify(result).includes('authorization'));
  assert.ok(!JSON.stringify(browser).includes(authorization));
  assert.ok(pipe.calls.some(call=>call.method==='Fetch.disable'));
  assert.equal(pipe.listeners.size,0);assert.equal(browser.abort,null);assert.equal(browser.cancelCapture,null);
});

test('Reading requires exact confirmed IDs before any browser observation, without invoking accessors',async()=>{
  let touched=0,reads=0;
  const invalid=[undefined,null,{},[],{...selection,authorization},
    {...selection,account:'1/not-an-id'},{...selection,meter:'AT'},
    {account:selection.account,get meter(){touched++;return selection.meter;}},
    Object.create(selection)];
  for(const expected of invalid){
    const pipe=fakePipe(),browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(browser.read(date,expected),/^Error: portal-unavailable$/);
    assert.equal(pipe.calls.length,0);
  }
  const pipe=fakePipe(),browser=browserWith(pipe);
  await assert.rejects(browser.read('2026-02-31',selection));
  assert.equal(pipe.calls.length,0);assert.equal(touched,0);assert.equal(reads,0);
});

test('A changed account or meter aborts on the first observation even if a matching request follows',async()=>{
  for(const observed of [{...selection,account:'9876543210'},{...selection,meter:'AT'+'1'.repeat(31)}]){
    let reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>{pipe.emit(goodRequest(observed));pipe.emit(goodRequest());});
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(promptly(browser.read(date,selection)),/^Error: selection-changed$/);
    assert.equal(reads,0);assert.equal(pipe.listeners.size,0);assert.equal(browser.abort,null);
  }
});

test('A confirmed read captures a fresh token after discovery and does not retain either token',async()=>{
  let reads=0,token=authorization;
  const pipe=fakePipe((method,params,session,pipe)=>{if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest(selection,token)));});
  const browser=browserWith(pipe,async(url,actual)=>{reads++;assert.equal(actual,token);return payload();});
  const choice=await promptly(browser.detect());
  assert.equal(reads,0);
  token='Bearer SYNTHETIC_FRESH_TEST_ONLY.no-real-session';
  const result=await promptly(browser.read(date,choice));
  assert.equal(reads,1);assert.equal(result.day.date,date);
  assert.ok(!JSON.stringify(browser).includes(authorization));assert.ok(!JSON.stringify(browser).includes(token));
});

test('Discovery and reading are mutually exclusive through the final observation cleanup',async()=>{
  for(const first of ['detect','read']){
    const cleanup=deferred(),entered=deferred();let disables=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Fetch.disable'&&++disables===2){entered.resolve();return cleanup.promise;}
    });
    const browser=browserWith(pipe);
    const pending=first==='detect'?browser.detect():browser.read(date,selection);
    await entered.promise;
    await assert.rejects(browser.detect(),/portal-unavailable/);
    await assert.rejects(browser.read(date,selection),/portal-unavailable/);
    cleanup.resolve({});await promptly(pending);
    assert.equal(browser.abort,null);
    assert.deepEqual(await promptly(browser.detect()),selection);
  }
});

test('Clearing a pending discovery discards its late selection and leaves no observation running',async()=>{
  const entered=deferred(),reload=deferred();let reads=0;
  const pipe=fakePipe(method=>{if(method==='Page.reload'){entered.resolve();return reload.promise;}});
  const browser=browserWith(pipe,async()=>{reads++;return payload();});
  const pending=browser.detect(),rejected=assert.rejects(pending,/portal-unavailable/);
  await entered.promise;const clearing=browser.clear();
  pipe.emit(goodRequest());reload.resolve({});await promptly(Promise.all([rejected,clearing]));
  assert.equal(reads,0);assert.equal(browser.portal,null);assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
});

test('A refused Fetch.disable blocks the provider read and still cleans up',async()=>{
  for(const phase of ['detect','read']){
    let reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Fetch.disable')return Promise.reject(new Error('synthetic-disable-refusal'));
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(promptly(phase==='detect'?browser.detect():browser.read(date,selection)));assert.equal(reads,0,phase);
    assert.equal(pipe.listeners.size,0,phase);assert.equal(browser.abort,null,phase);assert.equal(pipe.closed,true,phase);
  }
});

test('A failed final Fetch.disable rejects discovery and completed reads while releasing their locks',async()=>{
  for(const phase of ['detect','read']){
    const cleanup=deferred(),entered=deferred();let disables=0,reads=0,returned=false;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Fetch.disable'&&++disables===2){entered.resolve();return cleanup.promise;}
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    const pending=(phase==='detect'?browser.detect():browser.read(date,selection)).then(value=>{returned=true;return value;});
    const rejected=assert.rejects(promptly(pending),/^Error: portal-unavailable$/);
    await promptly(entered.promise);
    assert.equal(reads,phase==='detect'?0:1,phase);
    assert.equal(returned,false,phase);assert.notEqual(browser.abort,null,phase);
    await assert.rejects(browser.detect(),/^Error: portal-unavailable$/);
    cleanup.reject(new Error('synthetic-secret-cleanup-error-'+authorization));
    await rejected;
    assert.equal(returned,false,phase);assert.equal(pipe.closed,true,phase);
    assert.equal(pipe.listeners.size,0,phase);assert.equal(browser.abort,null,phase);assert.equal(browser.cancelCapture,null,phase);
    assert.ok(pipe.calls.some(call=>call.method==='Page.disable'),phase);
    assert.ok(!JSON.stringify(browser).includes(authorization),phase);
    await assert.rejects(browser.detect(),/^Error: portal-unavailable$/);
    await assert.rejects(browser.read(date,selection),/^Error: portal-unavailable$/);
    assert.equal(reads,phase==='detect'?0:1,phase);
  }
});

test('A failed Page.disable rejects discovery and completed reads, closes the pipe and releases their locks',async()=>{
  for(const phase of ['detect','read']){
    const cleanup=deferred(),entered=deferred();let reads=0,returned=false;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Page.disable'){entered.resolve();return cleanup.promise;}
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    const pending=(phase==='detect'?browser.detect():browser.read(date,selection)).then(value=>{returned=true;return value;});
    const rejected=assert.rejects(promptly(pending),/^Error: portal-unavailable$/);
    await promptly(entered.promise);
    assert.equal(reads,phase==='detect'?0:1,phase);assert.equal(returned,false,phase);
    assert.notEqual(browser.abort,null,phase);assert.notEqual(browser.cancelCapture,null,phase);
    await assert.rejects(browser.detect(),/^Error: portal-unavailable$/);
    cleanup.reject(new Error('synthetic-page-secret-'+authorization));await rejected;
    assert.equal(returned,false,phase);assert.equal(pipe.closed,true,phase);
    assert.equal(pipe.listeners.size,0,phase);assert.equal(browser.abort,null,phase);assert.equal(browser.cancelCapture,null,phase);
    assert.ok(!JSON.stringify(browser).includes(authorization),phase);
    await assert.rejects(browser.detect(),/^Error: portal-unavailable$/);
    await assert.rejects(browser.read(date,selection),/^Error: portal-unavailable$/);
    assert.equal(reads,phase==='detect'?0:1,phase);
  }
});

test('A failed background disable during cancellation is handled and the operation still fails closed',async()=>{
  for(const phase of ['detect','read']){
    const background=deferred(),entered=deferred();let disables=0,reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(event('Page.frameNavigated',{frame:{url:'https://log.wien/auth'}})));
      if(method==='Fetch.disable'&&++disables===1){entered.resolve();return background.promise;}
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    const rejected=assert.rejects(promptly(phase==='detect'?browser.detect():browser.read(date,selection)),/^Error: portal-unavailable$/);
    await promptly(entered.promise);await rejected;
    // Let the background rejection settle in its own event-loop turn. node:test reports
    // any unhandled rejection even though the foreground operation already failed.
    background.reject(new Error('synthetic-background-secret'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(reads,0,phase);assert.equal(pipe.closed,true,phase);
    assert.equal(pipe.listeners.size,0,phase);assert.equal(browser.abort,null,phase);assert.equal(browser.cancelCapture,null,phase);
  }
});

test('Unexpected scoped requests, login navigation and detach abort before selecting credentials',async()=>{
  let touched=0;
  const request=(method,url,resourceType='Fetch')=>event('Fetch.requestPaused',{requestId:'hostile-'+(++nextRequest),resourceType,request:{method,url,
    get headers(){touched++;throw new Error('synthetic-secret');},get postData(){touched++;throw new Error('synthetic-secret');},
    get postDataEntries(){touched++;throw new Error('synthetic-secret');}}});
  const events=[
    request('GET','https://log.wien/auth','Document'),request('GET','https://foreign.invalid/','Document'),
    request('POST',model.PORTAL_ORIGIN+'/login'),request('PUT',model.SERVICE_ORIGIN+model.READ_PATH),
    request('OPTIONS','https://foreign.invalid/'),
    request('GET',model.SERVICE_ORIGIN+model.READ_PATH+'X?unexpected=true'),
    event('Page.frameNavigated',{frame:{url:'https://log.wien/auth'}}),
    // Broad Network.responseReceived is deliberately no longer subscribed. Actual
    // upstream 401/403/429 are covered by the fixed HTTPS reader's security tests.
    ...[401,403,429].map(status=>({...goodRequest(),params:{...goodRequest().params,responseStatusCode:status}})),
    event('Inspector.detached',{reason:'synthetic'}),{method:'Target.detachedFromTarget',params:{sessionId:portal.sessionId}},
    {method:'Target.targetDestroyed',params:{targetId:portal.targetId}},
    {method:'Target.targetInfoChanged',params:{targetInfo:{targetId:portal.targetId,url:'https://foreign.invalid/'}}},
    {method:'EAA.pipeClosed'}
  ];
  for(const phase of ['detect','read'])for(const attack of events){
    let reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{if(method==='Page.reload')queueMicrotask(()=>pipe.emit(attack));});
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(promptly(phase==='detect'?browser.detect():browser.read(date,selection)),/portal-unavailable/);
    assert.equal(reads,0,attack.method);assert.equal(pipe.listeners.size,0,attack.method);
    assert.ok(pipe.calls.some(call=>call.method==='Fetch.disable'),attack.method);
  }
  assert.equal(touched,0);
});

test('Observation is never enabled if the selected tab is already outside the portal',async()=>{
  for(const phase of ['detect','read']){
    const pipe=fakePipe(method=>method==='Target.getTargetInfo'?{targetInfo:{url:'https://log.wien/auth'}}:undefined);
    const browser=browserWith(pipe);
    await assert.rejects(phase==='detect'?browser.detect():browser.read(date,selection),/portal-unavailable/);
    assert.ok(!pipe.calls.some(call=>call.method==='Fetch.enable'),phase);
    assert.ok(!pipe.calls.some(call=>call.method==='Target.attachToTarget'),phase);
  }
});

test('Clear or foreign navigation aborts an in-flight reader and discards a late successful result',async()=>{
  for(const action of ['clear','navigate']){
    const started=deferred(),gate=deferred();let signal;
    const pipe=fakePipe((method,params,session,pipe)=>{if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));});
    const browser=browserWith(pipe,async(url,token,value)=>{signal=value;started.resolve();return gate.promise;});
    const reading=browser.read(date,selection);const rejected=assert.rejects(reading,/portal-unavailable/);
    await started.promise;
    if(action==='clear')await browser.clear();
    else pipe.emit(event('Page.frameNavigated',{frame:{url:'https://foreign.invalid/'}}));
    assert.equal(signal.aborted,true,action);
    gate.resolve(payload());await promptly(rejected);
    assert.equal(pipe.listeners.size,0);assert.equal(browser.abort,null);
    if(action==='clear')assert.equal(browser.portal,null);
  }
});

test('Clearing a real owned portal context drains capture before disposal and allows reopening',async()=>{
  for(const lateResult of ['success','failure']){
  const entered=deferred(),reader=deferred();let contextAlive=false,reads=0;
  const pipe=fakePipe((method,params,session,pipe)=>{
    if(method==='Target.createBrowserContext')contextAlive=true;
    if(method==='Target.disposeBrowserContext')contextAlive=false;
    if(['Fetch.disable','Page.disable','Target.detachFromTarget'].includes(method)&&!contextAlive)
      return Promise.reject(new Error('synthetic-session-no-longer-exists'));
    if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
  });
  const browser=new PrivateBrowser({readJson:async()=>{reads++;entered.resolve();return reader.promise;}});browser.pipe=pipe;
  await browser.open();assert.equal(browser.contexts.size,1);
  const reading=browser.read(date,selection),rejected=assert.rejects(reading,/portal-unavailable/);
  await entered.promise;
  await promptly(browser.clear());
  if(lateResult==='success')reader.resolve(payload());else reader.reject(new Error('synthetic-late-reader-secret'));
  await promptly(rejected);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pipe.closed,false,'normal clearing must not tear down the control browser');
  assert.equal(browser.contexts.size,0);assert.equal(browser.abort,null);
  const detach=pipe.calls.findIndex(call=>call.method==='Target.detachFromTarget');
  const dispose=pipe.calls.findIndex(call=>call.method==='Target.disposeBrowserContext');
  assert.ok(detach>=0&&dispose>detach,'capture detaches before the owned context is disposed');
  await browser.open();assert.equal(browser.contexts.size,1);
  assert.deepEqual(await promptly(browser.detect()),selection);assert.equal(reads,1);
  await browser.clear();
  }
});

test('A late target attachment after clear is detached without enabling observation',async()=>{
  const entered=deferred(),attached=deferred();
  const pipe=fakePipe(method=>{if(method==='Target.attachToTarget'){entered.resolve();return attached.promise;}});
  const browser=browserWith(pipe);
  const pending=browser.detect(),rejected=assert.rejects(pending,/portal-unavailable/);
  await entered.promise;const clearing=browser.clear();
  attached.resolve({sessionId:portal.sessionId});await promptly(Promise.all([rejected,clearing]));
  assert.ok(!pipe.calls.some(call=>call.method==='Fetch.enable'||call.method==='Page.reload'));
  assert.ok(pipe.calls.some(call=>call.method==='Target.detachFromTarget'&&call.params.sessionId===portal.sessionId));
  assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
});

test('The selected target is checked again after attachment before Fetch is enabled',async()=>{
  let checks=0;
  const pipe=fakePipe(method=>method==='Target.getTargetInfo'?{targetInfo:{url:++checks===1?model.PORTAL_ORIGIN+'/':'https://log.wien/auth'}}:undefined);
  const browser=browserWith(pipe);
  await assert.rejects(promptly(browser.detect()),/portal-unavailable/);
  assert.equal(checks,2);assert.ok(!pipe.calls.some(call=>call.method==='Fetch.enable'));
  assert.ok(pipe.calls.some(call=>call.method==='Target.detachFromTarget'));
});

test('Failed paused-request settlement rejects the operation without reading data or leaking a rejection',async()=>{
  for(const phase of ['detect','read'])for(const action of ['Fetch.continueRequest','Fetch.failRequest']){
    let reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>{const paused=goodRequest();if(action==='Fetch.failRequest')paused.params.request.method='POST';pipe.emit(paused);});
      if(method===action)return Promise.reject(new Error('synthetic-secret-continuation'));
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(promptly(phase==='detect'?browser.detect():browser.read(date,selection)),/^Error: portal-unavailable$/);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(reads,0);assert.equal(pipe.closed,true);assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
  }
});

test('Clearing while Page or Fetch enable is pending cannot resume capture after acknowledgement',async()=>{
  for(const phase of ['Page.enable','Fetch.enable']){
    const entered=deferred(),enabled=deferred();let reads=0;
    const pipe=fakePipe(method=>{if(method===phase){entered.resolve();return enabled.promise;}});
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    const pending=browser.read(date,selection),rejected=assert.rejects(pending,/portal-unavailable/);
    await entered.promise;const clearing=browser.clear();
    enabled.resolve({});await promptly(Promise.all([rejected,clearing]));
    assert.equal(reads,0);assert.ok(!pipe.calls.some(call=>call.method==='Page.reload'));
    assert.ok(pipe.calls.some(call=>call.method==='Target.detachFromTarget'));
    assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
  }
});

test('Malformed or repeated pause IDs and excess matching requests close the scoped transport',async()=>{
  for(const reason of ['missing-id','repeated-id','too-many']){
    let reads=0;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>{
        if(reason==='missing-id'){const value=goodRequest();delete value.params.requestId;pipe.emit(value);}
        else if(reason==='repeated-id'){const value=goodRequest();pipe.emit(value);pipe.emit(value);}
        else for(let i=0;i<33;i++)pipe.emit(goodRequest());
      });
    });
    const browser=browserWith(pipe,async()=>{reads++;return payload();});
    await assert.rejects(promptly(browser.read(date,selection)),/^Error: portal-unavailable$/);
    assert.equal(reads,0,reason);assert.equal(pipe.closed,true,reason);assert.equal(browser.abort,null,reason);
  }
});

test('Foreign target sessions cannot supply a selection or trigger paused-request actions',async()=>{
  let touched=0;
  const pipe=fakePipe((method,params,session,pipe)=>{
    if(method==='Page.reload')queueMicrotask(()=>{
      pipe.emit({sessionId:'different-target-session',method:'Fetch.requestPaused',get params(){touched++;throw new Error('foreign-secret');}});
      pipe.emit(goodRequest());
    });
  });
  assert.deepEqual(await promptly(browserWith(pipe).detect()),selection);
  assert.equal(touched,0);assert.equal(pipe.calls.filter(call=>call.method==='Fetch.continueRequest').length,1);
});

test('A matching POST is explicitly aborted without returning credentials or leaving it paused',async()=>{
  let touched=0,reads=0;
  const pause=goodRequest();pause.params.request.method='POST';
  Object.defineProperty(pause.params.request,'postData',{get(){touched++;return 'SYNTHETIC_PASSWORD';}});
  Object.defineProperty(pause.params.request,'headers',{get(){touched++;return {Authorization:authorization};}});
  const pipe=fakePipe((method,params,session,pipe)=>{if(method==='Page.reload')queueMicrotask(()=>pipe.emit(pause));});
  const browser=browserWith(pipe,async()=>{reads++;return payload();});
  await assert.rejects(promptly(browser.read(date,selection)),/^Error: portal-unavailable$/);
  assert.equal(touched,0);assert.equal(reads,0);
  assert.deepEqual(pipe.calls.find(call=>call.method==='Fetch.failRequest').params,{requestId:pause.params.requestId,errorReason:'Aborted'});
  assert.ok(!pipe.calls.some(call=>call.method==='Fetch.continueRequest'));
});

test('Final detachment keeps the lock, tolerates its own notifications and fails closed on refusal',async()=>{
  for(const refuse of [false,true]){
    const entered=deferred(),detach=deferred();let returned=false;
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Target.detachFromTarget'){
        queueMicrotask(()=>pipe.emit({method:'Target.detachedFromTarget',params:{sessionId:portal.sessionId}}));
        entered.resolve();return detach.promise;
      }
    });
    const browser=browserWith(pipe),pending=browser.detect().then(value=>{returned=true;return value;});
    const checked=refuse?assert.rejects(pending,/portal-unavailable/):pending;
    await entered.promise;assert.equal(returned,false);assert.notEqual(browser.abort,null);
    await assert.rejects(browser.detect(),/portal-unavailable/);
    if(refuse)detach.reject(new Error('synthetic-detach-secret'));else detach.resolve({});
    await promptly(checked);
    assert.equal(returned,!refuse);assert.equal(pipe.closed,refuse);assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
  }
});

test('A foreign navigation during final cleanup prevents returning an already prepared result',async()=>{
  for(const unexpected of [event('Page.frameNavigated',{frame:{url:'https://log.wien/auth'}}),event('Inspector.detached',{reason:'Render process gone.'})]){
    const entered=deferred(),detach=deferred();
    const pipe=fakePipe((method,params,session,pipe)=>{
      if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
      if(method==='Target.detachFromTarget'){entered.resolve();return detach.promise;}
    });
    const browser=browserWith(pipe),pending=browser.detect(),rejected=assert.rejects(pending,/portal-unavailable/);
    await entered.promise;pipe.emit(unexpected);
    detach.resolve({});await promptly(rejected);
    assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
  }
});

test('A late pause during final cleanup is settled before the operation lock is released',async()=>{
  const entered=deferred(),continuation=deferred();let count=0,returned=false;
  const pipe=fakePipe((method,params,session,pipe)=>{
    if(method==='Page.reload')queueMicrotask(()=>pipe.emit(goodRequest()));
    if(method==='Page.disable')queueMicrotask(()=>pipe.emit(goodRequest()));
    if(method==='Fetch.continueRequest'&&++count===2){entered.resolve();return continuation.promise;}
  });
  const browser=browserWith(pipe),pending=browser.detect().then(value=>{returned=true;return value;});
  await entered.promise;assert.equal(returned,false);assert.notEqual(browser.abort,null);
  await assert.rejects(browser.detect(),/portal-unavailable/);
  continuation.resolve({});assert.deepEqual(await promptly(pending),selection);
  assert.equal(count,2);assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
});

test('No matching meter request times out with observation disabled and the target detached',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const entered=deferred();
  const pipe=fakePipe(method=>{if(method==='Page.reload')entered.resolve();});
  const browser=browserWith(pipe),pending=browser.detect(),rejected=assert.rejects(pending,/portal-unavailable/);
  await entered.promise;t.mock.timers.tick(35001);await rejected;
  assert.ok(pipe.calls.some(call=>call.method==='Fetch.disable'));
  assert.ok(pipe.calls.some(call=>call.method==='Target.detachFromTarget'));
  assert.equal(browser.abort,null);assert.equal(pipe.listeners.size,0);
});

test('Consumed, partial and failing raw pipe buffers are overwritten without corrupting remaining packets',async()=>{
  const child=new EventEmitter(),input=new EventEmitter(),output=new EventEmitter();
  input.write=(value,callback)=>callback();child.stdio=[null,null,null,input,output];child.stderr=new EventEmitter();
  const pipe=new Pipe(child),events=[];pipe.listeners.add(value=>events.push(value));
  const reply=pipe.send('Synthetic.command');
  const first=Buffer.from('{"id":1,"result":{"ok":true}}\0{"method":"Synthetic.event","par');
  output.emit('data',first);const retained=pipe.buffer;
  assert.equal(first.every(byte=>byte===0),true);assert.ok(retained.length>0);
  assert.deepEqual(await reply,{ok:true});
  const second=Buffer.from('ams":{"ok":true}}\0');output.emit('data',second);
  assert.equal(second.every(byte=>byte===0),true);assert.equal(retained.every(byte=>byte===0),true);
  assert.deepEqual(events,[{method:'Synthetic.event',params:{ok:true}}]);assert.equal(pipe.buffer.length,0);
  const partial=Buffer.from('SYNTHETIC_SECRET_PARTIAL');output.emit('data',partial);const unfinished=pipe.buffer;
  pipe.fail();assert.equal(partial.every(byte=>byte===0),true);assert.equal(unfinished.every(byte=>byte===0),true);
});

test('Protocol failure is permanent, rejects pending commands and notifies capture exactly once',async()=>{
  const child=new EventEmitter(),input=new EventEmitter(),output=new EventEmitter();let writes=0,closed=0,destroyed=0;
  input.destroy=output.destroy=()=>{destroyed++;};
  input.write=(value,callback)=>{writes++;callback();};child.stdio=[null,null,null,input,output];child.stderr=new EventEmitter();
  const pipe=new Pipe(child);pipe.listeners.add(value=>{if(value.method==='EAA.pipeClosed')closed++;});
  const pending=pipe.send('Synthetic.command');const rejected=assert.rejects(pending,/portal-unavailable/);
  pipe.fail();pipe.fail();await rejected;
  await assert.rejects(pipe.send('Synthetic.after-close'),/portal-unavailable/);
  output.emit('data',Buffer.from('{"id":1,"result":{"secret":"ignored"}}\0'));
  assert.equal(pipe.closed,true);assert.equal(closed,1);assert.equal(writes,1);assert.equal(destroyed,2);assert.equal(pipe.pending.size,0);assert.equal(pipe.buffer.length,0);
});

test('Malformed or oversized protocol packets and write errors close the inherited pipe',async()=>{
  for(const reason of ['malformed','null','array','primitive','oversized','write']){
    const child=new EventEmitter(),input=new EventEmitter(),output=new EventEmitter();
    input.write=(value,callback)=>callback(reason==='write'?new Error('synthetic-secret'):undefined);
    child.stdio=[null,null,null,input,output];child.stderr=new EventEmitter();const pipe=new Pipe(child);
    const pending=pipe.send('Synthetic.command');const rejected=assert.rejects(pending,/^Error: portal-unavailable$/);
    if(reason==='malformed')output.emit('data',Buffer.from('not-json\0'));
    if(reason==='null')output.emit('data',Buffer.from('null\0'));
    if(reason==='array')output.emit('data',Buffer.from('[]\0'));
    if(reason==='primitive')output.emit('data',Buffer.from('7\0'));
    if(reason==='oversized')output.emit('data',Buffer.alloc(4*1024*1024+1));
    await rejected;assert.equal(pipe.closed,true);assert.equal(pipe.pending.size,0);
  }
});

test('Profile removal rejects an ancestor junction before traversing or deleting its target',async()=>{
  const originalRealpath=fs.realpath,originalRm=fs.rm;let deleted=false;
  const project=path.resolve(__dirname,'..'),privatePath=path.join(project,'private');
  fs.realpath=async value=>{
    if(value===project)return project;
    if(value===privatePath)return path.join(path.dirname(project),'synthetic-outside-project');
    throw new Error('must-not-traverse-outside');
  };
  fs.rm=async()=>{deleted=true;};
  try{await assert.rejects(removeProfile(path.join(privatePath,'portal-test','run-synthetic')),/portal-unavailable/);assert.equal(deleted,false);}
  finally{fs.realpath=originalRealpath;fs.rm=originalRm;}
});
