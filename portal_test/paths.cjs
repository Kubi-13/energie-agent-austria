/* Local runtime data only. Installed builds never write into their program directory. */
'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const PROJECT_ROOT=path.resolve(__dirname,'..');
const unavailable=()=>new Error('portal-unavailable');
const samePath=(left,right)=>process.platform==='win32'?left.toLowerCase()===right.toLowerCase():left===right;

// Pure selection: the installed launcher supplies LOCALAPPDATA from Windows KnownFolder.
// No URL, web request, or user-supplied profile path can change the fixed descendants.
function storageLayout({installed=false,platform=process.platform,localAppData,projectRoot=PROJECT_ROOT}={}){
  if(typeof installed!=='boolean')throw unavailable();
  if(!installed)return {anchor:projectRoot,parts:['private','portal-test'],strictAnchor:false};
  if(platform!=='win32'||typeof localAppData!=='string'||localAppData.length>512||
      !/^[A-Za-z]:\\/.test(localAppData)||/[\x00-\x1f<>"|?*\/]/.test(localAppData)||
      path.win32.normalize(localAppData)!==localAppData)throw unavailable();
  const parts=localAppData.slice(3).split('\\');
  if(parts.some(part=>!part||part==='.'||part==='..'||/[. :]$|:/.test(part)||
      /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(part)))throw unavailable();
  return {anchor:localAppData,parts:['EnergieAgentAustria','portal-test'],strictAnchor:true};
}

function createProfileStore({installed=false}={}){
  // Capture the layout once. Environment changes cannot retarget later cleanup.
  const layout=storageLayout({installed,localAppData:process.env.LOCALAPPDATA});
  async function root(create=false){
    let current=await fs.realpath(layout.anchor);
    if(layout.strictAnchor&&(!samePath(current,layout.anchor)||(await fs.lstat(layout.anchor)).isSymbolicLink()))throw unavailable();
    for(const part of layout.parts){
      const expected=path.join(current,part);
      // Each parent is checked before a child is created; recursive mkdir could follow links.
      if(create){try{await fs.mkdir(expected);}catch(error){if(error.code!=='EEXIST')throw unavailable();}}
      const actual=await fs.realpath(expected);
      if(!samePath(actual,expected))throw unavailable();
      const stat=await fs.lstat(expected);
      if(stat.isSymbolicLink()||!stat.isDirectory())throw unavailable();
      current=actual;
    }
    return current;
  }
  async function remove(profile){
    const base=await root(),actual=await fs.realpath(profile),stat=await fs.lstat(profile);
    // Exactly one run directory: no root erasure, parent traversal, aliases or nested target.
    if(!samePath(path.resolve(profile),actual)||stat.isSymbolicLink()||!stat.isDirectory()||
        !samePath(path.dirname(actual),base)||!/^run-[A-Za-z0-9_-]+$/.test(path.basename(actual)))throw unavailable();
    await fs.rm(actual,{recursive:true,maxRetries:4,retryDelay:250});
  }
  return Object.freeze({root,remove});
}
module.exports={storageLayout,createProfileStore};
