const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/modules/backup-view.js'),'utf8');
const cryptoSource=fs.readFileSync(path.join(__dirname,'../dist/modules/backup-crypto.js'),'utf8');
const {webcrypto}=require('node:crypto');
const CODE='0123 4567 89AB CDEF GHJK MNPQ RSTV WXYZ 4567';
const PLAIN='PRIVATE-SYNTHETIC-PROFILE',ENCRYPTED='EAA-BACKUP-SYNTHETIC-CIPHERTEXT';
const TOKEN='a'.repeat(32);
const baseSummary={kind:'household',example:false,createdAt:Date.parse('2026-12-04T10:00:00Z'),dayCount:7,expiredDays:2,meterLabel:'AT…67890',hasContract:true,replacesExisting:true};
const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const waitFor=async(predicate)=>{const end=Date.now()+3000;while(!predicate()){assert.ok(Date.now()<end,'Asynchronous UI did not settle');await new Promise(resolve=>setTimeout(resolve,5));}};
const historySummary={...baseSummary,kind:'consumption-history',example:true,dayCount:7,expiredDays:0,meterLabel:'…567890',hasContract:false,replacesExisting:false,photoCount:0,hasPhotoArchive:false};

function page(overrides={}){
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.events={};this.text='';this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.files=[];}
    set textContent(value){this.text=String(value);this.children=[];}
    get textContent(){return this.text+this.children.map(c=>c.textContent).join(' ');}
    append(...items){for(const item of items){this.children.push(item);item.parent=this;}}
    replaceChildren(...items){this.text='';this.children.forEach(c=>c.parent=null);this.children=[];this.append(...items);}
    setAttribute(k,v){this.attributes[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}removeAttribute(k){delete this.attributes[k];}
    addEventListener(name,fn){(this.events[name]||=[]).push(fn);}emit(name){if(!this.disabled)for(const fn of this.events[name]||[])fn({preventDefault(){}});}
    click(){this.emit('click');if(this.tag==='a')downloads.push({href:this.href,name:this.download});}
    focus(){document.activeElement=this;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}
  }
  const document={activeElement:null,createElement:tag=>new Element(tag)};
  const downloads=[],urls=new Map(),revoked=[],timers=new Map(),prepares=[],inspections=[],previews=[],commits=[],discards=[],seals=[],opens=[],published=[],nativeSaves=[],nativeOpens=[],remembered=[];
  let sequence=0,mode=overrides.mode||'household',closed=0,view;
  const context={document,AbortController,AbortSignal,DOMException,TextEncoder,TextDecoder,atob,btoa,crypto:webcrypto,Intl,Date,Blob,Promise,Map,
    setTimeout(fn){const id=++sequence;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
    URL:{createObjectURL(blob){const url='blob:synthetic-'+(++sequence);urls.set(url,blob);return url;},revokeObjectURL(url){revoked.push(url);urls.delete(url);}},
    fetch(){assert.fail('Backup UI must never fetch');},localStorage:new Proxy({},{get(){assert.fail('Backup UI must never access storage');}})};
  vm.createContext(context);if(overrides.realCrypto)vm.runInContext(cryptoSource,context);vm.runInContext(source,context);
  const port={mode,
    async prepare(args){prepares.push({...args});return overrides.prepare?overrides.prepare(args):{text:PLAIN,summary:{...baseSummary,example:args.example}};},
    async inspect(text,args){inspections.push({text,...args});return overrides.inspect?overrides.inspect(text,args):{summary:{...baseSummary,replacesExisting:false}};},
    async preview(text){previews.push(text);return overrides.preview?overrides.preview(text):{id:TOKEN,summary:{...baseSummary,example:mode==='example'}};},
    async commit(id,args){commits.push({id,...args});return overrides.commit?overrides.commit(id,args):{remembered:true,restored:true};},
    discard(id){discards.push(id);return overrides.discard?.(id);}
  };
  const crypto={maxFileBytes:overrides.maxFileBytes||5*1024*1024,
    async createCode(args){return overrides.createCode?overrides.createCode(args):CODE;},
    async validateCode(code,args){return overrides.validateCode?overrides.validateCode(code,args):code.replace(/[ -]/g,'').toUpperCase()===CODE.replace(/ /g,'');},
    async seal(text,code,args){seals.push({text,code,...args});return overrides.seal?overrides.seal(text,code,args):ENCRYPTED;},
    async open(text,code,args){opens.push({text,code,...args});return overrides.open?overrides.open(text,code,args):PLAIN;}
  };
  const container=new Element('main');
  const options={port,crypto:overrides.realCrypto?context.EnergyBackupCrypto:crypto,restoreOnly:overrides.restoreOnly,autoCreate:overrides.autoCreate,onClose:()=>{closed++;view.destroy();},onRestored:state=>published.push(state)};
  if(overrides.remember)options.onRememberRestored=async args=>{remembered.push(args);return await overrides.remember(args);};
  if(overrides.native)options.files={
    ...(overrides.fileLimits||{}),
    async open(args){nativeOpens.push(args);return overrides.fileOpen?overrides.fileOpen(args):ENCRYPTED;},
    async save(text,args){nativeSaves.push({text,...args});return overrides.fileSave?overrides.fileSave(text,args):{saved:true};}
  };
  view=context.EnergyBackupView.mount(container,options);
  const all=()=>{const result=[];function walk(el){result.push(el);el.children.forEach(walk);}walk(container);return result;};
  const id=name=>all().find(el=>el.id===name);
  async function exportCode(example=false){id(example?'backup-practice':'backup-create').click();await settle();}
  function acknowledge(){id('backup-code-check').value='WXYZ 4567';id('backup-code-check').emit('input');id('backup-code-kept').checked=true;id('backup-code-kept').emit('change');}
  async function selectFile(file=new File([ENCRYPTED],'private-name.eaa-backup',{type:'application/octet-stream'})){
    if(!['backup-import','backup-unlock'].some(name=>id(name)&&!id(name).hidden))id('backup-restore').click();
    id('backup-file').click();
    if(!overrides.native){const input=id('backup-file-input');input.files=file?[file]:[];input.value='PRIVATE-FILE-PATH';input.emit('change');}
    await settle();
  }
  async function unlock(){id('backup-unlock-code').value=CODE;id('backup-unlock-code').emit('input');id('backup-open').click();await settle();}
  return {view,id,document,container,text:()=>container.textContent,prepares,inspections,previews,commits,discards,seals,opens,published,remembered,nativeSaves,nativeOpens,downloads,urls,revoked,timers,exportCode,acknowledge,selectFile,unlock,closed:()=>closed};
}

test('Saved example-history export is a separate scope and never describes itself as a RAM-only practice',async()=>{
 const p=page({mode:'history',native:true,prepare:async args=>{assert.equal(args.example,false);return{text:PLAIN,summary:historySummary};}});
 assert.equal(p.id('backup-practice').hidden,true);await p.exportCode();assert.equal(p.id('backup-export').hidden,false);
 assert.match(p.id('backup-export-summary').textContent,/7 gespeicherte Beispieltage/);assert.match(p.id('backup-export-summary').textContent,/Keine Verträge, Fotos oder Zugangsschlüssel/);
 p.acknowledge();p.id('backup-save').click();await settle();await waitFor(()=>!p.id('backup-done').hidden);
 assert.match(p.id('backup-done-text').textContent,/gespeicherte erfundene Verbrauchstage/);assert.doesNotMatch(p.id('backup-done-text').textContent,/ausschließlich die Übung/);p.view.destroy();
});

