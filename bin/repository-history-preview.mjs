#!/usr/bin/env node
// Explicit local files only. Never loads live bindings or calls a publisher.
import fs from 'node:fs/promises';
import path from 'node:path';
import {previewReviewedHistory} from '../src/repository-history.mjs';
const [input,target]=process.argv.slice(2);
try{
  if(!input)throw new Error('Usage: repository-history-preview.mjs <reviewed-bundle.json> [local-output-directory]');
  const file=await fs.open(input,'r');let raw;try{const st=await file.stat();if(!st.isFile()||st.size>1024*1024)throw new Error('input_limit');const b=Buffer.alloc(st.size+1);const {bytesRead}=await file.read(b,0,b.length,0);if(bytesRead!==st.size)throw new Error('input_changed');raw=b.subarray(0,bytesRead).toString('utf8');}finally{await file.close();}
  const result=previewReviewedHistory(JSON.parse(raw));
  if(target){await fs.mkdir(target,{recursive:true});for(const [name,body]of Object.entries(result.files)){
    const dest=path.join(target,name);await fs.writeFile(dest+'.tmp',body,{flag:'wx'});await fs.rename(dest+'.tmp',dest);
  }}
  console.log(JSON.stringify({ok:true,dryRun:true,network:false,bytes:result.bytes,digest:result.digest,history:result.board.history.length,publicHolds:result.board.publicHolds.length}));
}catch{console.log(JSON.stringify({ok:false,error:'history_preview_failed; inspect the local reviewed input'}));process.exitCode=1;}
