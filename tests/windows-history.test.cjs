'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createWindowsHistoryAdapter}=require('../portal_test/windows-history.cjs');
const magic=Buffer.from('EAAST001'),header=45;
function reply({status=0,revision=Buffer.alloc(32),value=null}={}){
  const bytes=value===null?Buffer.alloc(0):Buffer.from(value,'utf8'),result=Buffer.alloc(header+bytes.length);
  magic.copy(result);result[8]=status;revision.copy(result,9);result.writeUInt32LE(bytes.length,41);bytes.copy(result,header);return result;
}
function native(){
  let value=null,revision=Buffer.alloc(32),n=0;const calls=[];
  return {calls,invoke(frame){
    assert.equal(frame.subarray(0,8).toString(),'EAAST001');
    const op=frame[8],size=frame.readUInt32LE(41);assert.equal(frame.length,header+size);
    calls.push({op,expected:Buffer.from(frame.subarray(9,41)),value:frame.subarray(header).toString('utf8')});
    if(op===2){if(!frame.subarray(9,41).equals(revision))return reply({status:3});value=frame.subarray(header).toString('utf8');revision=Buffer.alloc(32,++n);}
    if(op===3){value=null;revision=Buffer.alloc(32,++n);}
    return reply({revision,value:op===1?value:null});
  }};
}
test('Native history port keeps the synchronous commit contract and uses bounded binary pipes',()=>{
  const service=native(),adapter=createWindowsHistoryAdapter({invoke:service.invoke});
  assert.equal(adapter.read(),null);assert.equal(adapter.changed(),false);
  const text='{"synthetic":"Grüße aus Wien ⚡"}';adapter.write(text);assert.equal(adapter.read(),text);
  assert.equal(adapter.changed(),false);adapter.remove();assert.equal(adapter.read(),null);
  assert.deepEqual(Object.keys(adapter).sort(),['changed','read','remove','write']);
  assert.ok(service.calls.every(call=>call.op===2||call.expected.every(byte=>byte===0)));
});
test('Two sessions cannot overwrite each other or restore a deleted record with a stale revision',()=>{
  const service=native(),a=createWindowsHistoryAdapter({invoke:service.invoke}),b=createWindowsHistoryAdapter({invoke:service.invoke});
  a.read();b.read();a.write('one');assert.equal(b.changed(),true);
  assert.throws(()=>b.write('stale'),error=>error.code==='storage-conflict');
  assert.equal(b.read(),'one');a.remove();assert.equal(b.changed(),true);
  assert.throws(()=>b.write('resurrection'),error=>error.code==='storage-conflict');
  assert.equal(a.read(),null);assert.equal(b.read(),null);b.write('new choice');assert.equal(b.read(),'new choice');
});
test('Invalid, oversized and unpaired-surrogate values never reach the native process',()=>{
  const service=native(),a=createWindowsHistoryAdapter({invoke:service.invoke});
  assert.throws(()=>a.write('without initial read'));assert.equal(service.calls.length,0);a.read();
  for(const value of [null,{},'',String.fromCharCode(0xd800),'x'.repeat(2*1024*1024+1),'⚡'.repeat(1024*1024)])assert.throws(()=>a.write(value));
  assert.equal(service.calls.length,1);
});
test('Native protocol errors expose only fixed codes and never arbitrary output',()=>{
  for(const status of [1,2,3,4]){
    const a=createWindowsHistoryAdapter({invoke:()=>reply({status})});
    assert.throws(()=>a.read(),error=>['invalid-request','storage-unavailable','storage-conflict','storage-busy'].includes(error.code));
  }
  for(const value of [Buffer.from('PRIVATE KEY'),reply({status:9}),reply({status:2,value:'PRIVATE'}),Promise.resolve(reply()),undefined]){
    const a=createWindowsHistoryAdapter({invoke:()=>value});
    assert.throws(()=>a.read(),error=>error.code==='storage-unavailable'&&!error.message.includes('PRIVATE'));
  }
  const a=createWindowsHistoryAdapter({invoke:()=>{throw Error('PRIVATE PROFILE PATH');}});
  assert.throws(()=>a.read(),error=>!error.message.includes('PRIVATE'));
});
test('Malformed native lengths, UTF-8 and unexpected write payloads are refused',()=>{
  const trailing=Buffer.concat([reply(),Buffer.from([1])]);
  const length=reply();length.writeUInt32LE(0xffffffff,41);
  const utf8=reply({value:'x'});utf8[header]=0xff;
  for(const value of [trailing,length,utf8])assert.throws(()=>createWindowsHistoryAdapter({invoke:()=>value}).read());
  let calls=0;const a=createWindowsHistoryAdapter({invoke:()=>++calls===1?reply():reply({value:'not allowed'})});a.read();
  assert.throws(()=>a.write('x'));
});
test('Transient pipe buffers are cleared after use; native deletion remains available after read failure',()=>{
  const inputs=[],outputs=[];let calls=0;
  const a=createWindowsHistoryAdapter({invoke:input=>{inputs.push(input);const output=reply(++calls===1?{status:2}:{revision:Buffer.alloc(32,1)});outputs.push(output);return output;}});
  assert.throws(()=>a.read());a.remove();
  assert.ok(inputs.every(input=>input.every(byte=>byte===0)));
  assert.ok(outputs.every(output=>output.every(byte=>byte===0)));
});