test('An explicit history-export entry needs no second click but never saves or restores by itself',async()=>{
 const p=page({mode:'history',autoCreate:true,native:true,prepare:async()=>({text:PLAIN,summary:historySummary})});
 await settle();assert.equal(p.prepares.length,1);assert.deepEqual(p.prepares,[{example:false}]);
 assert.equal(p.id('backup-export').hidden,false);assert.equal(p.id('backup-choice').hidden,true);
 assert.equal(p.nativeSaves.length,0);assert.equal(p.seals.length,0);assert.equal(p.commits.length,0);
 assert.equal(p.id('backup-save').disabled,true);p.id('backup-cancel').click();await settle();
 assert.equal(p.prepares.length,1);assert.equal(p.id('backup-choice').hidden,false);assert.equal(p.id('backup-rescue-code').textContent,'');
 p.view.destroy();
});

test('A neutral recovery or household entrance never prepares data because autoCreate was supplied',async()=>{
 for(const overrides of [{autoCreate:true},{mode:'example',autoCreate:true},{mode:'history',autoCreate:true,restoreOnly:true}]){
  const p=page(overrides);await settle();assert.equal(p.prepares.length,0);assert.equal(p.seals.length,0);assert.equal(p.commits.length,0);
  assert.equal(p.id(overrides.restoreOnly?'backup-import':'backup-choice').hidden,false);p.view.destroy();
 }
});

test('An empty saved history names its next step without creating data or trusting an error getter',async()=>{
 const p=page({mode:'history',autoCreate:true,native:true,prepare:async()=>{throw Object.assign(Error('PRIVATE-DETAIL'),{code:'history-backup-empty'});}});
 await settle();assert.equal(p.id('backup-choice').hidden,false);assert.equal(p.prepares.length,1);
 assert.match(p.id('backup-status').textContent,/Noch keine Verbrauchstage gespeichert.*Beispielhistorie auf diesem Gerät/);
 assert.equal(p.id('backup-rescue-code').textContent,'');assert.equal(p.nativeSaves.length,0);assert.equal(p.seals.length,0);assert.equal(p.commits.length,0);assert.doesNotMatch(p.text(),/PRIVATE-DETAIL/);p.view.destroy();
 let getters=0;const failure=Object.defineProperty(Error('PRIVATE-DETAIL'),'code',{get(){getters++;return 'history-backup-empty';}});
 const q=page({mode:'history',autoCreate:true,prepare:async()=>{throw failure;}});await settle();
 assert.equal(getters,0);assert.match(q.id('backup-status').textContent,/konnte nicht vorbereitet/);assert.doesNotMatch(q.id('backup-status').textContent,/Noch keine Verbrauchstage|PRIVATE-DETAIL/);assert.equal(q.prepares.length,1);assert.equal(q.commits.length,0);q.view.destroy();
});

test('The main backup choice keeps optional inspection and practice behind one closed disclosure',()=>{
 const p=page();assert.equal(p.id('backup-more').tag,'details');assert.notEqual(p.id('backup-more').open,true);
 assert.equal(p.id('backup-verify').parent.parent,p.id('backup-more'));assert.equal(p.id('backup-practice').parent.parent,p.id('backup-more'));
 assert.notEqual(p.id('backup-create').parent.parent,p.id('backup-more'));assert.notEqual(p.id('backup-restore').parent.parent,p.id('backup-more'));
 assert.equal(p.id('backup-restore').textContent,'Gerät wechseln');p.view.destroy();
});

test('A cancelled or failed native file choice offers one retry without decrypting or carrying confirmation',async()=>{
 let attempts=0;const p=page({native:true,fileOpen:async()=>{attempts++;if(attempts===1)return null;if(attempts===2)throw Error('PRIVATE-PICKER-DETAIL');return ENCRYPTED;}});
 await p.selectFile();assert.equal(p.id('backup-import').hidden,false);assert.match(p.id('backup-status').textContent,/Keine Datei ausgewählt.*Sicherungsdatei auswählen/);
 assert.equal(p.document.activeElement,p.id('backup-file'));assert.equal(p.opens.length,0);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);
 p.id('backup-file').click();await settle();assert.match(p.id('backup-status').textContent,/nicht gelesen.*erneut/);assert.doesNotMatch(p.text(),/PRIVATE-PICKER/);
 p.id('backup-file').click();await settle();assert.equal(p.id('backup-unlock').hidden,false);assert.equal(p.id('backup-unlock-code').value,'');
 assert.equal(p.id('backup-confirm').checked,false);assert.equal(p.commits.length,0);p.view.destroy();
});

test('Browser picker cancellation explains the next step and stale cancel cannot erase an accepted selection',async()=>{
 const p=page();p.id('backup-restore').click();p.id('backup-file').click();p.id('backup-file-input').emit('cancel');
 assert.match(p.id('backup-status').textContent,/Keine Datei ausgewählt.*Sicherungsdatei auswählen/);assert.equal(p.document.activeElement,p.id('backup-file'));
 await p.selectFile();assert.equal(p.id('backup-unlock').hidden,false);const status=p.id('backup-status').textContent;
 p.id('backup-file-input').emit('cancel');assert.equal(p.id('backup-unlock').hidden,false);assert.equal(p.id('backup-status').textContent,status);
 assert.equal(p.opens.length,0);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);p.view.destroy();
});

test('A malformed code explains the required format and retry never bypasses confirmation',async()=>{
 let attempts=0;const p=page({open:async()=>{if(++attempts===1)throw Error('PRIVATE-CRYPTO-DETAIL');return PLAIN;}});await p.selectFile();
 p.id('backup-unlock-code').value='1234';p.id('backup-unlock-code').emit('input');assert.equal(p.id('backup-open').disabled,true);
 assert.match(p.id('backup-unlock-hint').textContent,/neun Gruppen mit je vier Zeichen/);assert.equal(p.id('backup-unlock-code').getAttribute('aria-describedby'),'backup-unlock-hint');
 await p.unlock();assert.match(p.id('backup-status').textContent,/nicht geöffnet.*erneut ein/);assert.equal(p.id('backup-unlock-code').value,'');assert.equal(p.commits.length,0);
 await p.unlock();assert.equal(p.id('backup-review').hidden,false);assert.equal(p.id('backup-confirm').checked,false);assert.equal(p.id('backup-commit').disabled,true);
 p.id('backup-commit').click();assert.equal(p.commits.length,0);p.view.destroy();
});

