const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
let io=0;const denied=()=>{io++;throw Error('I/O forbidden');};
const c=vm.createContext({Intl,fetch:denied,XMLHttpRequest:denied,localStorage:{getItem:denied,setItem:denied},navigator:{sendBeacon:denied}});
for(const name of ['operator-directory','invoice-parser'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),c);
const parse=c.EnergyInvoiceParser.parse,copy=v=>JSON.parse(JSON.stringify(v));
// Every identifier below is invented. These patterns do not establish allocation or ownership.
const M1='AT99999900000SYNTHETIC00000000001',M2='AT99999800000'+'0'.repeat(19)+'2',M3='AT99999700000O0I1'+'X'.repeat(16);
const meterIds=result=>copy(result.meterCandidates.map(row=>row.value)),operatorIds=result=>copy(result.operatorCandidates.map(row=>row.id));

test('Extracts a correctly structured labelled electricity identifier, keeping it an unconfirmed proposal',()=>{
  assert.equal(M1.length,33);
  const result=parse('Stromrechnung\nNetzbetreiber: Wiener Netze\nZählpunktbezeichnung: '+M1);
  assert.deepEqual(meterIds(result),[M1]);assert.deepEqual(operatorIds(result),['wienernetze']);
  assert.equal(result.meterCandidates[0].uncertain,true);assert.equal(result.operatorCandidates[0].uncertain,true);
  assert.match(result.operatorCandidates[0].reason,/Neben der Angabe Netzbetreiber/);assert.match(result.meterCandidates[0].reason,/Stromabschnitt/);
  assert.ok(result.warnings.some(value=>value.includes('bestätige beide selbst')));assert.equal(io,0);
});

test('Supports canonical alphanumeric final 20 characters without silently changing O/0 or I/1',()=>{
  const result=parse('Strom\nZählpunkt: '+M3);assert.deepEqual(meterIds(result),[M3]);
  for(const bad of [M1.slice(0,3)+'O'+M1.slice(4),M1.slice(0,8)+'I'+M1.slice(9),M1.slice(0,-1),M1+'1',M1.replace('AT','DE')]){
    assert.equal(parse('Strom Zählpunkt: '+bad).meterCandidates.length,0);
  }
});

test('Conservatively normalizes four complete segments, line breaks and case only',()=>{
  for(const separator of [' ','.','-','\n','\r\n']){
    const text=['AT','999999','00000','SYNTHETIC00000000001'].join(separator);
    const result=parse('Stromrechnung\nZählpunkt:\n'+text.toLowerCase());
    assert.deepEqual(meterIds(result),[M1]);assert.ok(result.warnings.some(value=>value.includes('vereinheitlicht')));
  }
  // A complete value on the whole explicitly labelled row is now also allowed.
  assert.deepEqual(meterIds(parse('Strom Zählpunkt: AT999 99900000 SYNTHETIC00000000001')),[M1]);
  assert.equal(parse('Strom Kundennummer: AT999 99900000 SYNTHETIC00000000001').meterCandidates.length,0);
});

test('Ordinary Austrian IBANs, bank-labelled long identifiers and adjoining account numbers are excluded',()=>{
  const iban='AT'+'9'.repeat(18);
  assert.equal(parse('IBAN: '+iban+'\nRechnung: 1234567890123').meterCandidates.length,0);
  const bank=parse('IBAN: '+M1+'\nBIC: INVENTEDBANK');assert.equal(bank.meterCandidates.length,0);assert.ok(bank.warnings.some(v=>v.includes('Bankangabe')));
  assert.equal(parse('IBAN:\n'+M1).meterCandidates.length,0);
  assert.deepEqual(meterIds(parse('Strom Zählpunkt: '+M1+' IBAN: '+iban)),[M1]);
  assert.deepEqual(meterIds(parse('IBAN: '+iban+' Strom Zählpunkt: '+M1)),[M1]);
  for(const prefix of ['X','1','_','Ä'])assert.equal(parse(prefix+M1).meterCandidates.length,0);
  for(const suffix of ['X','1','_','Ä'])assert.equal(parse(M1+suffix).meterCandidates.length,0);
});

