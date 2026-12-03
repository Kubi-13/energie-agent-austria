'use strict';
const {createTestServer}=require('./server.cjs');
const {PrivateBrowser}=require('./browser.cjs');
const {createWindowsHistoryAdapter}=require('./windows-history.cjs');
require('../dist/modules/day-analysis.js');
const simulation=process.argv.includes('--simulation');
const installed=process.argv.includes('--installed');
if(process.argv.slice(2).some(arg=>!['--simulation','--installed'].includes(arg))){console.error('Unbekannte Startoption.');process.exit(1);}
const browser=new PrivateBrowser({installed});
const exampleSelection={account:'0',meter:'AT'+'0'.repeat(25)+'DEMO00'};
const reader=simulation?{async open(){},async clear(){},async detect(){return {...exampleSelection};},async read(date,expected){
  if(expected?.account!==exampleSelection.account||expected?.meter!==exampleSelection.meter)throw new Error('selection-changed');
  const day=globalThis.EnergyDayAnalysis.example();if(day.date!==date)throw new Error('portal-unavailable');
  return {day,meterSuffix:'DEMO00'};
}}:browser;
let server,ending=false,expiry;
async function finish(){if(ending)return;ending=true;clearTimeout(expiry);await server?.close();try{await browser.close();console.log('Privater Test beendet. Temporäres Browserprofil entfernt.');process.exitCode=0;}catch{console.error('Test beendet; temporäres Profil konnte nicht vollständig entfernt werden. Anleitung beachten.');process.exitCode=1;}}
(async()=>{
  const storageAvailable=installed&&!simulation;
  const storageAdapter=storageAvailable?createWindowsHistoryAdapter():undefined;
  server=await createTestServer({reader,simulation,onClose:finish,storageAdapter,storageAvailable});
  await browser.launch(server.url);
  expiry=setTimeout(finish,45*60*1000);
  console.log(simulation?'Lokaler Sicherheitstest: ausschließlich erfundene Werte.':'Privater Portaltest geöffnet. Anmeldung erfolgt nur durch dich im gesonderten Portalfenster.');
  console.log('Zum Beenden die Schaltfläche „Test beenden“ verwenden. Keine Zugangsdaten in dieses Fenster eingeben.');
  browser.child.once('exit',()=>finish());
})().catch(async()=>{console.error('Test konnte nicht gestartet werden. Aktuelles Chrome/Edge und Node.js 24 erforderlich.');await finish();process.exitCode=1;});
process.on('SIGINT',finish);process.on('SIGTERM',finish);