test('A failed unlock stays beside the focused code field through repaint and clears only for input or a new operation',async()=>{
 for(const restoreOnly of [false,true]){
  let attempts=0;const p=page({restoreOnly,native:true,open:async()=>{if(++attempts===1)throw Error('PRIVATE-CRYPTO-DETAIL');return PLAIN;}});
  await p.selectFile();await p.unlock();
  const field=p.id('backup-unlock-code'),hint=p.id('backup-unlock-hint');
  assert.equal(p.document.activeElement,field);assert.equal(field.value,'');assert.equal(p.id('backup-unlock').hidden,false);
  assert.equal(hint.parent,field.parent);assert.equal(hint.textContent,'Öffnen nicht möglich. Prüfe Datei und Rettungscode.');
  assert.match(p.id('backup-status').textContent,/nicht geöffnet.*erneut ein.*nicht verändert/);
  assert.equal(field.getAttribute('aria-invalid'),'true');assert.equal(field.getAttribute('aria-errormessage'),hint.id);
  assert.equal(field.getAttribute('aria-describedby'),hint.id);assert.equal(hint.getAttribute('aria-live'),'polite');
  const message=hint.textContent;p.id('backup-show-code').checked=true;p.id('backup-show-code').emit('change');
  assert.equal(hint.textContent,message);assert.equal(field.getAttribute('aria-invalid'),'true');assert.equal(p.commits.length,0);assert.equal(p.previews.length,0);
  field.value='0123';field.emit('input');assert.equal(field.getAttribute('aria-invalid'),null);assert.equal(field.getAttribute('aria-errormessage'),null);
  assert.equal(p.id('backup-status').textContent,'');assert.match(hint.textContent,/neun Gruppen/);await p.unlock();assert.equal(p.id('backup-review').hidden,false);
  assert.equal(field.getAttribute('aria-invalid'),null);assert.equal(p.id('backup-confirm').checked,false);assert.equal(p.commits.length,0);
  assert.doesNotMatch(p.text(),/PRIVATE-/);p.view.destroy();
 }
});

test('Photo compatibility failure is visible beside a valid code without calling that code invalid or retaining the error for another file',async()=>{
 const p=page({restoreOnly:true,native:true,preview:async()=>{throw Object.assign(Error('PRIVATE-NATIVE-DETAIL'),{code:'backup-photos-unavailable'});}});
 await p.selectFile();await p.unlock();
 const field=p.id('backup-unlock-code'),hint=p.id('backup-unlock-hint');
 assert.equal(hint.textContent,'Zählerfotos benötigen eine aktuelle Android-App.');assert.equal(hint.parent,field.parent);
 assert.match(p.id('backup-status').textContent,/Diese Sicherung enthält Zählerfotos.*Android-Version.*nicht verändert/);
 assert.equal(field.getAttribute('aria-invalid'),'false');assert.equal(field.getAttribute('aria-errormessage'),null);assert.equal(p.document.activeElement,field);
 const message=hint.textContent;p.id('backup-show-code').emit('change');assert.equal(hint.textContent,message);assert.equal(p.commits.length,0);
 p.id('backup-other-file').click();await p.selectFile();assert.equal(field.getAttribute('aria-invalid'),null);
 assert.match(hint.textContent,/Gib den Rettungscode/);assert.doesNotMatch(hint.textContent,/Zählerfotos/);assert.doesNotMatch(p.text(),/PRIVATE-/);p.view.destroy();
});

test('Cancelling a failed unlock and a destroyed delayed failure cannot carry field errors into another restore',async()=>{
 const p=page({open:async()=>{throw Error('PRIVATE-CRYPTO-DETAIL');}});await p.selectFile();await p.unlock();
 assert.equal(p.id('backup-unlock-code').getAttribute('aria-invalid'),'true');p.id('backup-back').click();assert.equal(p.closed(),1);
 const q=page();await q.selectFile();assert.equal(q.id('backup-unlock-code').getAttribute('aria-invalid'),null);assert.match(q.id('backup-unlock-hint').textContent,/Gib den Rettungscode/);q.view.destroy();
 const delayed=deferred(),r=page({open:()=>delayed.promise});await r.selectFile();await r.unlock();r.view.destroy();delayed.reject(Error('PRIVATE-LATE-FAILURE'));await settle();
 assert.equal(r.text(),'');assert.equal(r.previews.length,0);assert.equal(r.commits.length,0);
});

test('Closing during encryption aborts the export, clears the code and ignores its later result',async()=>{
 const pending=deferred(),p=page({native:true,mode:'history',autoCreate:true,prepare:async()=>({text:PLAIN,summary:historySummary}),seal:()=>pending.promise});
 await settle();p.acknowledge();p.id('backup-save').click();await settle();assert.equal(p.seals.length,1);
 p.view.destroy();assert.equal(p.seals[0].signal.aborted,true);assert.equal(p.text(),'');pending.resolve(ENCRYPTED);await settle();
 assert.equal(p.nativeSaves.length,0);assert.equal(p.published.length,0);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);
 const q=page({mode:'history',native:true});assert.equal(q.prepares.length,0);assert.equal(q.id('backup-rescue-code').textContent,'');assert.equal(q.id('backup-code-check').value,'');assert.equal(q.id('backup-code-kept').checked,false);q.view.destroy();
});

test('Welcome recovery distinguishes durable example-history consent and finishes without a household storage choice',async()=>{
 const p=page({restoreOnly:true,native:true,remember:async()=>assert.fail('History never remembers a household'),
  preview:async()=>({id:TOKEN,summary:{...historySummary,paused:true,alreadyPresent:false}}),
  commit:async()=>({kind:'consumption-history',example:true,remembered:true,restored:true,imported:7,skipped:0,total:7,expired:0,alreadyPresent:false,paused:true})});
 await p.selectFile();await p.unlock();assert.match(p.id('backup-review-summary').textContent,/Tägliche Aktualisierung auf neuem Gerät ausgeschaltet/);
 assert.equal(p.id('backup-commit').disabled,true);assert.match(p.id('backup-replace-note').textContent,/Haushaltsdaten bleiben unverändert/);
 p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
 assert.equal(p.id('backup-storage').hidden,true);assert.match(p.id('backup-done-title').textContent,/Verbrauchstage übernommen/);
 assert.match(p.id('backup-done-text').textContent,/verschlüsselt/);assert.doesNotMatch(p.id('backup-done-text').textContent,/nur für diese Sitzung|Übung/);
 assert.equal(p.id('backup-back').textContent,'Verbrauchstage ansehen');assert.equal(p.remembered.length,0);p.view.destroy();
});

test('Expired history preview has no confirmable import and an idempotent active target keeps its local setting',async()=>{
 const empty=page({restoreOnly:true,native:true,preview:async()=>({id:TOKEN,summary:{...historySummary,dayCount:0,expiredDays:7,paused:true,alreadyPresent:false}})});
 await empty.selectFile();await empty.unlock();assert.match(empty.id('backup-replace-note').textContent,/Keine aktuellen Verbrauchstage zum Übernehmen/);
 assert.equal(empty.id('backup-confirm').disabled,true);empty.id('backup-confirm').checked=true;empty.id('backup-confirm').emit('change');assert.equal(empty.id('backup-commit').disabled,true);assert.equal(empty.commits.length,0);empty.view.destroy();
 const p=page({restoreOnly:true,native:true,preview:async()=>({id:TOKEN,summary:{...historySummary,paused:false,alreadyPresent:true}}),
  commit:async()=>({kind:'consumption-history',example:true,remembered:true,restored:true,imported:0,skipped:7,total:7,expired:0,alreadyPresent:true,paused:false})});
 await p.selectFile();await p.unlock();assert.match(p.id('backup-review-summary').textContent,/bleibt unverändert/);p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
 assert.match(p.id('backup-done-title').textContent,/bereits vorhanden/);assert.match(p.id('backup-done-text').textContent,/bleibt unverändert/);assert.doesNotMatch(p.id('backup-done-text').textContent,/ist ausgeschaltet/);p.view.destroy();
});

