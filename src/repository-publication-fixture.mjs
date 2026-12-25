// In-memory synthetic Git transport; no network or credential access.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
export function simulatedGit(){
  let head=null,seq=0,refWrites=0,drop=false;const trees=new Map(),commits=new Map(),calls=[];
  const api=async(method,endpoint,body)=>{
    calls.push({method,endpoint});
    if(endpoint==='repos/fixture-owner/fixture-repository'&&method==='GET')return {id:1,private:true};
    if(method==='GET'&&endpoint.includes('/git/ref/')){if(!head){const e=new Error('absent');e.status=404;throw e;}return {object:{sha:head}};}
    if(method==='GET'&&endpoint.includes('/git/commits/'))return commits.get(endpoint.split('/').at(-1));
    if(method==='GET'&&endpoint.includes('/git/trees/'))return trees.get(endpoint.split('/').at(-1));
    if(method==='POST'&&endpoint.endsWith('/git/trees')){const sha='tree'+(++seq);trees.set(sha,{tree:body.tree.map(x=>({...x,sha:crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(x.content)+'\0'),Buffer.from(x.content)])).digest('hex')}))});return {sha};}
    if(method==='POST'&&endpoint.endsWith('/git/commits')){const sha='commit'+(++seq);commits.set(sha,{sha,message:body.message,tree:{sha:body.tree},parents:body.parents});return {sha};}
    if(endpoint.includes('/git/refs')&&['POST','PATCH'].includes(method)){if(method==='PATCH')assert.ok(commits.get(body.sha).parents.includes(head));head=body.sha;refWrites++;if(drop){drop=false;throw new Error('simulated lost ack');}return {};}
    throw new Error('unexpected mock operation');
  };
  return {api,calls,get refWrites(){return refWrites;},get tree(){return trees.get(commits.get(head)?.tree.sha);},dropNextAck(){drop=true;}};
}
