// Entirely synthetic. This is not a live board or a private source export.
import {canonical,hash} from './proposal-contract.mjs';
export function historyFixture(){
  const reference={reference_id:'fixture:ref:early',issuing_brain_id:'brain:synthetic:1',source_type:'fixture:original-turn',original_turn_id:'fixture-turn-early',decision_id:'fixture:decision:early',artifact_id:'fixture:artifact:history',artifact_revision:'sha256:'+hash('synthetic artifact'),relation:'reported_source_for_decision'};
  const make=(id,type,task_id,payload,n)=>({id,ts:`2026-12-02T00:00:${String(n).padStart(2,'0')}.000Z`,actor:'fixture-owner',task_id,type,payload});
  const events=[
    make('e1','task_created','palette',{title:'Choose a palette',column:'backlog',description:'Retain exact original references.',decision:{question:'Which approach?',options:['early','revised'],outcome:'early',privateBody:'SYNTHETIC-PRIVATE-DECISION'},references:[reference],attachments:[{body:'SYNTHETIC-PRIVATE-ATTACHMENT',nested:{uri:'silicon://fixture-device/private'}}]},1),
    make('e2','task_moved','palette',{to:'done',reason:'Early decision accepted for the prototype.'},2),
    make('e3','task_moved','palette',{to:'in_progress',reason:'Reopened after verification found missing behavior.'},3),
    make('e4','task_updated','palette',{decision:{question:'Which approach?',options:['early','revised'],outcome:'revised',attachment:{body:'SYNTHETIC-NESTED-BODY'}},description:'The revised decision supersedes the early choice.'},4),
    make('e5','task_created','held-task',{title:'Inspect portable routing',column:'backlog'},5),
    make('e6','task_updated','held-task',{description:'Use silicon://fixture-device/private',privateBody:'SYNTHETIC-PRIVATE-BODY'},6),
    make('e7','task_created','clean-task',{title:'Continue independent clean work',column:'done',description:'This history remains available while another item is held.'},7),
    make('private-event','task_comment','palette',{body:'SYNTHETIC-PRIVATE-EVENT'},8)
  ];
  const paths=[['title','column','description','decision.question','decision.options','decision.outcome'],['to','reason'],['to','reason'],['decision.question','decision.options','decision.outcome','description'],['title','column'],['description'],['title','column','description']];
  const reviews=Object.fromEntries(events.slice(0,7).map((e,i)=>[e.id,{sourceDigest:hash(canonical(e)),publicExistence:true,disposition:'reviewed',edition:i===0||i===3?'sanitized':'reviewed',paths:paths[i],referenceIndexes:i===0?[0]:[],...(i===3?{supersedes:'e1'}:{}),publicNotice:i===0||i===3?'Private attachments omitted.':''}]));
  return {schema:'hapa.reviewed-history-preview/v1',config:{id:'synthetic-history',name:'Synthetic mixed legacy history',columns:[{id:'backlog',label:'Backlog'},{id:'in_progress',label:'In progress'},{id:'done',label:'Done'}]},events,reviews,
    binding:{repository:'fixture-owner/fixture-repository',repositoryId:'1',branch:'hapa-board'},
    referenceBindings:{'brain:synthetic:1':{ownerVerified:true,resolverVerified:true}}};
}
