const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/modules/meter-documents-view.js'),'utf8');
const METER='AT0010001010012345678901234567890';
const jpeg=Uint8Array.from([255,216,255,1,255,217]);
const image='data:image/jpeg;base64,'+Buffer.from(jpeg).toString('base64');
const record={id:'a'.repeat(32),createdAt:Date.parse('2026-12-05T00:00:00Z'),meterId:METER,operatorId:'wienernetze',serialNumber:null,model:null};
const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

function page({decode={codes:[{text:METER,format:'QR_CODE'}]},capture,save,pdf,list=[],initialAction='scan'}={}) {
  class Element {
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.events=new Map();this.attributes={};this.style={};this.text='';this.value='';this.hidden=false;this.disabled=false;this.checked=false;}
    set textContent(value){this.text=String(value);this.children=[];}
    get textContent(){return this.text+' '+this.children.map(child=>child.textContent).join(' ');}
    append(...children){for(const child of children){this.children.push(child);child.parent=this;}}
    replaceChildren(...children){this.text='';this.children=[];this.append(...children);}
    setAttribute(name,value){this.attributes[name]=String(value);}
    removeAttribute(name){delete this.attributes[name];}
    addEventListener(name,fn){if(!this.events.has(name))this.events.set(name,[]);this.events.get(name).push(fn);}
    emit(name){if(!this.disabled)for(const fn of this.events.get(name)||[])fn({preventDefault(){}});}
    focus(){document.activeElement=this;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}
  }
  const document={createElement:tag=>new Element(tag),activeElement:null};
  const created=[],revoked=[],saved=[],removed=[],exports=[],connections=[],captures=[];
  const context=vm.createContext({document,AbortController,Uint8Array,Blob,File,Date,Intl,btoa,atob,
    URL:{createObjectURL(blob){const url='blob:fixture-'+created.length;created.push({url,blob});return url;},revokeObjectURL(url){revoked.push(url);}},
    fetch(){assert.fail('The document view must not make network requests');},
    localStorage:new Proxy({},{get(){assert.fail('The view must not read browser profiles');}})});
  vm.runInContext(source,context);
  const container=new Element('main');let stored=[...list],closed=0,view;
  const port={async decode(){return decode;},async list(){return stored;},async load(id){return {...record,id,image};},
    async save(value){saved.push(value);if(save)return save(value);stored=[record];return record;},
    async remove(id){removed.push(id);stored=[];return {removed:true};},async pdf(id){exports.push(id);return pdf?pdf(id):{saved:true};}};
  view=context.EnergyMeterDocumentsView.mount(container,{port,initialAction,
    capture:async options=>{captures.push(options);return capture?capture(options):new File([jpeg],'synthetic-meter.jpg',{type:'image/jpeg'});},
    initialSetup:{meterId:METER,operatorId:'wienernetze'},
    operators:[{id:'unknown',label:'Unbekannt'},{id:'wienernetze',label:'Wiener Netze'},{id:'other',label:'Anderer'}],
    onConfirmSetup:async value=>connections.push(value),onClose(){closed++;view.destroy();}});
  function id(wanted){let found;function walk(node){if(node.id===wanted)found=node;node.children.forEach(walk);}walk(container);return found;}
  return {context,view,id,document,container,created,revoked,saved,removed,exports,connections,captures,closed:()=>closed};
}

test('meter codes classify complete points separately from serial proposals and never execute URLs',()=>{
  const p=page();const classify=p.context.EnergyMeterDocumentsView.classifyCodes;
  assert.equal(classify({codes:[{text:METER}]}).kind,'meter-point');
  assert.equal(classify({codes:[{text:'ISK123456789'}]}).kind,'serial');
  for(const text of ['https://example.test/AT001000','javascript:alert(1)','AT001000','../path','WIFI:S:private','password']) {
    assert.equal(classify({codes:[{text}]}).kind,'unsupported');
  }
  assert.equal(classify({codes:[]}).kind,'none');
  assert.equal(classify({codes:[{text:METER},{text:METER}]}).candidates.length,1);
  assert.equal(classify({codes:[{text:METER},{text:'ISK12345'}]}).kind,'multiple');
  p.view.destroy();
});

