// Reads a deliberately limited subset of digital PDFs. Only page content and its
// font mappings are interpreted. All offsets are byte offsets (latin-1 string).
'use strict';
const fallback = ' Bitte den Vertragstext kopieren und einfügen.';
function fail(reason = 'Dieses PDF verwendet eine nicht unterstützte Struktur oder Schriftkodierung.') {
  throw new Error(reason + fallback);
}
const maxFile = 8 * 1024 * 1024;
const maxDecoded = 12 * 1024 * 1024;
const ws = /[\x00\t\n\f\r ]/;
const delim = /[\x00\t\n\f\r ()<>\[\]{}\/%]/;
function binary(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return s;
}
function lexer(s, budget, position = 0) {
  let i = position;
  function token() {
    budget();
    while (i < s.length) {
      if (ws.test(s[i])) { i++; continue; }
      if (s[i] !== '%') break;
      while (i < s.length && !/[\r\n]/.test(s[i])) i++;
    }
    if (i >= s.length) return null;
    let c = s[i++];
    if (c === '(') {
      let out = '', depth = 1;
      while (i < s.length && depth) {
        c = s[i++];
        if (c === '\\') {
          c = s[i++];
          if (c === '\r' || c === '\n') { if (c === '\r' && s[i] === '\n') i++; continue; }
          if (/[0-7]/.test(c || ' ')) {
            let oct = c;
            while (oct.length < 3 && /[0-7]/.test(s[i] || ' ')) oct += s[i++];
            c = String.fromCharCode(parseInt(oct, 8) & 255);
          } else c = ({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'})[c] ?? c;
        } else if (c === '(') depth++;
        else if (c === ')' && --depth === 0) break;
        else if (c === '\r') { if (s[i] === '\n') i++; c = '\n'; }
        out += c;
        if (out.length > 200000 || depth > 64) fail();
      }
      if (depth) fail();
      return {bytes:out};
    }
    if ((c === '<' || c === '>') && s[i] === c) { i++; return c+c; }
    if (c === '<') {
      const end = s.indexOf('>', i);
      if (end < 0 || end-i > 400000) fail();
      const hex = s.slice(i,end).replace(/[\x00\t\n\f\r ]/g,'');
      if (/[^0-9a-f]/i.test(hex)) fail();
      i = end+1;
      return {bytes: (hex.length % 2 ? hex+'0' : hex).replace(/../g, p => String.fromCharCode(parseInt(p,16)))};
    }
    if (c === '[' || c === ']') return c;
    let start = i;
    if (c !== '/' && delim.test(c)) fail();
    while (i < s.length && !delim.test(s[i])) i++;
    if (i-start > 1024) fail();
    const word = c+s.slice(start,i);
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(word)) return Number(word);
    if (word.startsWith('/') && word.includes('#')) fail();
    return word;
  }
  function value(t = token(), depth = 0) {
    if (depth > 32 || t === null) fail();
    if (t === '<<') {
      const dict = Object.create(null);
      for (let k=token(); k !== '>>'; k=token()) {
        if (typeof k !== 'string' || !k.startsWith('/') || k in dict) fail();
        dict[k] = value(token(),depth+1);
      }
      return dict;
    }
    if (t === '[') {
      const a = [];
      for (let v=token(); v !== ']'; v=token()) a.push(value(v,depth+1));
      return a;
    }
    if (typeof t === 'number' && Number.isInteger(t)) {
      const saved=i, second=token();
      if (Number.isInteger(second) && token()==='R') return {ref:t, gen:second};
      i=saved;
    }
    return t;
  }
  return {token,value,pos:()=>i};
}
async function extractContractPdf(buffer) {
  if (!(buffer instanceof ArrayBuffer) || !buffer.byteLength || buffer.byteLength > maxFile) fail('Die PDF-Datei ist leer oder größer als 8 MiB.');
  const raw = new Uint8Array(buffer), s = binary(raw);
  if (!s.startsWith('%PDF-')) fail('Die Datei hat keinen PDF-Kopf.');
  const end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s.slice(-2048));
  if (!end) fail();
  let steps=0, decoded=0;
  const deadline=Date.now()+5000;
  function budget() { if (++steps > 600000 || (steps % 256 === 0 && Date.now()>deadline)) fail('Das PDF ist für den lokalen Import zu komplex.'); }
  const startXref=Number(end[1]);
  if(!Number.isSafeInteger(startXref) || startXref<0 || startXref>=s.length) fail();
  const x=lexer(s,budget,startXref);
  const offsets=new Map(), compressed=new Map(), cache=new Map();
  let trailer;
  const firstToken=x.token();
  if(firstToken==='xref') {
    for(let first=x.token(); first!=='trailer'; first=x.token()) {
      const n=x.token();
      if(!Number.isSafeInteger(first) || first<0 || !Number.isSafeInteger(n) || n<1 || n>16000 || offsets.size+n>16000) fail();
      for(let j=0;j<n;j++) {
        const off=x.token(),gen=x.token(),state=x.token();
        if(state==='f') continue;
        if(state!=='n' || !Number.isInteger(off) || off<0 || off>=s.length || !Number.isInteger(gen) || offsets.has(first+j)) fail();
        offsets.set(first+j,{off,gen});
      }
    }
    trailer=x.value();
  } else {
    // Bootstrap the xref stream from startxref; its length must be direct.
    const gen=x.token();
    if(!Number.isSafeInteger(firstToken) || firstToken<1 || !Number.isInteger(gen) || x.token()!=='obj') fail();
    trailer=x.value();
    if(trailer['/Type']!=='/XRef' || x.token()!=='stream' || !Number.isSafeInteger(trailer['/Length'])) fail();
    cache.set(firstToken,{data:trailer,kind:'stream',start:x.pos()});
    offsets.set(firstToken,{off:startXref,gen});
  }
  if(trailer['/Encrypt']) fail('Das PDF ist verschlüsselt.');
  if(trailer['/Prev'] || trailer['/XRefStm']) fail();
  function object(r) {
    if (!r || !Number.isInteger(r.ref)) fail();
    const member=compressed.get(r.ref);
    if(member) {
      if(r.gen!==0 || !member.source) fail();
      if(!cache.has(r.ref)) {
        const l=lexer(member.source.slice(member.start,member.end),budget);
        const data=l.value();
        if(l.token()!==null) fail();
        cache.set(r.ref,{data,kind:'endobj'});
      }
      return cache.get(r.ref);
    }
    const entry=offsets.get(r.ref);
    if (!entry || entry.gen!==r.gen) fail();
    if (cache.has(r.ref)) return cache.get(r.ref);
    const l=lexer(s,budget,entry.off);
    if(l.token()!==r.ref || l.token()!==r.gen || l.token()!=='obj') fail();
    const data=l.value(), kind=l.token();
    if(kind!=='endobj' && kind!=='stream') fail();
    const obj={data,kind,start:l.pos()};
    cache.set(r.ref,obj); return obj;
  }
  function resolve(v) { return v && Number.isInteger(v.ref) ? object(v).data : v; }
  async function stream(r) {
    const {data,kind,start}=object(r);
    const len=resolve(data['/Length']);
    const newline=s.startsWith('\r\n',start)?2:s[start]==='\n'?1:0;
    const pos=start+newline;
    if(kind!=='stream' || !newline || !Number.isSafeInteger(len) || len<0 || pos+len>s.length || !/^\s*endstream\b/.test(s.slice(pos+len,pos+len+32))) fail();
    let filter=data['/Filter'];
    if(Array.isArray(filter) && filter.length===1) filter=filter[0];
    if(data['/DecodeParms'] && data['/Type']!=='/XRef') fail();
    if(!filter) { decoded+=len; if(decoded>maxDecoded) fail(); return s.slice(pos,pos+len); }
    if(filter!=='/FlateDecode' || typeof DecompressionStream==='undefined') fail();
    const reader=new Blob([raw.subarray(pos,pos+len)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const chunks=[];
    try {
      for (;;) {
        const {done,value}=await reader.read();
        if(done) break;
        decoded+=value.length;
        if(decoded>maxDecoded || Date.now()>deadline) { reader.cancel().catch(()=>{}); fail('Das entpackte PDF ist zu groß oder zu komplex.'); }
        chunks.push(binary(value));
      }
    } finally { reader.releaseLock(); }
    return chunks.join('');
  }
  if(firstToken!=='xref') {
    const size=trailer['/Size'], widths=trailer['/W'], index=trailer['/Index'] || [0,size];
    if(!Number.isInteger(size) || size<1 || size>16000 || !Array.isArray(widths) || widths.length!==3 ||
       !widths.every(w=>Number.isInteger(w) && w>=0 && w<=4) || !Array.isArray(index) || index.length%2) fail();
    const stride=widths.reduce((a,b)=>a+b,0);
    if(!stride) fail();
    let rows=0, last=0;
    for(let i=0;i<index.length;i+=2) {
      const [a,n]=[index[i],index[i+1]];
      if(!Number.isInteger(a) || !Number.isInteger(n) || a<last || n<1 || a+n>size) fail();
      rows+=n; last=a+n;
    }
    const packed=await stream({ref:firstToken,gen:offsets.get(firstToken).gen});
    const params=trailer['/DecodeParms'], predictor=params?.['/Predictor'] ?? 1;
    const tagged=predictor>=10 && predictor<=15 && Number.isInteger(predictor);
    if((!tagged && predictor!==1) || (tagged && (params['/Columns']!==stride ||
        (params['/Colors'] ?? 1)!==1 || (params['/BitsPerComponent'] ?? 8)!==8)) ||
        packed.length!==rows*(stride+Number(tagged))) fail();
    let pos=0, prior=new Uint8Array(stride);
    offsets.clear();
    for(let i=0;i<index.length;i+=2) {
      for(let id=index[i];id<index[i]+index[i+1];id++) {
        budget();
        const kind=tagged?packed.charCodeAt(pos++):0, row=new Uint8Array(stride);
        if(kind>4 || (tagged && predictor!==15 && kind!==predictor-10)) fail();
        for(let j=0;j<stride;j++) {
          const left=row[j-1] || 0, up=prior[j], corner=prior[j-1] || 0;
          let add=0;
          if(kind===1) add=left;
          if(kind===2) add=up;
          if(kind===3) add=Math.floor((left+up)/2);
          if(kind===4) {
            const p=left+up-corner, a=Math.abs(p-left), b=Math.abs(p-up), c=Math.abs(p-corner);
            add=a<=b && a<=c ? left : b<=c ? up : corner;
          }
          row[j]=packed.charCodeAt(pos++)+add;
        }
        prior=row;
        let col=0;
        const [type,a,b]=widths.map((w,k)=>{
          if(!w) return k===0 ? 1 : 0;
          let v=0; for(let j=0;j<w;j++) v=v*256+row[col++];
          return v;
        });
        if(type===0) continue;
        if(type===1 && a<s.length) offsets.set(id,{off:a,gen:b});
        else if(type===2 && a>0 && a<size && b<size) compressed.set(id,{parent:a,index:b});
        else fail();
      }
    }
    if(offsets.get(firstToken)?.off!==startXref) fail();
    // Decode each object stream once. Parse members lazily to avoid touching
    // unrelated font data, annotation dictionaries or application metadata.
    for(const parent of new Set(Array.from(compressed.values(),entry=>entry.parent))) {
      const ref={ref:parent,gen:0}, container=object(ref).data, n=container['/N'], first=container['/First'];
      if(container['/Type']!=='/ObjStm' || !Number.isInteger(n) || n<1 || n>16000 || !Number.isInteger(first) || first<1) fail();
      const source=await stream(ref);
      if(first>=source.length) fail();
      const head=lexer(source.slice(0,first),budget), entries=[];
      for(let k=0;k<n;k++) {
        const id=head.token(), off=head.token();
        if(!Number.isInteger(id) || id<1 || !Number.isInteger(off) || off<0 || first+off>=source.length ||
           (k && off<=entries[k-1].off)) fail();
        entries.push({id,off});
      }
      if(head.token()!==null) fail();
      for(let k=0;k<n;k++) {
        const {id,off}=entries[k], meta=compressed.get(id);
        if(meta?.parent===parent && meta.index===k) {
          meta.source=source;
          meta.start=first+off; meta.end=k+1<n?first+entries[k+1].off:source.length;
        }
      }
    }
  }
  const fontCache=new Map();
  async function fontDecoder(ref) {
    const font=resolve(ref);
    if(!font) fail();
    if(fontCache.has(font)) return fontCache.get(font);
    let decode;
    if(font['/ToUnicode']) {
      const l=lexer(await stream(font['/ToUnicode']),budget), map=new Map(), sizes=new Set();
      let previous=null;
      function bytes() { const b=l.token()?.bytes; if(!b || b.length>8) fail(); return b; }
      function number(b) { let n=0; for(const c of b) n=n*256+c.charCodeAt(0); return n; }
      function add(key,b) {
        if(!b.length || b.length%2 || map.has(key) || map.size>=24000) fail();
        let out=''; for(let i=0;i<b.length;i+=2) out+=String.fromCharCode(number(b.slice(i,i+2)));
        if(/[\uD800-\uDFFF]/u.test(out)) fail();
        map.set(key,out);
      }
      for(let t=l.token();t!==null;t=l.token()) {
        if(t==='usecmap') fail();
        if(['beginbfchar','beginbfrange','begincodespacerange'].includes(t)) {
          if(!Number.isInteger(previous) || previous<1 || previous>24000) fail();
          for(let j=0;j<previous;j++) {
            const a=bytes(); if(a.length>4) fail();
            if(t==='beginbfchar') { add(a,bytes()); continue; }
            const b=bytes(); if(a.length!==b.length) fail();
            if(t==='begincodespacerange') { sizes.add(a.length); continue; }
            const dest=l.token(), count=number(b)-number(a)+1;
            if(count<1 || count>24000 || map.size+count>24000) fail();
            for(let k=0;k<count;k++) {
              budget();
              const key=String.fromCharCode(...Array.from({length:a.length},(_,i)=>Math.floor((number(a)+k)/256**(a.length-1-i))%256));
              if(dest==='[') add(key,bytes());
              else {
                const d=dest?.bytes; if(!d || d.length>8 || d.charCodeAt(d.length-1)+k>255) fail();
                add(key,d.slice(0,-1)+String.fromCharCode(d.charCodeAt(d.length-1)+k));
              }
            }
            if(dest==='[' && l.token()!==']') fail();
          }
          if(l.token()!==t.replace('begin','end')) fail();
        }
        previous=t;
      }
      if(sizes.size!==1 || !map.size) fail();
      const [width]=sizes;
      decode=b=>{ let out=''; for(let i=0;i<b.length;i+=width){ const c=map.get(b.slice(i,i+width)); if(c===undefined) fail(); out+=c; } return out; };
    } else {
      const enc=font['/Encoding'];
      if(!['/Type1','/TrueType'].includes(font['/Subtype']) || (enc && enc!=='/WinAnsiEncoding') || /Symbol|Dingbats/.test(font['/BaseFont'] || '')) fail();
      const win = new TextDecoder('windows-1252');
      decode=b=>{
        if(!enc && (!/^\/(Helvetica|Times|Courier)(?:[-A-Za-z]*)$/.test(font['/BaseFont'] || '') || /[^\x20-\x7e]|['`]/.test(b))) fail();
        return win.decode(Uint8Array.from(b,c=>c.charCodeAt(0)));
      };
    }
    fontCache.set(font,decode); return decode;
  }
  let output='', pages=0;
  function append(t) { if(output.length+t.length>240000) fail('Der PDF-Text ist zu lang.'); output+=t; }
  async function page(data,resources) {
    if(++pages>100) fail('Das PDF enthält mehr als 100 Seiten.');
    if(!data['/Contents']) return;
    const refs=Array.isArray(data['/Contents'])?data['/Contents']:[data['/Contents']];
    const fonts=resolve(resources?.['/Font']);
    let active=false, font, args=[], stack=[];
    function show(t) { if(!active || !font || typeof t?.bytes!=='string') fail(); append(font(t.bytes)); }
    for(const ref of refs) {
      const l=lexer(await stream(ref),budget);
      for(let t=l.token();t!==null;t=l.token()) {
        if(t==='[' || t==='<<') t=l.value(t);
        if(typeof t!=='string' || t.startsWith('/')) { if(args.length>1024) fail(); args.push(t); continue; }
        if(t==='BI') fail();
        if(t==='Do' && resolve(resolve(resources?.['/XObject'])?.[args[0]])?.['/Subtype']!=='/Image') fail();
        if(t==='q') { if(stack.length>64) fail(); stack.push(font); }
        if(t==='Q') { if(!stack.length) fail(); font=stack.pop(); }
        if(t==='BT') active=true;
        if(t==='ET') { active=false; append('\n'); }
        if(t==='Tf') font=await fontDecoder(fonts?.[args[0]]);
        if(active && ['Td','TD','Tm','T*',"'",'"'].includes(t)) append('\n');
        if(t==='Tj' || t==="'" || t==='"') show(args.at(-1));
        if(t==='TJ') {
          if(!Array.isArray(args[0])) fail();
          for(const p of args[0]) { if(typeof p==='number') { if(p< -120) append(' '); } else show(p); }
        }
        args=[];
      }
    }
    append('\n');
  }
  const seen=new Set();
  async function visit(ref,inherited,depth) {
    if(depth>32 || seen.has(ref?.ref)) fail();
    seen.add(ref?.ref);
    const data=object(ref).data, resources=resolve(data['/Resources']) || inherited;
    if(data['/Type']==='/Page') return page(data,resources);
    if(data['/Type']!=='/Pages' || !Array.isArray(data['/Kids'])) fail();
    for(const kid of data['/Kids']) await visit(kid,resources,depth+1);
  }
  await visit(object(trailer['/Root']).data['/Pages'],null,0);
  const text=output.replace(/[ \t]+/g,' ').replace(/ *\n[ \n]*/g,'\n').trim();
  if(!text) fail('Das PDF enthält keinen lesbaren Seitentext. Ein Scan benötigt Texterkennung.');
  if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffd]/.test(text)) fail();
  return text;
}
if(typeof self!=='undefined') self.onmessage=async e=>{
  try { self.postMessage({text:await extractContractPdf(e.data)}); }
  catch(err) { self.postMessage({error:err?.message?.endsWith(fallback)?err.message:'Dieses PDF konnte nicht gelesen werden.'+fallback}); }
};
if(typeof module!=='undefined') module.exports={extractContractPdf};
