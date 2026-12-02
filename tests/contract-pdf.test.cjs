'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {deflateSync} = require('node:zlib');
const {extractContractPdf} = require('../dist/modules/contract-pdf.js');

function stream(text, compressed) {
  const b = Buffer.from(text, 'latin1');
  const data = compressed ? deflateSync(b) : b;
  return '<< /Length '+data.length+(compressed?' /Filter /FlateDecode':'')+' >>\nstream\n'+data.toString('latin1')+'\nendstream';
}
function fixture({content='BT /F1 11 Tf (Stromvertrag) Tj ET', compressed=false, font, cmap, trailer=''}={}) {
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    stream(content,compressed),
    font || '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    stream(cmap || 'UNREFERENCED SECRET',true)
  ];
  let pdf='%PDF-1.4\n';
  const offsets=[0];
  objects.forEach((v,i)=>{ offsets.push(pdf.length); pdf+=(i+1)+' 0 obj\n'+v+'\nendobj\n'; });
  const start=pdf.length;
  pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
  for(const off of offsets.slice(1)) pdf+=String(off).padStart(10,'0')+' 00000 n \n';
  pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R '+trailer+' >>\nstartxref\n'+start+'\n%%EOF';
  return Uint8Array.from(Buffer.from(pdf,'latin1')).buffer;
}
test('reads only page content, expands escapes, spacing and hex strings', async()=>{
  const text=await extractContractPdf(fixture({compressed:true, content:'BT /F1 10 Tf [(Preis) -250 (f\\374r)] TJ 0 -12 Td <5374726f6d> Tj ET'}));
  assert.equal(text,'Preis für\nStrom');
});
test('reads uncompressed digital PDF',async()=>assert.equal(await extractContractPdf(fixture()),'Stromvertrag'));
const unicodeFont='<< /Type /Font /Subtype /Type0 /ToUnicode 6 0 R >>';
const cmap='1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfchar <0001> <20AC> endbfchar 1 beginbfrange <0002> <0004> <0041> endbfrange';
test('decodes fixed-width ToUnicode mapping and ranges',async()=>{
  assert.equal(await extractContractPdf(fixture({font:unicodeFont,cmap,content:'BT /F1 12 Tf <0001000200030004> Tj ET'})),'€ABC');
});
test('rejects unknown font code, image-only, encryption, oversized input and custom encodings',async()=>{
  const inputs=[
    fixture({font:unicodeFont,cmap,content:'BT /F1 12 Tf <0005> Tj ET'}),
    fixture({content:'q Q'}),fixture({trailer:'/Encrypt 7 0 R'}),
    new ArrayBuffer(8*1024*1024+1),
    fixture({font:'<< /Subtype /TrueType /Encoding << /Differences [65 /x] >> >>'})
  ];
  for(const input of inputs) await assert.rejects(extractContractPdf(input),/kopieren und einfügen/);
});
test('rejects a compressed stream over the aggregate expansion budget',async()=>{
  await assert.rejects(extractContractPdf(fixture({compressed:true, content:' '.repeat(13*1024*1024)})),/zu groß|zu komplex/);
});
test('worker responds with text or a German manual fallback',async()=>{
  const {readFileSync}=require('node:fs');
  const vm=require('node:vm');
  const replies=[];
  const self={postMessage:message=>replies.push(message)};
  const code=readFileSync(require.resolve('../dist/modules/contract-pdf.js'),'utf8');
  vm.runInNewContext(code,{self,ArrayBuffer,Uint8Array,TextDecoder,Blob,DecompressionStream});
  await self.onmessage({data:fixture({compressed:true})});
  await self.onmessage({data:Uint8Array.of(42).buffer});
  assert.equal(replies[0].text,'Stromvertrag');
  assert.match(replies[1].error,/kopieren und einfügen/);
});

function modernFixture({predictor=12, rowType=2, badMember=false, trimTable=false}={}) {
  const members=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  ];
  const ids=[1,2,3,5];
  let header='', body='';
  for(let i=0;i<ids.length;i++) {
    header+=ids[i]+' '+body.length+' ';
    body+=members[i]+' ';
  }
  let pdf='%PDF-1.7\n';
  const offsets={};
  function obj(id,text) {
    offsets[id]=pdf.length;
    pdf+=id+' 0 obj\n'+text+'\nendobj\n';
  }
  obj(4,stream('BT /F1 11 Tf (Arbeitspreis 39,0869 Cent/kWh) Tj ET',true));
  obj(6,stream(header+body,true).replace('<<','<< /Type /ObjStm /N 4 /First '+header.length));
  offsets[7]=pdf.length;
  const rows=[];
  let previous=Buffer.alloc(5);
  for(let id=0;id<8;id++) {
    const row=Buffer.alloc(5);
    row[0]=id===0?0:offsets[id]?1:2;
    row.writeUIntBE(offsets[id] || (id===0?0:6),1,3);
    row[4]=ids.includes(id)?ids.indexOf(id):0;
    if(badMember && id===1) row[4]=3;
    rows.push(Buffer.from([rowType]));
    const tagged=Buffer.from(row);
    if(rowType===2) for(let j=0;j<5;j++) tagged[j]-=previous[j];
    rows.push(tagged);
    previous=row;
  }
  let table=Buffer.concat(rows);
  if(trimTable) table=table.subarray(0,-1);
  obj(7,stream(table.toString('latin1'),true).replace('<<','<< /Type /XRef /Size 8 /Index [0 8] /Root 1 0 R /W [1 3 1] /DecodeParms << /Columns 5 /Predictor '+predictor+' >>'));
  pdf+='startxref\n'+offsets[7]+'\n%%EOF';
  return Uint8Array.from(Buffer.from(pdf,'latin1')).buffer;
}
test('reads mixed xref records with PNG Up, compressed catalog, pages and font',async()=>{
  assert.equal(await extractContractPdf(modernFixture()),'Arbeitspreis 39,0869 Cent/kWh');
});
test('rejects invalid object member index, unsupported predictor and malformed xref rows',async()=>{
  for(const opts of [{badMember:true},{predictor:2},{rowType:5},{trimTable:true}]) {
    await assert.rejects(extractContractPdf(modernFixture(opts)),/kopieren und einfügen/);
  }
});