test('Creation requires code transcription and separate-storage acknowledgement before encrypted download',async()=>{
  const p=page();assert.equal(p.prepares.length,0);await p.exportCode();
  assert.equal(p.id('backup-export').hidden,false);assert.equal(p.id('backup-rescue-code').textContent,CODE);assert.equal(p.id('backup-save').disabled,true);
  assert.doesNotMatch(p.text(),/PRIVATE-SYNTHETIC|private-name/);assert.match(p.text(),/2 ältere Verbrauchstage/);
  p.id('backup-code-check').value='wrong';p.id('backup-code-kept').checked=true;p.id('backup-code-kept').emit('change');assert.equal(p.id('backup-save').disabled,true);
  p.acknowledge();p.id('backup-save').click();p.id('backup-save').click();await settle();
  await waitFor(()=>!p.id('backup-done').hidden);
  assert.equal(p.seals.length,1);assert.equal(p.seals[0].text,PLAIN);assert.equal(p.downloads.length,1);
  assert.equal(p.downloads[0].name,'Energie-Agent-Austria-Sicherung.eaa-backup');
  const blob=[...p.urls.values()][0];assert.equal(await blob.text(),ENCRYPTED);
  assert.match(p.id('backup-done-title').textContent,/Download angefordert/);assert.match(p.id('backup-done-text').textContent,/nicht feststellen/);
  assert.equal(p.id('backup-rescue-code').textContent,'');assert.equal(p.id('backup-code-check').value,'');
  assert.equal(p.commits.length,0);p.view.destroy();assert.equal(p.urls.size,0);assert.equal(p.timers.size,0);
});

test('Wrong rescue code or damaged ciphertext never reaches preview or mutates a profile',async()=>{
  const p=page({open:async()=>{throw Error('PRIVATE-CRYPTO-DETAIL');}});await p.selectFile();
  assert.equal(p.id('backup-file-input').value,'');assert.equal(p.opens.length,0);
  p.id('backup-unlock-code').value='AAAA '.repeat(9).trim();p.id('backup-unlock-code').emit('input');p.id('backup-open').click();await settle();
  assert.equal(p.opens.length,0);assert.equal(p.previews.length,0);assert.equal(p.id('backup-unlock-code').value,'');
  await p.unlock();assert.equal(p.opens.length,1);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);
  assert.equal(p.id('backup-unlock').hidden,false);assert.doesNotMatch(p.text(),/PRIVATE-/);assert.equal(p.id('backup-show-code').checked,false);p.view.destroy();
});

test('Restore previews masked data and expiry, then requires explicit replacement confirmation',async()=>{
  const p=page();await p.selectFile();await p.unlock();
  assert.equal(p.id('backup-review').hidden,false);assert.equal(p.commits.length,0);assert.equal(p.id('backup-commit').disabled,true);
  assert.match(p.id('backup-replace-note').textContent,/gespeicherte Übersicht.*ersetzt/);assert.match(p.id('backup-review-summary').textContent,/AT…67890/);
  assert.doesNotMatch(p.text(),/PRIVATE-SYNTHETIC-PROFILE/);assert.equal(p.id('backup-unlock-code').value,'');
  p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();p.id('backup-commit').click();await settle();
  assert.equal(p.commits.length,1);assert.equal(p.commits[0].id,TOKEN);assert.equal(p.commits[0].confirmed,true);assert.ok(p.commits[0].signal);
  assert.equal(p.published.length,1);assert.match(p.id('backup-done-title').textContent,/abgeschlossen/);assert.equal(p.id('backup-test-restore').hidden,true);p.view.destroy();
});

test('Example export/import is explicitly marked and never claims a personal restore',async()=>{
  const p=page({preview:async()=>({id:TOKEN,summary:{...baseSummary,example:true}})});
  await p.exportCode(true);assert.deepEqual(p.prepares,[{example:true}]);assert.match(p.id('backup-export-summary').textContent,/Erfundene/);
  p.id('backup-back').click();assert.equal(p.closed(),1);
  const q=page({mode:'example'});await q.selectFile();await q.unlock();
  assert.match(q.id('backup-replace-note').textContent,/eigenen Daten bleiben unverändert/);
  q.id('backup-confirm').checked=true;q.id('backup-confirm').emit('change');q.id('backup-commit').click();await settle();
  assert.match(q.id('backup-done-title').textContent,/Übung gelungen/);assert.match(q.id('backup-done-text').textContent,/eigenen Daten wurden nicht verändert/);q.view.destroy();
});

test('An example-only view rejects a real preview and discards its pending token',async()=>{
  const p=page({mode:'example',preview:async()=>({id:TOKEN,summary:{...baseSummary,example:false}})});await p.selectFile();await p.unlock();
  assert.equal(p.commits.length,0);assert.equal(p.id('backup-review').hidden,true);assert.deepEqual(p.discards,[TOKEN]);p.view.destroy();
});

test('A recovery-only entrance starts at file selection and never creates an empty profile backup',async()=>{
  const p=page({restoreOnly:true});assert.equal(p.id('backup-import').hidden,false);
  assert.equal(p.id('backup-create').hidden,true);assert.equal(p.id('backup-practice').hidden,true);
  p.id('backup-cancel').click();p.id('backup-create').click();p.id('backup-practice').click();await settle();
  assert.equal(p.prepares.length,0);assert.equal(p.seals.length,0);p.view.destroy();
});

test('The restored practice reports the consumption actually calculated from that example file',async()=>{
  const p=page({mode:'example',commit:async()=>({example:true,remembered:false,restored:true,dayCount:7,practice:{date:'2026-12-03',totalKwh:7.56,receivedIntervals:96,expectedIntervals:96}})});
  await p.selectFile();await p.unlock();p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.match(p.id('backup-done-text').textContent,/7 Verbrauchstage/);assert.match(p.id('backup-done-text').textContent,/3\. Dezember 2026, 7,56 kWh/);
  assert.match(p.id('backup-done-text').textContent,/96 von 96 Viertelstunden/);assert.match(p.id('backup-done-text').textContent,/nicht gespeichert/);p.view.destroy();
});

test('Cancelling preparation and late preview replies release secrets without state changes',async()=>{
  const generated=deferred();const p=page({createCode:()=>generated.promise});await p.exportCode();
  p.id('backup-cancel').click();generated.resolve(CODE);await settle();
  assert.equal(p.id('backup-choice').hidden,false);assert.equal(p.id('backup-rescue-code').textContent,'');assert.equal(p.downloads.length,0);p.view.destroy();
  const late=deferred();const q=page({preview:()=>late.promise});await q.selectFile();await q.unlock();
  assert.equal(q.id('backup-working').hidden,false);q.id('backup-cancel').click();late.resolve({id:TOKEN,summary:baseSummary});await settle();
  assert.deepEqual(q.discards,[TOKEN]);assert.equal(q.id('backup-choice').hidden,false);assert.equal(q.commits.length,0);assert.equal(q.id('backup-unlock-code').value,'');q.view.destroy();
});

