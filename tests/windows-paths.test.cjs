'use strict';
/* Disposable local fixtures only. No account data, installed files or real user profile touched. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {storageLayout,createProfileStore}=require('../portal_test/paths.cjs');
const PROJECT=path.resolve(__dirname,'..');

test('Installed runtime chooses only the fixed non-roaming local descendants',()=>{
  const result=storageLayout({installed:true,platform:'win32',localAppData:'C:\\Users\\Synthetic User\\AppData\\Local',projectRoot:'C:\\Program Files\\Energie Agent Austria'});
  assert.deepEqual(result,{anchor:'C:\\Users\\Synthetic User\\AppData\\Local',parts:['EnergieAgentAustria','portal-test'],strictAnchor:true});
  const source=storageLayout({installed:false,platform:'win32',projectRoot:'C:\\source',localAppData:'malicious ignored setting'});
  assert.deepEqual(source,{anchor:'C:\\source',parts:['private','portal-test'],strictAnchor:false});
});

test('Installed storage rejects UNC/device/relative/ambiguous paths and unsupported platforms',()=>{
  for(const localAppData of [undefined,null,'','C:relative','C:\\','\\\\server\\share','\\\\?\\C:\\Users\\x',
    'C:/Users/x','C:\\Users\\x\\..\\Local','C:\\Users\\.\\Local','C:\\Users\\x\\',
    'C:\\Users\\x.','C:\\Users\\x ','C:\\Users\\CON','C:\\Users\\LPT1.txt',
    'C:\\Users\\x:stream','C:\\Users\\x\n','C:\\Users\\*','C:\\Users\\a"b','C:\\'+ 'x'.repeat(513)]){
    assert.throws(()=>storageLayout({installed:true,platform:'win32',localAppData}),/portal-unavailable/,String(localAppData));
  }
  assert.throws(()=>storageLayout({installed:true,platform:'linux',localAppData:'C:\\Users\\x'}),/portal-unavailable/);
  for(const installed of ['true',1,null])assert.throws(()=>createProfileStore({installed}),/portal-unavailable/);
});

async function fixture(t){
  const base=path.join(PROJECT,'private');await fs.mkdir(base,{recursive:true});
  const canonical=await fs.realpath(base);assert.equal(canonical.toLowerCase(),base.toLowerCase());
  const root=await fs.mkdtemp(path.join(canonical,'runtime-path-test-'));
  t.after(async()=>{assert.equal(path.dirname(root),canonical);await fs.rm(root,{recursive:true,force:true});});
  return root;
}
function installedAt(directory){
  const before=process.env.LOCALAPPDATA;
  try{process.env.LOCALAPPDATA=directory;return createProfileStore({installed:true});}
  finally{if(before===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=before;}
}

test('Installed profile lifecycle is fixed at creation and deletes only one owned run',async t=>{
  if(process.platform!=='win32'){t.skip('Installed Windows lifecycle uses Windows paths.');return;}
  const base=await fixture(t),local=path.join(base,'Local');await fs.mkdir(local);
  const store=installedAt(local),root=await store.root(true);
  assert.equal(root,path.join(local,'EnergieAgentAustria','portal-test'));
  const profile=await fs.mkdtemp(path.join(root,'run-'));
  const sibling=path.join(root,'keep');await fs.mkdir(sibling);await fs.writeFile(path.join(sibling,'canary.txt'),'SYNTHETIC_KEEP');
  await fs.writeFile(path.join(profile,'synthetic.txt'),'TEMPORARY');
  // installedAt already restored the environment; this store retains its original known base.
  assert.equal(await store.root(),root);
  await assert.rejects(store.remove(root),/portal-unavailable/);
  await assert.rejects(store.remove(sibling),/portal-unavailable/);
  await store.remove(profile);await assert.rejects(fs.access(profile));
  assert.equal(await fs.readFile(path.join(sibling,'canary.txt'),'utf8'),'SYNTHETIC_KEEP');
});

test('Installed storage refuses redirected local base and child junctions before creating data',async t=>{
  if(process.platform!=='win32'){t.skip('Installed Windows lifecycle uses Windows paths.');return;}
  const base=await fixture(t),outside=path.join(base,'canary'),local=path.join(base,'Local'),alias=path.join(base,'LocalAlias');
  await fs.mkdir(outside);await fs.mkdir(local);await fs.writeFile(path.join(outside,'keep.txt'),'SYNTHETIC_KEEP');
  try{await fs.symlink(local,alias,'junction');await fs.symlink(outside,path.join(local,'EnergieAgentAustria'),'junction');}
  catch(error){if(['EACCES','EPERM','ENOTSUP'].includes(error.code)){t.skip('OS does not permit the isolated junction fixture.');return;}throw error;}
  await assert.rejects(installedAt(alias).root(true),/portal-unavailable/);
  await assert.rejects(installedAt(local).root(true),/portal-unavailable/);
  await assert.rejects(fs.access(path.join(outside,'portal-test')));
  assert.equal(await fs.readFile(path.join(outside,'keep.txt'),'utf8'),'SYNTHETIC_KEEP');
});

test('Installed cleanup refuses aliases, nested directories and files named like run profiles',async t=>{
  if(process.platform!=='win32'){t.skip('Installed Windows lifecycle uses Windows paths.');return;}
  const base=await fixture(t),store=installedAt(base),root=await store.root(true);
  const profile=await fs.mkdtemp(path.join(root,'run-'));
  const nested=path.join(profile,'run-nested');await fs.mkdir(nested);
  const file=path.join(root,'run-file');await fs.writeFile(file,'SYNTHETIC_KEEP');
  await assert.rejects(store.remove(nested),/portal-unavailable/);
  await assert.rejects(store.remove(file),/portal-unavailable/);
  assert.equal(await fs.readFile(file,'utf8'),'SYNTHETIC_KEEP');
  const alias=path.join(root,'run-alias');
  try{await fs.symlink(profile,alias,'junction');}
  catch(error){if(['EACCES','EPERM','ENOTSUP'].includes(error.code)){t.skip('OS does not permit the isolated junction fixture.');return;}throw error;}
  await assert.rejects(store.remove(alias),/portal-unavailable/);
  await fs.access(nested);
});