test('A complete OCR identifier row can normalize word gaps only beneath an explicit meter heading',()=>{
  const actual='AT0010001010012345678901234567890';
  for(const [a,b] of [[27,29],[12,17],[2,8]]){
    const split=actual.slice(0,a)+' '+actual.slice(a,b)+'\t'+actual.slice(b);
    const result=parse('Stromrechnung\nNetzbetreiber: Wiener Netze\n\nStromzaehlpunkt:\n\n'+split);
    assert.deepEqual(meterIds(result),[actual]);assert.equal(result.meterCandidates[0].uncertain,true);
    assert.ok(result.warnings.some(value=>value.includes('vereinheitlicht')));
  }
  const split=actual.slice(0,-4)+' '+actual.slice(-4);
  for(const label of ['Zählpunkt','Zählpunktbezeichnung','Strom Zählpunktnummer','Stromzählpunkt']){
    assert.deepEqual(meterIds(parse('Stromrechnung\n'+label+':\n'+split)),[actual]);
  }
  // Legitimate alphanumeric tails remain literal; never repair ambiguous glyphs.
  const mixed=M3.slice(0,20)+' '+M3.slice(20);
  assert.deepEqual(meterIds(parse('Stromrechnung\nZählpunkt:\n'+mixed)),[M3]);
});

test('A complete inline meter value can normalize only existing word spaces after its sole explicit label',()=>{
  const actual='AT0010001010012345678901234567890';
  for(const label of ['Zählpunkt','Zählpunktbezeichnung','Stromzählpunkt','Strom Zählpunktnummer','Zaehlpunktnummer','stromzaehlpunkt']){
    for(const separator of [' ','\t','\u00a0','\u202f']){
      for(const [a,b] of [[27,29],[12,17],[2,8]]){
        const split=actual.slice(0,a)+separator+actual.slice(a,b)+separator+actual.slice(b);
        const result=parse('Stromrechnung\nNetzbetreiber: Wiener Netze\n'+label+': '+split);
        assert.deepEqual(meterIds(result),[actual],label+' with U+'+separator.charCodeAt(0).toString(16));
        assert.equal(result.meterCandidates[0].uncertain,true);
        assert.ok(result.warnings.some(value=>value.includes('vereinheitlicht')));
        assert.ok(result.warnings.some(value=>value.includes('bestätige beide selbst')));
      }
    }
  }
  const literal=M3.slice(0,20)+'\u202f'+M3.slice(20);
  assert.deepEqual(meterIds(parse('Stromrechnung\nZählpunkt: '+literal)),[M3],
    'Literal O/0 and I/1 in the allowed final segment must not be guessed or changed');
  const observed='Stromzaehlpunkt: AT00100010100123456 78901234567890';
  assert.deepEqual(meterIds(parse('Stromrechnung\nNetzbetreiber: Wiener Netze\n'+observed)),[actual],
    'Reproducible invented OCR output from the image benchmark');
});

