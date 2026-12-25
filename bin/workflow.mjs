#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { appendEvent, getProjectState } from '../src/overwatch-core.mjs';
const [command, project, file] = process.argv.slice(2);
try {
  if (command === 'inspect') {
    const s = await getProjectState(project);
    console.log(JSON.stringify({ok:true,project:s.project,workflow:s.workflow,planning:s.planning,tasks:s.tasks.map(t => ({id:t.id,title:t.title,column:t.column,workTracks:t.workTracks,dependsOn:t.dependsOn,dependencyGates:t.dependencyGates,verification:t.verification,decision:t.decision,nextAction:t.nextAction,workflow:t.workflow}))},null,2));
  } else if (command === 'append' && file) {
    const event = JSON.parse(await readFile(file,'utf8'));
    if (!event.id || !event.actor) throw new Error('Stable event ID and actor required');
    console.log(JSON.stringify({ok:true,event:await appendEvent(project,event)},null,2));
  } else {
    throw new Error('Usage: node bin/workflow.mjs inspect <project> | append <project> <event.json>. Same append-only owner gate as API/UI; no task execution.');
  }
} catch(error) { console.log(JSON.stringify({ok:false,error:error.message}));process.exitCode=1; }