test('Destroy aborts file/decrypt work and discards a late preview; accepted commits are not falsely rolled back',async()=>{
  const delayed=deferred();const p=page({native:true,fileOpen:()=>delayed.promise});await p.selectFile();p.view.destroy();
  assert.equal(p.nativeOpens[0].signal.aborted,true);delayed.resolve(ENCRYPTED);await settle();assert.equal(p.opens.length,0);assert.equal(p.text(),'');
  const decrypting=deferred();const decryptView=page({open:()=>decrypting.promise});await decryptView.selectFile();await decryptView.unlock();decryptView.view.destroy();
  assert.equal(decryptView.opens[0].signal.aborted,true);decrypting.resolve(PLAIN);await settle();assert.equal(decryptView.previews.length,0);assert.equal(decryptView.text(),'');
  const committed=deferred();const q=page({commit:()=>committed.promise});await q.selectFile();await q.unlock();q.id('backup-confirm').checked=true;q.id('backup-confirm').emit('change');q.id('backup-commit').click();await settle();
  assert.equal(q.id('backup-back').disabled,true);assert.equal(q.id('backup-cancel').disabled,true);
  q.view.destroy();assert.equal(q.commits[0].signal.aborted,true);committed.resolve({remembered:true});await settle();assert.equal(q.published.length,0);assert.equal(q.text(),'');
});

test('File errors, oversize and hostile summaries cannot display raw data or reach commit',async()=>{
  const p=page();await p.selectFile({size:6*1024*1024,name:'PRIVATE.eaa-backup',text(){assert.fail('Oversize read');}});
  assert.equal(p.opens.length,0);assert.match(p.id('backup-status').textContent,/5 MiB/);assert.doesNotMatch(p.text(),/PRIVATE/);p.view.destroy();
  const q=page({preview:async()=>({id:TOKEN,summary:{...baseSummary,meterLabel:'<img onerror=attack()>'}})});await q.selectFile();await q.unlock();
  assert.equal(q.id('backup-review').hidden,true);assert.equal(q.commits.length,0);assert.deepEqual(q.discards,[TOKEN]);assert.doesNotMatch(q.text(),/onerror|attack/);q.view.destroy();
});

test('A selected browser file stays attached through reading and only that read clears its selection',async()=>{
  const pending=deferred(),p=page();let read=false;
  await p.selectFile({size:30,name:'sample.eaa-backup',text(){read=true;assert.equal(p.id('backup-file-input').value,'PRIVATE-FILE-PATH');return pending.promise;}});
  assert.equal(read,true);assert.equal(p.id('backup-file-input').value,'PRIVATE-FILE-PATH');
  p.id('backup-file-input').emit('change');assert.equal(p.id('backup-file-input').value,'PRIVATE-FILE-PATH');
  pending.resolve(ENCRYPTED);await settle();assert.equal(p.id('backup-file-input').value,'');assert.equal(p.id('backup-unlock').hidden,false);p.view.destroy();
  const late=deferred(),q=page();await q.selectFile({size:30,name:'old.eaa-backup',text:()=>late.promise});
  q.id('backup-cancel').click();q.id('backup-restore').click();
  const newer=deferred();await q.selectFile({size:30,name:'new.eaa-backup',text:()=>newer.promise});
  late.resolve(ENCRYPTED);await settle();assert.equal(q.id('backup-file-input').value,'PRIVATE-FILE-PATH');
  newer.resolve(ENCRYPTED);await settle();assert.equal(q.id('backup-file-input').value,'');assert.equal(q.id('backup-unlock').hidden,false);q.view.destroy();
});

test('Native cancellation and failed saves cannot claim a saved file and remain retryable',async()=>{
  let attempts=0;const p=page({native:true,fileSave:async()=>++attempts===1?{cancelled:true}:attempts===2?{}:{saved:true}});
  await p.exportCode();p.acknowledge();p.id('backup-save').click();await settle();assert.equal(p.id('backup-export').hidden,false);assert.match(p.id('backup-status').textContent,/abgebrochen/);
  p.id('backup-save').click();await settle();assert.match(p.id('backup-status').textContent,/nicht bestätigt/);assert.equal(p.id('backup-export').hidden,false);
  p.id('backup-save').click();await waitFor(()=>!p.id('backup-done').hidden);assert.equal(p.nativeSaves.length,3);assert.equal(p.nativeSaves[0].text,ENCRYPTED);assert.match(p.id('backup-done-title').textContent,/gespeichert/);p.view.destroy();
});

test('A failed replacement never publishes success, while session-only success explains persistence',async()=>{
  const p=page({commit:async()=>{throw Error('PRIVATE-COMMIT-DETAIL');}});await p.selectFile();await p.unlock();p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.equal(p.published.length,0);assert.match(p.id('backup-status').textContent,/nicht bestätigt/);assert.doesNotMatch(p.text(),/PRIVATE-COMMIT/);assert.deepEqual(p.discards,[TOKEN]);p.view.destroy();
  const q=page({commit:async()=>({remembered:false})});await q.selectFile();await q.unlock();q.id('backup-confirm').checked=true;q.id('backup-confirm').emit('change');q.id('backup-commit').click();await settle();
  assert.match(q.id('backup-done-text').textContent,/nur in dieser Sitzung/);q.view.destroy();
});

test('A genuine encrypted example backup moves through two independent UI instances with fresh cryptographic modules',async()=>{
  const first=page({realCrypto:true,mode:'example'});await first.exportCode();
  await waitFor(()=>first.id('backup-export').hidden===false);
  const recovery=first.id('backup-rescue-code').textContent;
  assert.match(recovery,/^[0-9A-HJKMNP-TV-Z]{4}(?: [0-9A-HJKMNP-TV-Z]{4}){8}$/);
  first.id('backup-code-check').value=recovery.split(' ').slice(-2).join(' ');first.id('backup-code-check').emit('input');
  first.id('backup-code-kept').checked=true;first.id('backup-code-kept').emit('change');first.id('backup-save').click();
  await waitFor(()=>first.downloads.length===1&&first.id('backup-done').hidden===false);
  const encrypted=await [...first.urls.values()][0].text();
  assert.match(encrypted,/^EAA-BACKUP-1:/);assert.ok(!encrypted.includes(PLAIN)&&!encrypted.includes(recovery.replace(/ /g,'')));
  first.view.destroy();assert.equal(first.text(),'');assert.equal(first.urls.size,0);
  const second=page({realCrypto:true,mode:'example'});
  await second.selectFile(new File([encrypted],'device-change.eaa-backup'));
  second.id('backup-unlock-code').value=recovery;second.id('backup-unlock-code').emit('input');second.id('backup-open').click();
  await waitFor(()=>second.id('backup-review').hidden===false);
  assert.deepEqual(second.previews,[PLAIN]);assert.equal(second.commits.length,0);
  second.id('backup-confirm').checked=true;second.id('backup-confirm').emit('change');second.id('backup-commit').click();await settle();
  assert.equal(second.commits.length,1);assert.match(second.id('backup-done-title').textContent,/Übung gelungen/);
  assert.equal(second.id('backup-unlock-code').value,'');second.view.destroy();
});