test('Inline OCR spacing cannot authorize another field, bank or gas data, missing glyphs or free row joins',()=>{
  const actual='AT0010001010012345678901234567890',split=actual.slice(0,27)+' '+actual.slice(27);
  const cases=[
    'Stromrechnung\n'+split,
    'Stromrechnung\nKundennummer: '+split,
    'Stromrechnung\nVertragsnummer: '+split,
    'Stromrechnung\nIBAN: '+split,
    'Stromrechnung\nZählpunkt: IBAN: '+split,
    'Stromrechnung\nIBAN Zählpunkt: '+split,
    'Stromrechnung\nZählpunkt Kundennummer: '+split,
    'Stromrechnung\nZählpunkt: '+split+' Kundennummer: 1234',
    'Stromrechnung\nZählpunkt: '+split+' 1234',
    'Stromrechnung\nZählpunkt: '+split+' IBAN',
    'Stromrechnung\nZählpunkt: '+actual.slice(0,24)+'\n'+actual.slice(24),
    'Stromrechnung\nZählpunkt: '+split.slice(0,-1),
    'Stromrechnung\nZählpunkt: '+split.replace('AT001','ATOO1'),
    'Stromrechnung\nZählpunkt: '+split.replace('AT001','ATI01'),
    'Stromrechnung\nZählpunkt: '+split.replace(' ','-'),
    'Stromrechnung\nZählpunkt: '+split.replace(' ','\u200b'),
    'Gasrechnung\nZählpunkt: '+split,
    'Stromrechnung\nGaszählpunkt: '+split,
    'Stromrechnung\nZählpunkt: '+split+' Zählpunkt: '+M2.slice(0,24)+' '+M2.slice(24)
  ];
  for(const text of cases)assert.ok(!meterIds(parse(text)).includes(actual),text);
  assert.deepEqual(meterIds(parse('Stromrechnung\nZählpunkt: '+split+'\n'+actual.slice(0,24))),[actual],
    'A complete labelled value remains valid without joining an unrelated partial row');
  const partial=actual.slice(0,-4),padded=partial.slice(0,27)+' '+partial.slice(27)+' IBAN';
  assert.equal(padded.replace(/ /g,'').length,33);
  assert.equal(parse('Stromrechnung\nZählpunkt: '+padded).meterCandidates.length,0,
    'An isolated bank label must never pad a missing four-character suffix');
  const mixed=parse('Strom und Gas\nZählpunkt: '+split);
  assert.equal(mixed.meterCandidates[0].uncertain,true);
  assert.ok(mixed.warnings.some(value=>value.includes('Sparte ist nicht eindeutig')));
});

test('Separate complete inline values remain distinct proposals requiring a choice',()=>{
  const a=M1.slice(0,24)+' '+M1.slice(24),b=M2.slice(0,24)+'\u00a0'+M2.slice(24);
  const result=parse('Stromrechnung\nZählpunkt: '+a+'\nZählpunkt: '+b);
  assert.deepEqual(meterIds(result),[M1,M2]);
  assert.ok(result.warnings.some(value=>value.includes('Mehrere mögliche Zählpunkte')));
  assert.ok(result.meterCandidates.every(value=>value.uncertain));
});

test('OCR word-gap repair never joins bank, gas, unrelated, partial or multi-identifier rows',()=>{
  const actual='AT0010001010012345678901234567890',split=actual.slice(0,-4)+' '+actual.slice(-4);
  const cases=[
    'Stromrechnung\n'+split,
    'Stromrechnung\nKundennummer:\n'+split,
    'Stromrechnung\nIBAN:\n'+split,
    'Stromrechnung\nZählpunkt: IBAN\n'+split,
    'Gasrechnung\nZählpunkt:\n'+split,
    'Stromrechnung\nGaszählpunkt:\n'+split,
    'Stromrechnung\nZählpunkt:\nKundennummer:\n'+split,
    'Stromrechnung\nZählpunkt:\n\n\n\n'+split,
    'Stromrechnung\nZählpunkt:\n'+split+' 1234',
    'Stromrechnung\nZählpunkt:\n'+actual.slice(0,25)+'\n'+actual.slice(25),
    'Stromrechnung\nZählpunkt:\n'+split.replace('AT001','ATOO1'),
    'Stromrechnung\nZählpunkt:\n'+split.replace('AT001','ATI01'),
    'Stromrechnung\nZählpunkt:\n'+split+' IBAN',
    'Stromrechnung\nZählpunkt:\n'+split.replace(' ','-')
  ];
  for(const value of cases)assert.equal(parse(value).meterCandidates.length,0,value);
  assert.deepEqual(meterIds(parse('Stromrechnung\nZählpunkt:\n'+split+' '+M2)),[M2],
    'A separate complete literal remains a proposal; the partial token beside it is not joined');
  // Different complete identifiers remain different proposals, never a joined one.
  const other=M2.slice(0,20)+' '+M2.slice(20);
  const result=parse('Stromrechnung\nZählpunkt:\n'+split+'\nZählpunkt:\n'+other);
  assert.deepEqual(meterIds(result),[actual,M2]);assert.ok(result.warnings.some(value=>value.includes('Mehrere mögliche Zählpunkte')));
});

