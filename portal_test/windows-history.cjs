/* Windows-only native storage port. Opaque history travels only through local
 * child-process pipes, never arguments, environment variables or another port.
 * Calls are synchronous to honor EnergyLocalStore's existing commit contract.
 * The native helper owns DPAPI, path policy, atomic replacement and CAS checks. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const MAGIC=Buffer.from('EAAST001','ascii'),HEADER=45,MAX_BYTES=2*1024*1024;
const codes={1:'invalid-request',2:'storage-unavailable',3:'storage-conflict',4:'storage-busy'};
const messages={
  'invalid-request':'Diese Speicheranfrage ist nicht gültig.',
  'storage-unavailable':'Der geschützte Windows-Speicher ist nicht verfügbar. Vorhandene Daten wurden nicht als gelöscht bestätigt.',
  'storage-conflict':'Die gespeicherten Daten wurden inzwischen geändert. Bitte öffne die Anwendung erneut.',
  'storage-busy':'Der geschützte Windows-Speicher wird gerade verwendet. Bitte versuche es erneut.'
};
function failure(code='storage-unavailable'){const error=new Error(messages[code]);error.code=code;return error;}
function executable(){
  if(process.platform!=='win32')throw failure();
  const file=path.resolve(__dirname,'..','EnergieAgentAustria.History.exe');
  if(file.startsWith('\\\\'))throw failure();
  for(let item=file;;item=path.dirname(item)){
    const stat=fs.lstatSync(item);
    if(stat.isSymbolicLink()||(item===file?!stat.isFile():!stat.isDirectory())||
        fs.realpathSync(item).toLowerCase()!==item.toLowerCase())throw failure();
    if(path.dirname(item)===item)break;
  }
  return file;
}
function invokeNative(input){
  try{
    const env={...process.env};
    for(const key of Object.keys(env))if(/^(?:COR_|CORECLR_|COMPLUS_|DOTNET_|APPDOMAIN_MANAGER_)/i.test(key))delete env[key];
    const result=spawnSync(executable(),[],{input,encoding:null,timeout:5000,maxBuffer:HEADER+MAX_BYTES,
      windowsHide:true,shell:false,env,stdio:['pipe','pipe','pipe']});
    if(result.error||result.signal||result.status!==0||!Buffer.isBuffer(result.stdout)||
        !Buffer.isBuffer(result.stderr)||result.stderr.length)throw failure();
    return result.stdout;
  }catch{throw failure();}
}
function createWindowsHistoryAdapter({invoke=invokeNative}={}){
  if(typeof invoke!=='function')throw failure('invalid-request');
  let seen=Buffer.alloc(32),initialized=false;
  function operation(op,text){
    let payload=Buffer.alloc(0),frame,output;
    if(op===2){
      if(!initialized||typeof text!=='string'||!text.length||text.length>MAX_BYTES)throw failure('invalid-request');
      payload=Buffer.from(text,'utf8');
      if(payload.length>MAX_BYTES||new TextDecoder('utf-8',{fatal:true}).decode(payload)!==text){payload.fill(0);throw failure('invalid-request');}
    }
    try{
      frame=Buffer.alloc(HEADER+payload.length);MAGIC.copy(frame);frame[8]=op;
      if(op===2)seen.copy(frame,9);
      frame.writeUInt32LE(payload.length,41);payload.copy(frame,HEADER);
      try{output=invoke(frame);}catch{throw failure();}
      if(!Buffer.isBuffer(output)||output.length<HEADER||output.length>HEADER+MAX_BYTES||!output.subarray(0,8).equals(MAGIC))throw failure();
      const status=output[8],length=output.readUInt32LE(41);
      if(output.length!==HEADER+length||length>MAX_BYTES)throw failure();
      if(status!==0){
        if(!Object.hasOwn(codes,status)||length||output.subarray(9,41).some(value=>value!==0))throw failure();
        throw failure(codes[status]);
      }
      if(op!==1&&length)throw failure();
      if(op!==1&&output.subarray(9,41).every(value=>value===0))throw failure();
      let value=null;
      if(length){try{value=new TextDecoder('utf-8',{fatal:true}).decode(output.subarray(HEADER));}catch{throw failure();}}
      return {revision:Buffer.from(output.subarray(9,41)),value};
    }finally{payload.fill(0);frame?.fill(0);if(Buffer.isBuffer(output))output.fill(0);}
  }
  return Object.freeze({
    read(){const next=operation(1);seen=next.revision;initialized=true;return next.value;},
    changed(){return initialized&&!operation(1).revision.equals(seen);},
    write(text){const next=operation(2,text);seen=next.revision;initialized=true;},
    remove(){const next=operation(3);seen=next.revision;initialized=true;}
  });
}
module.exports={createWindowsHistoryAdapter};