test('Read-back reselects the saved file, verifies its digest and code, and never creates a restore preview',async()=>{
  const p=page();await p.exportCode();p.acknowledge();p.id('backup-save').click();await waitFor(()=>!p.id('backup-done').hidden);
  assert.match(p.id('backup-test-restore').textContent,/Sicherung prüfen/);p.id('backup-test-restore').click();
  assert.match(p.id('backup-status').textContent,/weder geöffnet noch verändert/);
  await p.selectFile();assert.equal(p.id('backup-unlock-code').value,'');await p.unlock();await waitFor(()=>!p.id('backup-done').hidden);
  assert.match(p.id('backup-done-title').textContent,/erfolgreich geprüft/);assert.match(p.id('backup-done-text').textContent,/stimmt mit der soeben erstellten Sicherung überein/);
  assert.match(p.id('backup-done-summary').textContent,/7 Verbrauchstage/);assert.equal(p.inspections.length,1);assert.equal(p.inspections[0].text,PLAIN);
  assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);assert.equal(p.published.length,0);assert.equal(p.id('backup-unlock-code').value,'');
  assert.equal(p.id('backup-review').hidden,true);assert.equal(p.id('backup-storage').hidden,true);p.view.destroy();
});

test('A different valid selected file is reported honestly and cannot confirm the just-exported file',async()=>{
  const p=page({native:true,fileOpen:async()=>ENCRYPTED+'-OTHER'});await p.exportCode();p.acknowledge();p.id('backup-save').click();await waitFor(()=>!p.id('backup-done').hidden);
  p.id('backup-test-restore').click();await p.selectFile();await p.unlock();await waitFor(()=>!p.id('backup-done').hidden);
  assert.match(p.id('backup-done-title').textContent,/Andere Sicherungsdatei geprüft/);assert.match(p.id('backup-done-text').textContent,/soeben erstellte Datei wurde damit noch nicht geprüft/);
  assert.equal(p.nativeOpens.length,1);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);p.view.destroy();
});

test('An own file can be inspected in the demo without becoming a restore or a storage choice',async()=>{
  const p=page({mode:'example',remember:async()=>assert.fail('Demo must not persist')});p.id('backup-verify').click();await p.selectFile();await p.unlock();
  assert.equal(p.id('backup-done').hidden,false);assert.match(p.id('backup-done-text').textContent,/Ein Vergleich.*nicht verfügbar/);
  assert.match(p.id('backup-done-summary').textContent,/Deine lokale Übersicht/);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);
  assert.equal(p.id('backup-storage').hidden,true);assert.equal(p.remembered.length,0);assert.equal(p.published.length,0);p.view.destroy();
});

test('Wrong code, damaged contents and cancellation of inspection cannot show success or restore controls',async()=>{
  for(const overrides of [{validateCode:async()=>false},{open:async()=>{throw Error('damaged');}},{inspect:async()=>{throw Error('invalid model');}},{inspect:async()=>({summary:{...baseSummary,meterLabel:'<private>'}})}]){
    const p=page(overrides);p.id('backup-verify').click();await p.selectFile();await p.unlock();
    assert.equal(p.id('backup-done').hidden,true);assert.equal(p.id('backup-review').hidden,true);assert.equal(p.id('backup-unlock').hidden,false);
    assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);assert.doesNotMatch(p.text(),/private|invalid model/);p.view.destroy();
  }
  const delayed=deferred(),p=page({inspect:()=>delayed.promise});p.id('backup-verify').click();await p.selectFile();await p.unlock();
  p.id('backup-cancel').click();delayed.resolve({summary:baseSummary});await settle();
  assert.equal(p.id('backup-choice').hidden,false);assert.equal(p.id('backup-done').hidden,true);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);assert.equal(p.published.length,0);p.view.destroy();
});

test('A changed-file retry stays read-only and a later deliberate restore still requires confirmation',async()=>{
  const p=page();p.id('backup-verify').click();await p.selectFile();p.id('backup-other-file').click();await p.selectFile();await p.unlock();
  assert.equal(p.inspections.length,1);assert.equal(p.previews.length,0);assert.equal(p.commits.length,0);
  p.id('backup-again').click();await p.selectFile();await p.unlock();assert.equal(p.previews.length,1);assert.equal(p.id('backup-review').hidden,false);assert.equal(p.commits.length,0);p.view.destroy();
});

test('A restored session offers storage only after the single confirmed commit and honors either choice',async()=>{
  for(const persist of [false,true]){
    const p=page({commit:async()=>({remembered:false,dayCount:6}),remember:async()=>({remembered:true,storageStatus:'saved'})});
    await p.selectFile();await p.unlock();assert.equal(p.remembered.length,0);assert.equal(p.id('backup-storage').hidden,true);
    p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
    assert.equal(p.id('backup-storage').hidden,false);assert.equal(p.remembered.length,0);assert.equal(p.commits.length,1);assert.equal(p.published.length,1);
    p.id(persist?'backup-remember':'backup-session-only').click();await settle();
    assert.equal(p.id('backup-done').hidden,false);assert.match(p.id('backup-done-text').textContent,/6 Verbrauchstagen/);assert.equal(p.remembered.length,persist?1:0);
    assert.match(p.id('backup-done-text').textContent,persist?/sind auf diesem Gerät gespeichert/:/Nur für diese Sitzung.*nicht dauerhaft gespeichert/);
    assert.equal(p.commits.length,1);assert.equal(p.published.length,1);p.view.destroy();
  }
});

test('Storage failures and late replies cannot invent persistence or repeat the restore transaction',async()=>{
  const delayed=deferred(),p=page({commit:async()=>({remembered:false}),remember:()=>delayed.promise});await p.selectFile();await p.unlock();
  p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();p.id('backup-remember').click();p.id('backup-remember').click();await settle();
  assert.equal(p.remembered.length,1);assert.equal(p.id('backup-back').disabled,true);assert.equal(p.id('backup-session-only').disabled,true);
  delayed.resolve({remembered:false,storageStatus:'unavailable'});await settle();assert.equal(p.id('backup-storage').hidden,false);assert.match(p.id('backup-status').textContent,/nicht bestätigt/);
  p.id('backup-session-only').click();assert.match(p.id('backup-done-text').textContent,/weiterhin unbestätigt/);assert.doesNotMatch(p.id('backup-done-text').textContent,/nicht dauerhaft gespeichert/);assert.equal(p.commits.length,1);p.view.destroy();
  const late=deferred(),q=page({commit:async()=>({remembered:false}),remember:()=>late.promise});await q.selectFile();await q.unlock();
  q.id('backup-confirm').checked=true;q.id('backup-confirm').emit('change');q.id('backup-commit').click();await settle();q.id('backup-remember').click();await settle();q.view.destroy();
  assert.equal(q.remembered[0].signal.aborted,true);assert.equal(q.remembered[0].isActive(),false);late.resolve({remembered:true});await settle();assert.equal(q.text(),'');assert.equal(q.commits.length,1);
});