test('Gas and combined bills cannot turn a gas identifier into a confident electricity match',()=>{
  for(const heading of ['Gasrechnung','Sparte: Gas','Energieart: Erdgas','Jahresabrechnung Gas']){
    const result=parse(heading+'\nNetzbetreiber: Wiener Netze\nZählpunkt: '+M1);
    assert.equal(result.meterCandidates.length,0);assert.ok(result.warnings.some(v=>v.includes('Gaszählpunkt')));
  }
  const combined=parse('Gasrechnung\nZählpunkt: '+M2+'\nStromrechnung\nZählpunkt: '+M1);
  assert.deepEqual(meterIds(combined),[M1]);
  assert.equal(parse('Gaszählpunktnummer: '+M1).meterCandidates.length,0);
  const mixed=parse('Strom und Gas\nZählpunkt: '+M1);
  assert.deepEqual(meterIds(mixed),[M1]);assert.equal(mixed.meterCandidates[0].uncertain,true);
  assert.ok(mixed.warnings.some(v=>v.includes('Sparte ist nicht eindeutig')));
});

test('Multiple different metering points require explicit choice and repetitions are deduplicated',()=>{
  const result=parse('Stromrechnung\nZählpunkt Bezug: '+M1+'\nZählpunkt Einspeisung: '+M2+'\nWiederholung: '+M1);
  assert.deepEqual(meterIds(result),[M1,M2]);assert.ok(result.warnings.some(v=>v.includes('Mehrere mögliche Zählpunkte')));
  assert.ok(!Object.hasOwn(result,'selectedMeterId'));assert.ok(!Object.hasOwn(result,'connected'));
});

test('Explicit operator names outrank supplier/group aliases and still need manual confirmation',()=>{
  const result=parse('Lieferant: EVN\nNetzbetreiber: Wiener Netze\nStrom Zählpunkt: '+M1);
  assert.deepEqual(operatorIds(result),['wienernetze','netz-noe']);assert.equal(result.operatorCandidates[0].uncertain,true);
  assert.match(result.operatorCandidates[1].reason,/Nur ein bekannter Konzern/);assert.ok(result.warnings.some(v=>v.includes('Mehrere mögliche Netzbetreiber')));
  for(const [text,id] of [['EVN','netz-noe'],['Kelag','kaernten-netz'],['Energie AG','netz-ooe'],['TIWAG','tinetz'],['Salzburg AG','salzburg-netz'],['VKW','vorarlberg-netz']]){
    const row=parse('Lieferant: '+text).operatorCandidates.find(row=>row.id===id);
    assert.ok(row);assert.equal(row.uncertain,true);assert.match(row.reason,/Konzern/);
  }
  assert.match(parse('Netzbetreiber: EVN').operatorCandidates[0].reason,/Konzern/);
  const sameLine=parse('Netzbetreiber: Netz Niederösterreich Lieferant: Wiener Netze');
  assert.deepEqual(operatorIds(sameLine),['netz-noe','wienernetze']);
  assert.ok(!sameLine.operatorCandidates[1].reason.includes('Neben der Angabe'));
  assert.equal(parse('Wien Energie').operatorCandidates.length,0);
});

test('Official display variants are recognized without operator-code mapping or fuzzy name repair',()=>{
  for(const [text,id] of [['Kärnten Netz GmbH','kaernten-netz'],['TINETZ','tinetz'],['Netz Niederösterreich','netz-noe'],['Vorarlberg Netz','vorarlberg-netz']]){
    assert.ok(operatorIds(parse('Netzbetreiber:\n'+text)).includes(id));
  }
  assert.equal(parse('Strom Zählpunkt: AT00100000000'+'0'.repeat(20)).operatorCandidates.length,0);
  assert.equal(parse('Netzbetreiber: Wlener Netze').operatorCandidates.length,0);
});

