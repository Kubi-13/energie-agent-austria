'use strict';
const http=require('node:http');
const crypto=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHistoryService}=require('./history-service.cjs');
require('../dist/modules/day-analysis.js');
const DAY=globalThis.EnergyDayAnalysis;
const MAX_BODY=128;
const SELECTION_TTL=5*60*1000;
const validId=value=>typeof value==='string'&&/^[-_A-Za-z0-9]{43}$/.test(value);
function selectionIds(value){
  if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error();
  const fields=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(fields);
  if(keys.length!==2||!keys.every(key=>['account','meter'].includes(key)&&Object.hasOwn(fields[key],'value')))throw new Error();
  const account=fields.account.value,meter=fields.meter.value;
  if(typeof account!=='string'||!/^\d{1,20}$/.test(account)||typeof meter!=='string'||!/^AT[0-9A-Z]{31}$/.test(meter))throw new Error();
  return {account,meter};
}
const UI=path.join(__dirname,'ui');
const assets=new Map([['/', ['index.html','text/html']],['/app.js',['app.js','application/javascript']],['/style.css',['style.css','text/css']],['/analysis.js',[path.join(__dirname,'..','dist','modules','day-analysis.js'),'application/javascript']]]);

async function createTestServer({reader,simulation=false,clock=Date.now,onClose=()=>{},storageAdapter,storageAvailable=false}){
  const token=crypto.randomBytes(32).toString('base64url');
  // Simulation never opens a personal storage adapter, even when one is supplied.
  const history=simulation?null:createHistoryService({reader,adapter:storageAdapter,clock});
  if(history)history.load();
  let origin,epoch=0,busy=false,clearing=false,closed=false,lastAttempt=-Infinity,lastDetection=-Infinity,selection=null,selectionTimer=null;
  const state={phase:'ready',simulation,day:null,meterSuffix:null,error:null,receivedAt:null};
  const sameSecret=(value,expected=token)=>validId(value)&&validId(expected)&&crypto.timingSafeEqual(Buffer.from(value),Buffer.from(expected));
  const resetData=()=>{state.day=null;state.meterSuffix=null;state.receivedAt=null;};
  const dropSelection=()=>{clearTimeout(selectionTimer);selectionTimer=null;selection=null;};
  function pruneSelection(){
    if(selection&&(clock()>=selection.expiresAt||clock()<selection.createdAt||DAY.yesterday(clock())!==selection.date)){
      dropSelection();
      if(state.phase==='selection-ready'){state.phase='error';state.error='selection-expired';}
    }
  }
  function snapshot(){
    pruneSelection();
    let local=null;
    if(history&&!closed){
      const current=history.snapshot();
      state.day=current.selectedDay;state.meterSuffix=current.meterId?.slice(-6)||null;state.receivedAt=current.provenance?.receivedAt??null;
      local={days:current.days,selectedDate:current.selectedDay?.date||null,remembered:current.remembered,
        storageAvailable:storageAvailable===true,storageStatus:current.storageStatus,settings:current.settings,
        contract:current.contract,provenance:current.provenance};
    }
    return {...state,busy:busy||clearing,history:local,selection:selection?{id:selection.id,meter:selection.meter,expiresAt:selection.expiresAt}:null};
  }
  const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY'};
  const server=http.createServer(async(req,res)=>{
    const reply=(status,data,type='application/json')=>{if(res.destroyed)return;res.writeHead(status,{...headers,'Content-Type':type+'; charset=utf-8'});res.end(type==='application/json'?JSON.stringify(data):data);};
    try{
    const duplicate=name=>req.rawHeaders.filter((v,i)=>i%2===0&&v.toLowerCase()===name).length!==1;
    if(closed||duplicate('host')||req.headers.host!==new URL(origin).host||req.url.length>180||req.url.includes('%')||req.url.includes('?')||req.url.includes('#')){reply(403,{error:'request-rejected'});return;}
    if(assets.has(req.url)&&req.method==='GET'){
      if(req.headers['sec-fetch-site']&& !['none','same-origin'].includes(req.headers['sec-fetch-site'])){reply(403,{error:'request-rejected'});return;}
      const [name,type]=assets.get(req.url);
      try{reply(200,await fs.readFile(path.isAbsolute(name)?name:path.join(UI,name)),type);}catch{reply(500,{error:'unavailable'});}return;
    }
    if(!['/api/status','/api/open','/api/detect','/api/read','/api/clear','/api/close','/api/history-day','/api/settings','/api/contract','/api/remember'].includes(req.url)){reply(404,{error:'not-found'});return;}
    if(duplicate('x-eaa-session')||!sameSecret(req.headers['x-eaa-session'])||req.headers.origin!==origin||duplicate('origin')||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){reply(403,{error:'request-rejected'});return;}
    if(req.url==='/api/status'){
      if(req.method!=='POST'){reply(405,{error:'method-rejected'});return;}
    }else if(req.method!=='POST'){reply(405,{error:'method-rejected'});return;}
    const bodyLimit=req.url==='/api/contract'?8192:MAX_BODY;
    if(req.headers['content-type']!=='application/json'||duplicate('content-length')||req.headers['transfer-encoding']||!/^[0-9]+$/.test(req.headers['content-length']||'')||Number(req.headers['content-length'])>bodyLimit){reply(400,{error:'request-rejected'});return;}
    let size=0,chunks=[],body;
    try{
      for await(const chunk of req){size+=chunk.length;if(size>bodyLimit){reply(413,{error:'request-rejected'});return;}chunks.push(chunk);}
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!body||Array.isArray(body)||typeof body!=='object')throw new Error();
      const keys=Object.keys(body);
      if(req.url==='/api/read'){
        // The UI can confirm only a server-created, short-lived selection. Never accept IDs or URLs from it.
        if(keys.length!==1||keys[0]!=='selectionId'||!validId(body.selectionId))throw new Error();
      }else if(req.url==='/api/history-day'){
        if(keys.length!==1||keys[0]!=='date'||typeof body.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.date))throw new Error();
      }else if(req.url==='/api/remember'){
        if(keys.length!==1||keys[0]!=='remember'||typeof body.remember!=='boolean')throw new Error();
      }else if(req.url==='/api/settings'){
        if(keys.length!==2||!keys.includes('agentEnabled')||!keys.includes('priceCt')||typeof body.agentEnabled!=='boolean'||
            !(body.priceCt===null||typeof body.priceCt==='number'&&Number.isFinite(body.priceCt)&&body.priceCt>=0&&body.priceCt<=1000))throw new Error();
      }else if(req.url==='/api/contract'){
        const fields=['supplier','tariff','networkOperator','contractNumber','validFrom','validUntil'];
        if(keys.length!==fields.length||!keys.every(key=>fields.includes(key)&&typeof body[key]==='string'&&body[key].length<=200&&!/[\x00-\x1f\x7f]/.test(body[key])))throw new Error();
      }else if(keys.length)throw new Error();
    }catch{reply(400,{error:'request-rejected'});return;}
    if(closed){reply(403,{error:'request-rejected'});return;}
    if(req.url==='/api/status'){reply(200,snapshot());return;}
    if(clearing){reply(409,{error:'busy'});return;}
    if(req.url==='/api/clear'||req.url==='/api/close'){
      clearing=true;
      const ending=req.url==='/api/close';
      if(ending)closed=true;
      epoch++;dropSelection();resetData();state.error=null;state.phase='clearing';
      try{if(history)await (ending?history.close():history.clear());else await reader.clear();state.phase='ready';reply(200,{...snapshot(),busy});}
      catch{state.phase='error';state.error='cleanup-failed';reply(500,{...snapshot(),busy});}
      finally{clearing=false;if(ending)setTimeout(()=>onClose(),100);}
      return;
    }
    if(busy||state.error==='cleanup-failed'){reply(409,{error:'busy'});return;}
    if(['/api/history-day','/api/settings','/api/contract','/api/remember'].includes(req.url)){
      if(!history){reply(409,{error:'history-unavailable'});return;}
      if(req.url==='/api/remember'&&!storageAvailable){reply(409,{error:'storage-unavailable'});return;}
      try{
        if(req.url==='/api/history-day')history.selectDay(body.date);
        if(req.url==='/api/settings')history.saveSettings(body);
        if(req.url==='/api/contract')history.saveContract(body);
        if(req.url==='/api/remember')history.setRemember(body.remember);
        reply(200,snapshot());
      }catch{reply(409,{...snapshot(),error:req.url==='/api/remember'?'storage-unavailable':'history-failed'});}
      return;
    }
    let confirmed=null;
    if(req.url==='/api/read'){
      pruneSelection();
      if(!selection){reply(409,{error:state.error==='selection-expired'?'selection-expired':'selection-required'});return;}
      if(!sameSecret(body.selectionId,selection.id)){reply(409,{error:'selection-changed'});return;}
      confirmed=selection;
    }
    if(req.url==='/api/read'&&clock()-lastAttempt<60000){reply(429,{error:'please-wait'});return;}
    if(req.url==='/api/detect'&&clock()-lastDetection<10000){reply(429,{error:'please-wait'});return;}
    req.socket.setTimeout(65000);busy=true;const generation=epoch;
    // Every dispatched operation revokes a previous confirmation before its first await.
    dropSelection();resetData();state.error=null;
    try{
      if(req.url==='/api/open'){state.phase='opening';await reader.open();if(generation===epoch)state.phase='login';}
      else if(req.url==='/api/detect'){
        lastDetection=clock();state.phase='detecting';
        const found=selectionIds(await reader.detect());
        if(generation===epoch){
          const createdAt=clock();
          selection={...found,id:crypto.randomBytes(32).toString('base64url'),createdAt,expiresAt:createdAt+SELECTION_TTL,date:DAY.yesterday(createdAt)};
          state.phase='selection-ready';
          selectionTimer=setTimeout(()=>{dropSelection();if(state.phase==='selection-ready'){state.phase='error';state.error='selection-expired';}},SELECTION_TTL);
          selectionTimer.unref();
        }
      }
      else{
        lastAttempt=clock();state.phase='reading';
        if(history){
          await history.readConfirmed({account:confirmed.account,meter:confirmed.meter,date:confirmed.date});
          if(generation===epoch)state.phase='loaded';
        }else{
        const result=await reader.read(confirmed.date,{account:confirmed.account,meter:confirmed.meter});
        // Validate even injected/fixture readers at the server boundary. Never relay arbitrary fields.
        if(result.day.date!==confirmed.date||result.day.demo===true&&!simulation||result.meterSuffix!==confirmed.meter.slice(-6))throw new Error();
        DAY.summarize(result.day);
        if(generation===epoch){
          const d=result.day;state.day={date:d.date,timeZone:d.timeZone,start:d.start,end:d.end,expectedIntervals:d.expectedIntervals,receivedIntervals:d.receivedIntervals,missingIntervals:d.missingIntervals,complete:d.complete,intervals:d.intervals.map(r=>({start:r.start,end:r.end,kwh:r.kwh,quality:r.quality}))};
          state.meterSuffix=result.meterSuffix;state.receivedAt=clock();state.phase='loaded';
        }
        }
      }
    }catch(error){if(generation===epoch){dropSelection();state.phase='error';state.error=error?.message==='selection-changed'||error?.code==='selection-changed'?'selection-changed':error?.code==='household-mismatch'?'household-mismatch':'read-failed';}}
    finally{busy=false;}
    reply(200,snapshot());
    }catch{
      // A native store can change between the core snapshot and its provenance
      // check. Never let a rejected async request terminate the local process,
      // or retry the same failing store while constructing the error response.
      epoch++;history?.invalidatePending();dropSelection();resetData();
      state.phase='error';state.error='history-failed';
      if(!res.headersSent)reply(500,{...state,busy:busy||clearing,history:null,selection:null});
      else if(!res.destroyed)res.destroy();
    }
  });
  server.requestTimeout=5000;server.headersTimeout=5000;server.keepAliveTimeout=1000;server.maxHeadersCount=24;
  server.on('connection',socket=>socket.setTimeout(8000,()=>socket.destroy()));
  server.on('clientError',(_,socket)=>{socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  origin='http://127.0.0.1:'+server.address().port;
  return {origin,token,url:origin+'/#'+token,server,async close(){closed=true;epoch++;dropSelection();resetData();if(history)await history.close().catch(()=>{});else await reader.clear().catch(()=>{});server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
module.exports={createTestServer};