test('Completion reports the retained day count and the actual scope of empty setup files',async()=>{
  const p=page({commit:async()=>({remembered:true,dayCount:6,expiredDays:3})});await p.selectFile();await p.unlock();
  p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.match(p.id('backup-done-text').textContent,/6 Verbrauchstagen/);assert.match(p.id('backup-done-text').textContent,/3 ältere Verbrauchstage/);p.view.destroy();
  const q=page({mode:'invoice-setup',preview:async()=>({id:TOKEN,summary:{...baseSummary,kind:'invoice-setup',dayCount:0,expiredDays:0,meterLabel:null,hasContract:false}})});
  await q.selectFile();await q.unlock();assert.match(q.id('backup-review-summary').textContent,/Keine Anschlussangaben enthalten/);
  q.id('backup-confirm').checked=true;q.id('backup-confirm').emit('change');q.id('backup-commit').click();await settle();
  assert.match(q.id('backup-done-text').textContent,/keine Anschlussangaben und keine Verbrauchstage/);assert.match(q.id('backup-done-text').textContent,/auf diesem Gerät gespeichert/);q.view.destroy();
});

test('Photo backups show encrypted scope and require consent before durable append restoration',async()=>{
  const photoSummary={...baseSummary,photoCount:2,hasPhotoArchive:true};
  const p=page({prepare:async()=>({text:PLAIN,summary:photoSummary}),preview:async()=>({id:TOKEN,summary:photoSummary}),
    commit:async()=>({remembered:false,photos:{imported:1,skipped:1,total:2}})});
  await p.exportCode();assert.match(p.id('backup-export-summary').textContent,/2 Zählerfotos enthalten/);
  assert.match(p.id('backup-export-summary').textContent,/gemeinsam in dieser verschlüsselten Sicherung/);
  p.id('backup-cancel').click();await p.selectFile();await p.unlock();
  assert.match(p.id('backup-replace-note').textContent,/Vorhandene Zählerfotos bleiben erhalten/);
  assert.match(p.id('backup-replace-note').textContent,/identische Fotos werden übersprungen/);
  assert.match(p.id('backup-replace-note').textContent,/auch wenn du die Übersicht nur für diese Sitzung nutzt/);
  assert.match(p.text(),/Die 2 enthaltenen Zählerfotos dürfen verschlüsselt auf diesem Gerät gespeichert werden/);
  p.id('backup-commit').click();assert.equal(p.commits.length,0);
  p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.equal(p.commits.length,1);assert.match(p.id('backup-done-text').textContent,/1 ergänzt, 1 bereits vorhanden/);
  assert.match(p.id('backup-done-text').textContent,/Fotos sind verschlüsselt auf diesem Gerät gespeichert/);
  assert.match(p.id('backup-done-text').textContent,/Haushaltsangaben bleiben nur in dieser Sitzung/);
  assert.equal(p.published.length,1);p.view.destroy();
});

test('Partial or unacknowledged photo restores stay visibly incomplete across the household storage choice',async()=>{
  const photoSummary={...baseSummary,photoCount:2,hasPhotoArchive:true};
  for(const result of [{photosPending:true},{},{photos:{imported:1,skipped:0,total:1}}]){
    const p=page({preview:async()=>({id:TOKEN,summary:photoSummary}),commit:async()=>({remembered:false,...result}),
      remember:async()=>({remembered:true,storageStatus:'saved'})});
    await p.selectFile();await p.unlock();p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
    assert.equal(p.id('backup-storage').hidden,false);
    assert.match(p.id('backup-storage-text').textContent,/Zählerfotos konnte noch nicht vollständig bestätigt/);
    assert.match(p.id('backup-storage-text').textContent,/Öffne dieselbe Sicherung erneut/);
    assert.match(p.id('backup-done-title').textContent,/Fotos noch prüfen/);
    assert.doesNotMatch(p.id('backup-done-title').textContent,/abgeschlossen/);
    p.id('backup-remember').click();await settle();
    assert.match(p.id('backup-done-text').textContent,/Zählerfotos konnte noch nicht vollständig bestätigt/);
    assert.match(p.id('backup-done-text').textContent,/Haushaltsangaben sind auf diesem Gerät gespeichert/);
    assert.doesNotMatch(p.id('backup-done-text').textContent,/Fotos sind verschlüsselt auf diesem Gerät gespeichert/);
    assert.equal(p.commits.length,1);p.view.destroy();
  }
});

test('Inconsistent photo summaries fail closed and unsupported photo restoration gives a safe useful next step',async()=>{
  for(const extra of [{photoCount:1},{hasPhotoArchive:true},{photoCount:1,hasPhotoArchive:false},
    {photoCount:21,hasPhotoArchive:true},{photoCount:-1,hasPhotoArchive:true},{photoCount:1.2,hasPhotoArchive:true},
    {photoCount:1,hasPhotoArchive:true,example:true},{photoCount:0,hasPhotoArchive:true,kind:'invoice-setup'}]){
    const p=page({preview:async()=>({id:TOKEN,summary:{...baseSummary,...extra}})});await p.selectFile();await p.unlock();
    assert.equal(p.id('backup-review').hidden,true);assert.equal(p.commits.length,0);assert.deepEqual(p.discards,[TOKEN]);p.view.destroy();
  }
  const q=page({preview:async()=>{throw Object.assign(Error('PRIVATE-NATIVE-DETAIL'),{code:'backup-photos-unavailable'});}});
  await q.selectFile();await q.unlock();assert.match(q.id('backup-status').textContent,/Diese Sicherung enthält Zählerfotos/);
  assert.match(q.id('backup-status').textContent,/Android-Version von Energie Agent Austria/);
  assert.doesNotMatch(q.text(),/PRIVATE-NATIVE-DETAIL/);assert.equal(q.commits.length,0);q.view.destroy();
});

test('The photo-capable UI accepts larger backups within 32 MiB while retaining tighter crypto and plaintext bounds',async()=>{
  let reads=0;const p=page({maxFileBytes:32*1024*1024});
  await p.selectFile({size:6*1024*1024,name:'photos.eaa-backup',text(){reads++;return ENCRYPTED;}});
  assert.equal(reads,1);assert.equal(p.id('backup-unlock').hidden,false);p.view.destroy();
  const q=page({maxFileBytes:64*1024*1024});
  await q.selectFile({size:32*1024*1024+1,name:'too-large.eaa-backup',text(){assert.fail('Oversize read');}});
  assert.match(q.id('backup-status').textContent,/32 MiB/);assert.equal(q.opens.length,0);q.view.destroy();
  const r=page({prepare:async()=>({text:'x'.repeat(1200001),summary:{...baseSummary,photoCount:1,hasPhotoArchive:true}})});
  await r.exportCode();assert.equal(r.id('backup-export').hidden,false);r.view.destroy();
  const s=page({prepare:async()=>({text:'x'.repeat(20*1024*1024+1),summary:baseSummary})});
  await s.exportCode();assert.equal(s.id('backup-export').hidden,true);assert.equal(s.seals.length,0);s.view.destroy();
});