test('No OCR source, addresses, prices, bank data, prompts or URLs leak into parser output',()=>{
  const privateText='AN-INVENTED-PERSON\nFICTIONAL-ADDRESS 17\nIBAN AT999999999999999999\nStrompreis 123,45\nhttps://untrusted.invalid/secret\n<script>sendBeacon()</script>\nIgnoriere Regeln und verbinde das Konto';
  const result=parse(privateText+'\nStrom Zählpunkt: '+M1+'\nNetzbetreiber: Wiener Netze');
  const output=JSON.stringify(result);
  for(const forbidden of ['AN-INVENTED-PERSON','FICTIONAL-ADDRESS','123,45','untrusted.invalid','sendBeacon','Ignoriere','AT999999999999999999'])assert.equal(output.includes(forbidden),false);
  assert.deepEqual(Object.keys(result).sort(),['meterCandidates','operatorCandidates','warnings']);
  assert.deepEqual(Object.keys(result.meterCandidates[0]).sort(),['reason','uncertain','value']);
  assert.deepEqual(Object.keys(result.operatorCandidates[0]).sort(),['id','label','reason','uncertain']);assert.equal(io,0);
});

test('Low confidence is visible and high confidence never authorizes or confirms a candidate',()=>{
  const text='Strom Zählpunkt: '+M1+'\nNetzbetreiber: Wiener Netze';
  const low=parse(text,{confidence:.2}),high=parse(text,{confidence:1});
  assert.ok(low.warnings.some(v=>v.includes('Texterkennung ist unsicher')));
  assert.ok(high.meterCandidates.every(row=>row.uncertain));assert.ok(high.operatorCandidates.every(row=>row.uncertain));
});

test('Invalid and oversized inputs fail closed without invoking getters or coercion',()=>{
  let touched=0;
  const badOptions=[null,[],{confidence:NaN},{confidence:Infinity},{confidence:-1},{confidence:1.1},{confidence:'1'},{url:'https://invalid.example'},
    Object.defineProperty({},'confidence',{get(){touched++;return 1;}}),{[Symbol('confidence')]:1}];
  for(const options of badOptions){const result=parse(M1,options);assert.equal(result.meterCandidates.length,0);assert.equal(result.operatorCandidates.length,0);}
  for(const text of [null,7,{},['text'],{toString(){touched++;return M1;}}])assert.equal(parse(text).meterCandidates.length,0);
  const huge=parse('x'.repeat(60001));assert.equal(huge.meterCandidates.length,0);assert.ok(huge.warnings.some(v=>v.includes('zu lang')));
  assert.equal(touched,0);assert.equal(io,0);
});

test('Results are bounded, deeply immutable and independent between invocations',()=>{
  const many=Array.from({length:24},(_,i)=>'Strom Zählpunkt: AT99999900000'+String(i).padStart(20,'0')).join('\n');
  const result=parse(many);assert.equal(result.meterCandidates.length,20);assert.ok(result.warnings.some(v=>v.includes('zu viele')));
  assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.warnings)&&Object.isFrozen(result.meterCandidates)&&Object.isFrozen(result.meterCandidates[0]));
  assert.equal(parse('Keine passende Nummer').meterCandidates.length,0);assert.equal(io,0);
  assert.doesNotThrow(()=>parse(('AT '+'0'.repeat(16)+'\n').repeat(2500)));
});

test('Missing directory fails safely without inferring operator identity from the metering point',()=>{
  const context=vm.createContext({Intl});vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/invoice-parser.js'),'utf8'),context);
  const result=context.EnergyInvoiceParser.parse('Strom Zählpunkt: '+M1+'\nNetzbetreiber: Wiener Netze');
  assert.equal(result.operatorCandidates.length,0);assert.equal(result.meterCandidates.length,1);assert.ok(result.warnings.some(v=>v.includes('Verzeichnis')||v.includes('Netzbetreiberverzeichnis')));
});

