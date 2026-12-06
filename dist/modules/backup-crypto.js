/* Portable local backup encryption. No network, credentials, origin binding or storage.
   A generated recovery code is separate from the file. Payload policy belongs to BackupData. */
(() => {
  "use strict";
  const prefix="EAA-BACKUP-1:",format="EAA-BACKUP",version=1,kdf="HKDF-SHA256",cipher="AES-256-GCM";
  const alphabet="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const maxText=20*1024*1024,maxBytes=23*1024*1024,maxFileBytes=32*1024*1024;
  const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});
  const info=encoder.encode("Energie Agent Austria | portable backup | v1 | HKDF-SHA256 | AES-256-GCM");
  const checkPrefix=encoder.encode("EAA-BACKUP-CODE-1:");
  let busy=false;
  const messages=Object.freeze({
    "backup-unavailable":"Die Verschlüsselung ist auf diesem Gerät nicht verfügbar.",
    "backup-invalid-code":"Bitte prüfe den vollständigen Rettungscode. Buchstaben und Ziffern werden nicht automatisch vertauscht.",
    "backup-invalid-file":"Diese Datei ist keine unterstützte Sicherung von Energie Agent Austria.",
    "backup-open-failed":"Die Sicherung konnte nicht geöffnet werden. Prüfe Datei und Rettungscode. Es wurde nichts übernommen.",
    "backup-invalid-data":"Diese Daten können nicht als Sicherung übernommen werden.",
    "backup-busy":"Ein Sicherungsvorgang läuft bereits. Bitte warte kurz."
  });
  function failure(code){return Object.assign(new Error(messages[code]||messages["backup-unavailable"]),{code});}
  function supported(){return Boolean(globalThis.crypto?.getRandomValues&&globalThis.crypto?.subtle?.digest&&globalThis.crypto?.subtle?.importKey&&globalThis.crypto?.subtle?.deriveKey&&globalThis.crypto?.subtle?.encrypt&&globalThis.crypto?.subtle?.decrypt);}
  function available(){if(!supported())throw failure("backup-unavailable");}
  function options(value){
    if(!value||typeof value!=="object"||Array.isArray(value))throw failure("backup-invalid-data");
    const fields=Object.getOwnPropertyDescriptors(value);
    if(Reflect.ownKeys(fields).some(key=>key!=="signal"||!Object.hasOwn(fields[key],"value")))throw failure("backup-invalid-data");
    const signal=fields.signal?.value;
    if(signal!==undefined&&(typeof AbortSignal!=="function"||!(signal instanceof AbortSignal)))throw failure("backup-invalid-data");
    return signal;
  }
  function check(signal){if(signal?.aborted)throw new DOMException("Vorgang beendet.","AbortError");}
  function random(length){return crypto.getRandomValues(new Uint8Array(length));}
  function base32(bytes){
    let value=0,bits=0,result="";
    for(const byte of bytes){value=(value<<8)|byte;bits+=8;while(bits>=5){bits-=5;result+=alphabet[(value>>>bits)&31];}value&=(1<<bits)-1;}
    if(bits)result+=alphabet[(value<<(5-bits))&31];
    return result;
  }
  function compactCode(code){
    if(typeof code!=="string"||code.length>200||!/^[0-9A-Za-z \t\r\n\u00a0-]+$/.test(code))return null;
    const value=code.replace(/[ \t\r\n\u00a0-]/g,"").toUpperCase();
    return /^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{36}$/.test(value)?value:null;
  }
  function rawCode(body){
    const bytes=new Uint8Array(20);let value=0,bits=0,index=0;
    for(const symbol of body){value=(value<<5)|alphabet.indexOf(symbol);bits+=5;if(bits>=8){bits-=8;bytes[index++]=(value>>>bits)&255;}value&=(1<<bits)-1;}
    if(index!==20||bits!==0){bytes.fill(0);throw failure("backup-invalid-code");}
    return bytes;
  }
  async function checksum(bytes,signal){
    const input=new Uint8Array(checkPrefix.length+bytes.length);input.set(checkPrefix);input.set(bytes,checkPrefix.length);
    let digest;
    try {check(signal);digest=new Uint8Array(await crypto.subtle.digest("SHA-256",input));check(signal);return base32(digest).slice(0,4);}
    finally {input.fill(0);digest?.fill(0);}
  }
  async function codeBytes(code,signal){
    const normalized=compactCode(code);if(!normalized)throw failure("backup-invalid-code");
    const bytes=rawCode(normalized.slice(0,32));
    try {
      const expected=await checksum(bytes,signal);let difference=0;
      for(let index=0;index<4;index++)difference|=expected.charCodeAt(index)^normalized.charCodeAt(32+index);
      if(difference)throw failure("backup-invalid-code");
      return bytes;
    }catch(error){bytes.fill(0);throw error;}
  }
  async function createCode(value={}){
    const signal=options(value);check(signal);available();let bytes;
    try {bytes=random(20);const code=base32(bytes)+await checksum(bytes,signal);check(signal);return code.match(/.{4}/g).join("-");}
    catch(error){check(signal);if(error?.name==="AbortError")throw error;throw failure("backup-unavailable");}
    finally {bytes?.fill(0);}
  }
  async function validateCode(code,value={}){
    const signal=options(value);check(signal);available();let bytes;
    try {bytes=await codeBytes(code,signal);check(signal);return true;}
    catch(error){check(signal);if(error?.code==="backup-invalid-code")return false;throw failure("backup-unavailable");}
    finally {bytes?.fill(0);}
  }
  function encode(bytes){
    let result="";
    for(let offset=0;offset<bytes.length;offset+=8192)result+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
    return btoa(result).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
  }
  function decode(value,min,max){
    if(typeof value!=="string"||value.length>Math.ceil(max*4/3)||!/^[A-Za-z0-9_-]+$/.test(value))throw failure("backup-invalid-file");
    let result;
    try {
      const binary=atob(value.replace(/-/g,"+").replace(/_/g,"/"));
      if(binary.length<min||binary.length>max)throw failure("backup-invalid-file");
      result=Uint8Array.from(binary,character=>character.charCodeAt(0));
      if(encode(result)!==value)throw failure("backup-invalid-file");
      return result;
    }catch(_){result?.fill(0);throw failure("backup-invalid-file");}
  }
  function readEnvelope(text){
    if(typeof text!=="string"||text.length>maxFileBytes||!text.startsWith(prefix)||!/^[\x20-\x7e]+$/.test(text))throw failure("backup-invalid-file");
    let record,salt,iv,data;
    try {
      record=JSON.parse(text.slice(prefix.length));
      if(!record||typeof record!=="object"||Array.isArray(record)||Object.keys(record).sort().join()!=="cipher,data,format,iv,kdf,salt,version"||
          record.format!==format||record.version!==version||record.kdf!==kdf||record.cipher!==cipher)throw failure("backup-invalid-file");
      // Canonical output also rejects duplicate JSON keys, extra whitespace and
      // alternate escaped spellings before any cryptographic work.
      const canonical={format,version,kdf,cipher,salt:record.salt,iv:record.iv,data:record.data};
      if(prefix+JSON.stringify(canonical)!==text)throw failure("backup-invalid-file");
      salt=decode(record.salt,32,32);iv=decode(record.iv,12,12);data=decode(record.data,17,maxBytes+16);
      return {salt,iv,data};
    }catch(_){salt?.fill(0);iv?.fill(0);data?.fill(0);throw failure("backup-invalid-file");}
  }
  function binding(salt,iv){return encoder.encode(JSON.stringify([format,version,kdf,cipher,encode(salt),encode(iv)]));}
  async function keyFor(bytes,salt,signal){
    check(signal);
    const material=await crypto.subtle.importKey("raw",bytes,"HKDF",false,["deriveKey"]);check(signal);
    const key=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt,info},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);check(signal);return key;
  }
  async function seal(text,code,value={}){
    const signal=options(value);check(signal);available();
    if(busy)throw failure("backup-busy");
    if(typeof text!=="string"||!text.length||text.length>maxText)throw failure("backup-invalid-data");
    busy=true;let bytes,clear,salt,iv,encrypted,aad;
    try {
      bytes=await codeBytes(code,signal);check(signal);
      clear=encoder.encode(text);
      if(clear.length>maxBytes||decoder.decode(clear)!==text)throw failure("backup-invalid-data");
      salt=random(32);iv=random(12);aad=binding(salt,iv);
      const key=await keyFor(bytes,salt,signal);
      encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad,tagLength:128},key,clear));check(signal);
      const envelope=prefix+JSON.stringify({format,version,kdf,cipher,salt:encode(salt),iv:encode(iv),data:encode(encrypted)});
      if(envelope.length>maxFileBytes)throw failure("backup-invalid-data");
      return envelope;
    }catch(error){check(signal);if(typeof error?.code==="string"&&Object.hasOwn(messages,error.code))throw error;throw failure("backup-unavailable");}
    finally {bytes?.fill(0);clear?.fill(0);salt?.fill(0);iv?.fill(0);encrypted?.fill(0);aad?.fill(0);busy=false;}
  }
  async function open(text,code,value={}){
    const signal=options(value);check(signal);available();if(busy)throw failure("backup-busy");
    busy=true;let bytes,record,clear,aad;
    try {
      // Reject malformed/oversized files before deriving any key.
      record=readEnvelope(text);bytes=await codeBytes(code,signal);check(signal);aad=binding(record.salt,record.iv);
      const key=await keyFor(bytes,record.salt,signal);
      clear=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:record.iv,additionalData:aad,tagLength:128},key,record.data));check(signal);
      if(!clear.length||clear.length>maxBytes)throw failure("backup-open-failed");
      const result=decoder.decode(clear);
      if(!result.length||result.length>maxText)throw failure("backup-open-failed");
      check(signal);return result;
    }catch(error){check(signal);if(error?.code==="backup-invalid-file"||error?.code==="backup-invalid-code")throw error;throw failure("backup-open-failed");}
    finally {bytes?.fill(0);clear?.fill(0);aad?.fill(0);record?.salt.fill(0);record?.iv.fill(0);record?.data.fill(0);busy=false;}
  }
  globalThis.EnergyBackupCrypto=Object.freeze({supported,createCode,validateCode,seal,open,maxText,maxClearBytes:maxBytes,maxFileBytes});
})();