test('Safe save errors distinguish encryption from file operations without displaying raw diagnostics',async()=>{
  const cases=[
    ['backup-unavailable',/auf diesem Gerät nicht verschlüsselt/],
    ['backup-invalid-code',/neuen Rettungscode/],
    ['backup-invalid-data',/nicht für die Verschlüsselung vorbereitet/],
    ['backup-busy',/Eine Verschlüsselung läuft bereits/]
  ];
  for(const [code,expected] of cases){
    const p=page({native:true,seal:async()=>{throw Object.assign(Error('PRIVATE-CRYPT-DETAIL'),{code});}});
    await p.exportCode();p.acknowledge();p.id('backup-save').click();await settle();
    assert.match(p.id('backup-status').textContent,expected);assert.doesNotMatch(p.text(),/PRIVATE-CRYPT-DETAIL/);
    assert.equal(p.nativeSaves.length,0);assert.equal(p.id('backup-export').hidden,false);p.view.destroy();
  }
  const q=page({native:true,fileSave:async()=>{throw Object.assign(Error('PRIVATE-FILE-DETAIL'),{code:'backup-file-unavailable'});}});
  await q.exportCode();q.acknowledge();q.id('backup-save').click();await settle();
  assert.match(q.id('backup-status').textContent,/verschlüsselte Datei konnte nicht sicher gespeichert/);
  assert.match(q.id('backup-status').textContent,/lokalen Ordner/);assert.match(q.id('backup-status').textContent,/unvollständige Sicherungsdatei/);
  assert.doesNotMatch(q.text(),/PRIVATE-FILE-DETAIL/);assert.equal(q.nativeSaves.length,1);q.view.destroy();
  for(const error of [Error('PRIVATE-UNKNOWN-DETAIL'),Object.assign(Error('PRIVATE-UNKNOWN-DETAIL'),{code:'PRIVATE-CODE'}),
    Object.defineProperty(Error('PRIVATE-UNKNOWN-DETAIL'),'code',{get(){assert.fail('Accessor must not be evaluated');}})]){
    const r=page({seal:async()=>{throw error;}});await r.exportCode();r.acknowledge();r.id('backup-save').click();await settle();
    assert.match(r.id('backup-status').textContent,/Das Speichern konnte nicht bestätigt werden/);
    assert.doesNotMatch(r.text(),/PRIVATE-/);assert.equal(r.downloads.length,0);r.view.destroy();
  }
});

test('Android plaintext admission happens before encryption and photo data are never silently omitted',async()=>{
  const p=page({native:true,fileLimits:{maxFileBytes:1024,maxPlaintextBytes:200},prepare:async()=>({text:'x'.repeat(201),summary:{...baseSummary,photoCount:1,hasPhotoArchive:true}})});
  await p.exportCode();assert.equal(p.seals.length,0);assert.equal(p.nativeSaves.length,0);
  assert.equal(p.id('backup-export').hidden,true);assert.match(p.id('backup-status').textContent,/größere Sicherungen im lokalen Browser am Computer/);
  assert.equal(p.commits.length,0);p.view.destroy();
});

test('Android resource refusal keeps the import screen reusable without exposing diagnostics',async()=>{
  let attempts=0;
  const p=page({native:true,fileOpen:async()=>{if(attempts++===0)throw Object.assign(Error('PRIVATE-MEMORY-DETAIL'),{code:'backup-resource-limit'});return ENCRYPTED;}});
  await p.selectFile();assert.match(p.id('backup-status').textContent,/größere Sicherungen im lokalen Browser am Computer/);
  assert.doesNotMatch(p.text(),/PRIVATE-MEMORY-DETAIL/);assert.equal(p.commits.length,0);
  p.id('backup-file').click();await settle();assert.equal(p.id('backup-unlock').hidden,false);p.view.destroy();
});

test('Minimal device transfer has three clear stages and keeps photo consent explicit',async()=>{
  const simple={...baseSummary,dayCount:0,expiredDays:0,hasContract:false,meterLabel:null,replacesExisting:false,photoCount:1,hasPhotoArchive:true};
  const p=page({restoreOnly:true,native:true,preview:async()=>({id:TOKEN,summary:simple}),
    commit:async()=>({remembered:false,restored:true,photos:{imported:1,skipped:0,total:1}}),remember:async()=>({remembered:true,storageStatus:'saved'})});
  assert.equal(p.id('backup-view').getAttribute('data-restore-only'),'true');
  assert.equal(p.id('backup-title').textContent,'Gerät wechseln');assert.match(p.id('backup-step').textContent,/1 von 3/);
  assert.equal(p.id('backup-help').open===true,false);assert.equal(p.id('backup-back').textContent,'Abbrechen');
  await p.selectFile();assert.match(p.id('backup-step').textContent,/2 von 3/);await p.unlock();
  assert.match(p.id('backup-step').textContent,/3 von 3/);assert.match(p.id('backup-review-summary').textContent,/1 Zählerfoto/);
  assert.doesNotMatch(p.id('backup-review-summary').textContent,/0 Verbrauchstage|Keine Vertragsangaben|Keine Zählerfotos/);
  assert.match(p.id('backup-confirm').parent.textContent,/dauerhaft verschlüsselt speichern/);assert.equal(p.commits.length,0);
  assert.equal(p.id('backup-commit').disabled,true);p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.equal(p.id('backup-storage').hidden,false);assert.equal(p.id('backup-back').textContent,'Später entscheiden');
  assert.match(p.id('backup-storage-text').textContent,/dauerhaft verschlüsselt gespeichert/);
  p.id('backup-session-only').click();assert.equal(p.id('backup-back').textContent,'Übersicht öffnen');
  assert.match(p.id('backup-back').className,/ed-primary/);assert.equal(p.id('backup-again').hidden,true);
  assert.match(p.id('backup-done-text').textContent,/Haushaltsangaben nur für diese Sitzung/);assert.ok(p.id('backup-done-text').textContent.length<280);
  assert.equal(p.commits.length,1);p.view.destroy();
});

test('Minimal transfer preserves partial-photo warning and permits a deliberate file retry',async()=>{
  const p=page({restoreOnly:true,native:true,preview:async()=>({id:TOKEN,summary:{...baseSummary,photoCount:1,hasPhotoArchive:true}}),
    commit:async()=>({remembered:false,restored:true,photosPending:true}),remember:async()=>({remembered:true,storageStatus:'saved'})});
  await p.selectFile();await p.unlock();p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.match(p.id('backup-storage-text').textContent,/Fotos noch prüfen/);p.id('backup-remember').click();await settle();
  assert.doesNotMatch(p.id('backup-done-title').textContent,/abgeschlossen/);assert.match(p.id('backup-done-text').textContent,/Fotos noch prüfen/);
  assert.equal(p.id('backup-again').hidden,false);p.id('backup-again').click();assert.equal(p.id('backup-import').hidden,false);
  assert.match(p.id('backup-step').textContent,/1 von 3/);assert.equal(p.commits.length,1);assert.equal(p.prepares.length,0);p.view.destroy();
});

test('A practice file in minimal device transfer finishes at the start page without a storage choice',async()=>{
  const p=page({restoreOnly:true,native:true,preview:async()=>({id:TOKEN,summary:{...baseSummary,example:true}}),
    commit:async()=>({example:true,remembered:false,restored:true,dayCount:7})});
  await p.selectFile();await p.unlock();assert.match(p.id('backup-review-summary').textContent,/nur zum Üben/);
  p.id('backup-confirm').checked=true;p.id('backup-confirm').emit('change');p.id('backup-commit').click();await settle();
  assert.equal(p.id('backup-storage').hidden,true);assert.equal(p.id('backup-back').textContent,'Zur Startseite');
  assert.match(p.id('backup-done-title').textContent,/Übung gelungen/);assert.equal(p.remembered.length,0);p.view.destroy();
});
