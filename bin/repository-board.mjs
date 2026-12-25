#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {bindings,syncRepository,repositorySyncStatus,controlRepositorySync} from '../src/repository-sync.mjs';
import {exportRepositoryBoard} from '../src/repository-board.mjs';
const [command,project,target]=process.argv.slice(2);
try {
  let result;
  if(command==='status')result=await repositorySyncStatus(project);
  else if(['pause','resume','retry'].includes(command))result=await controlRepositorySync(project,command);
  else if(command==='sync')result=await syncRepository(project);
  else if(command==='export'){
    const b=(await bindings()).bindings.find(b=>b.project===project);if(!b)throw new Error('Configure reviewed repository binding first');
    const snapshot=await exportRepositoryBoard(project,b);if(target){await fs.mkdir(target,{recursive:true});for(const [name,body] of Object.entries(snapshot.files))await fs.writeFile(path.join(target,name),body);}
    result={dryRun:!target,bytes:snapshot.bytes,digest:snapshot.digest,watermark:snapshot.watermark,files:Object.keys(snapshot.files)};
  }else throw new Error('Usage: repository-board.mjs status|sync|pause|resume|retry <project> OR export <project> [output-directory]');
  console.log(JSON.stringify({ok:!['held','locked','retry-wait','daily-limit','retention-limit'].includes(result.status),result},null,2));if(['held','locked','retry-wait','daily-limit','retention-limit'].includes(result.status))process.exitCode=1;
}catch(e){console.log(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
