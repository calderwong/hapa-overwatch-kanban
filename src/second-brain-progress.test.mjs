import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageGate } from '../public/second-brain-progress.js';
const scope = 'example-chatgpt-active-and-archive';
const cutoff = '2026-12-19T22:00:00Z';
const clean = {expected:100,matched:100,missing:0,extra:0,duplicate:0,mismatch:0,unchecked:0,listingComplete:true,cutoff,scope,evidence:'recovery/run-1',independent:{result:'verified',evidence:'independent/run-A',scope,cutoff,expected:100,matched:100}};
test('matching IDs and totals cannot hide a stored body mismatch',()=>assert.equal(coverageGate({...clean,mismatch:1}),'Gaps found'));
test('same total cannot hide a missing and extra chat',()=>assert.equal(coverageGate({...clean,missing:1,extra:1}),'Gaps found'));
test('duplicates and unevaluated turns prevent pass',()=>{
  assert.equal(coverageGate({...clean,duplicate:1}),'Gaps found');
  assert.equal(coverageGate({...clean,unchecked:1}),'Partial');
});
test('source count/cutoff cannot be inferred from a partial listing',()=>{
  assert.equal(coverageGate({...clean,listingComplete:false}),'Partial');
  assert.equal(coverageGate({...clean,expected:null}),'Partial');
  assert.equal(coverageGate({...clean,cutoff:null}),'Not verified');
});
test('worker cannot certify their own evidence as an independent result',()=>{
  assert.equal(coverageGate({...clean,independent:null}),'Awaiting independent check');
  assert.equal(coverageGate({...clean,independent:{...clean.independent,evidence:clean.evidence}}),'Awaiting independent check');
  assert.equal(coverageGate({...clean,independent:{...clean.independent,scope:'wrong-cohort'}}),'Awaiting independent check');
  assert.equal(coverageGate({...clean,independent:{...clean.independent,matched:99}}),'Awaiting independent check');
});
test('a reconciled scope with independent evidence can pass',()=>assert.equal(coverageGate(clean),'Verified'));