test('a scanned point is a proposal and photo persistence waits for its separate confirmation',async()=>{
  const p=page();
  p.id('meter-documents-file').emit('click');await settle();
  assert.equal(p.saved.length,0);assert.equal(p.connections.length,0);
  assert.equal(p.captures.length,1);assert.equal(p.captures[0].purpose,'meter');assert.equal(p.captures[0].mode,'file');
  assert.equal(p.id('meter-documents-meter').value,METER);
  assert.equal(p.id('meter-documents-save').disabled,true);
  p.id('meter-documents-model').value='Iskra\u0000AM550';p.id('meter-documents-model').emit('input');
  p.id('meter-documents-confirm-photo').checked=true;p.id('meter-documents-confirm-photo').emit('change');
  assert.equal(p.id('meter-documents-save').disabled,true);
  p.id('meter-documents-model').value='Iskra AM550';p.id('meter-documents-model').emit('input');
  assert.equal(p.id('meter-documents-use-setup').disabled,true);
  assert.equal(p.created.length,1);
  p.id('meter-documents-confirm-setup').checked=true;p.id('meter-documents-confirm-setup').emit('change');
  p.id('meter-documents-use-setup').emit('click');await settle();
  assert.equal(p.connections.length,1);assert.equal(p.connections[0].meterId,METER);assert.equal(p.saved.length,0);
  p.id('meter-documents-confirm-photo').checked=true;p.id('meter-documents-confirm-photo').emit('change');
  assert.equal(p.id('meter-documents-save').disabled,false);
  p.id('meter-documents-model').value='Iskra AM550';p.id('meter-documents-model').emit('input');
  assert.equal(p.id('meter-documents-confirm-photo').checked,false);
  assert.equal(p.id('meter-documents-save').disabled,true);
  p.id('meter-documents-confirm-photo').checked=true;p.id('meter-documents-confirm-photo').emit('change');
  p.id('meter-documents-save').emit('click');await settle();
  assert.equal(p.saved.length,1);assert.equal(p.saved[0].confirmed,true);assert.equal(p.saved[0].meterId,METER);
  assert.equal(p.id('meter-documents-record').hidden,false);assert.equal(p.id('meter-documents-fields').hidden,true);
  assert.match(p.id('meter-documents-status').textContent,/gespeichert und erneut geöffnet/);
  p.view.destroy();assert.equal(p.revoked.length,p.created.length);
});

test('PDF export and deletion each require a second visible action on the chosen record',async()=>{
  const p=page({initialAction:'documents',list:[record]});await settle();
  p.id('meter-document-'+record.id).emit('click');await settle();
  assert.equal(p.exports.length,0);assert.equal(p.removed.length,0);
  p.id('meter-documents-pdf-preview').emit('click');
  assert.equal(p.id('meter-documents-pdf').hidden,false);assert.equal(p.exports.length,0);
  assert.match(p.id('meter-documents-pdf-description').textContent,new RegExp(METER));
  p.id('meter-documents-pdf-save').emit('click');await settle();assert.deepEqual(p.exports,[record.id]);
  p.id('meter-documents-delete').emit('click');assert.equal(p.id('meter-documents-remove-confirm').hidden,false);assert.equal(p.removed.length,0);
  p.id('meter-documents-remove-no').emit('click');assert.equal(p.removed.length,0);
  p.id('meter-documents-delete').emit('click');p.id('meter-documents-remove-yes').emit('click');await settle();
  assert.deepEqual(p.removed,[record.id]);assert.equal(p.id('meter-documents-record').hidden,true);
  assert.match(p.id('meter-documents-list').textContent,/Noch keine/);p.view.destroy();
});

test('late captures and native failures do not save or revive an abandoned photo view',async()=>{
  const pending=deferred();const p=page({capture:()=>pending.promise});
  p.id('meter-documents-file').emit('click');await settle();p.view.destroy();pending.resolve(new File([jpeg],'fixture.jpg',{type:'image/jpeg'}));await settle();
  assert.equal(p.saved.length,0);assert.equal(p.created.length,0);assert.equal(p.container.children.length,0);
  const q=page({capture:async()=>{throw new Error('PRIVATE-PATH');}});q.id('meter-documents-file').emit('click');await settle();
  assert.doesNotMatch(q.id('meter-documents-status').textContent,/PRIVATE/);assert.match(q.id('meter-documents-status').textContent,/nicht abgeschlossen/);q.view.destroy();
});

test('ambiguous code selection requires a specific supported candidate',async()=>{
  const p=page({decode:{codes:[{text:METER,format:'QR_CODE'},{text:'ISK12345',format:'CODE_128'}]}});
  p.id('meter-documents-file').emit('click');await settle();
  assert.match(p.id('meter-documents-code-result').textContent,/Mehrere/);
  p.id('meter-documents-code-choice').value='';p.id('meter-documents-code-choice').emit('change');
  assert.equal(p.id('meter-documents-serial').value,'');
  p.id('meter-documents-code-choice').value='1';p.id('meter-documents-code-choice').emit('change');
  assert.equal(p.id('meter-documents-serial').value,'ISK12345');assert.equal(p.saved.length,0);p.view.destroy();
});

test('failed PDF writes explain partial-file cleanup without revealing native diagnostics',async()=>{
  const p=page({initialAction:'documents',list:[record],pdf:async()=>{throw new Error('PRIVATE-PATH');}});await settle();
  p.id('meter-document-'+record.id).emit('click');await settle();p.id('meter-documents-pdf-preview').emit('click');
  p.id('meter-documents-pdf-save').emit('click');await settle();
  assert.match(p.id('meter-documents-status').textContent,/leere oder unvollständige PDF-Datei/);
  assert.doesNotMatch(p.id('meter-documents-status').textContent,/PRIVATE/);
  assert.equal(p.id('meter-documents-pdf').hidden,false);p.view.destroy();
});