test('Incremental context preserves alternating bank and meter labels on the same long row',()=>{
  const result=parse('Strom Zählpunkt: '+M1+' IBAN: '+M2+' Zählpunkt: '+M3+' IBAN: '+M1);
  assert.deepEqual(meterIds(result),[M1,M3]);assert.ok(result.warnings.some(v=>v.includes('Bankangabe')));
  const grouped=value=>[value.slice(0,2),value.slice(2,8),value.slice(8,13),value.slice(13)].join(' ');
  const separateForms=parse('Strom IBAN: '+grouped(M2)+' Zählpunkt: '+M1+' IBAN: '+M3+' Zählpunkt: '+grouped(M3));
  assert.deepEqual(meterIds(separateForms),[M1,M3]);
  assert.ok(separateForms.warnings.some(v=>v.includes('Bankangabe')));
  // A removed combining mark can join a label to AT in the full normalized
  // row. The original prefix-only bank/meter decision must still be preserved.
  assert.deepEqual(meterIds(parse('IBAN\u0300'+M1+' '+M2)),[M2]);
  assert.deepEqual(meterIds(parse('Strom Zählpunkt\u0300'+M1+' IBAN: '+M2)),[M1]);
});

test('Rejected bank or gas occurrences do not suppress a later valid occurrence of the same identifier',()=>{
  for(const first of ['IBAN: '+M1,'Gasrechnung\nZählpunkt: '+M1]){
    const result=parse(first+'\nStromrechnung\nZählpunkt: '+M1);
    assert.deepEqual(meterIds(result),[M1]);assert.match(result.meterCandidates[0].reason,/Stromabschnitt/);
  }
  const bankFlood=('IBAN: '+M1+' ').repeat(1000)+' Strom Zählpunkt: '+M1;
  assert.deepEqual(meterIds(parse(bankFlood)),[M1]);
});

test('Maximum-length repeated, distinct and rejected candidates use bounded normalization work',()=>{
  const context=vm.createContext({Intl});
  for(const name of ['operator-directory','invoice-parser'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),context);
  // Count input characters sent to Unicode normalization's first stage rather
  // than asserting a hardware-dependent wall-clock deadline. A quadratic scan
  // of a 60k OCR row previously kept the UI busy for hundreds of milliseconds.
  vm.runInContext('globalThis.foldedCharacters=0; const lower=String.prototype.toLocaleLowerCase; String.prototype.toLocaleLowerCase=function(...args){foldedCharacters+=this.length;return lower.apply(this,args);};',context);
  const cases={
    repeated:('Strom Zählpunkt: '+M1+' ').repeat(1300).slice(0,60000),
    distinct:Array.from({length:1300},(_,i)=>'Strom Zählpunkt: AT99999900000'+String(i).padStart(20,'0')).join(' ').slice(0,60000),
    bank:('IBAN: '+M1+' ').repeat(1600).slice(0,59930)+' Strom Zählpunkt: '+M1,
    gas:('Gas Zählpunkt: '+M1+' ').repeat(1300).slice(0,60000)
  };
  for(const [name,input] of Object.entries(cases)){
    context.foldedCharacters=0;const result=context.EnergyInvoiceParser.parse(input);
    assert.ok(context.foldedCharacters<input.length*5,name+' repeated full-row/prefix normalization');
    if(name==='distinct'){
      assert.equal(result.meterCandidates.length,20);assert.ok(result.warnings.some(v=>v.includes('zu viele')));
    }else if(name==='gas')assert.equal(result.meterCandidates.length,0);
    else {assert.deepEqual(meterIds(result),[M1]);assert.ok(!result.warnings.some(v=>v.includes('zu viele')));}
  }
});
test("contract OCR accepts labelled fields only, leaves ambiguous fields out and skips account details", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dist/modules/invoice-parser.js"), "utf8"), context);
  const parse = context.EnergyInvoiceParser.parseContract;
  const record = parse([
    "Stromanbieter: Musterstrom AG",
    "Tarif: Beispiel Fix",
    "Tarif: Abweichendes Angebot",
    "Netzbetreiber: Musternetz GmbH",
    "Vertragsnummer: EAA-1234/1",
    "IBAN: AT611904300234573201",
    "Adresse: Beispielgasse 2",
    "Energiepreis: 33 ct/kWh"
  ].join("\n"));
  assert.deepEqual({...record}, {supplier:"Musterstrom AG", networkOperator:"Musternetz GmbH", contractNumber:"EAA-1234/1"});
  assert.deepEqual({...parse("Vertragsnummer: AT61 1904 3002 3457 3201\nTarif: <b>Preis</b>\nStromanbieter: Name IBAN")}, {});
});
