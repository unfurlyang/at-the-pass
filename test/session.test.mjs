import test from 'node:test';
import assert from 'node:assert/strict';
import {Session,options,comparison,seedNumber,LABELS} from '../app/session.mjs';
import {agents} from '../app/logic/agents.mjs';
import {verifyReplay} from '../app/logic/env.mjs';

test('every selectable operator has a working implementation',()=>{
  assert.deepEqual(Object.keys(LABELS).filter(x=>x!=='manual').sort(),Object.keys(agents).sort());
  for(const agent of Object.keys(agents)){
    for(const task of ['control','easy','medium','hard','transfer']){
      const trial=new Session(options(28504,task),agent);
      assert.ok(verifyReplay(trial.finish()));
    }
  }
  for(const token of [null,undefined,'',-1,4294967296,'1e3','2.1','x','9 '])assert.equal(seedNumber(token),null);
  assert.equal(seedNumber('0'),0);assert.equal(seedNumber('4294967295'),4294967295);
});
test('the live comparison finds its own first point of divergence',()=>{
  const pair=comparison(73,'learned');
  assert.equal(pair.first,12);
  assert.equal(pair.control.now.code,'release');
  assert.equal(pair.transfer.now.code,'hold');
  assert.equal(comparison(113,'idle').first,-1);
  const times=new Set(Array.from({length:16},(_,i)=>comparison(i+1011,'verified').first));
  assert.ok(times.size>=3);
});
test('take over a ticket-only run before the bad decision and branch to a hold',()=>{
  const pair=comparison(73,'ticket-only');
  const trial=pair.transfer.fork(pair.first,'manual');
  assert.throws(()=>trial.advance(),/action first/);
  while(!trial.done)trial.advance(agents.verified(trial.now));
  assert.equal(trial.report().result.code,'hold');
  assert.equal(pair.transfer.report().result.code,'unsafe_release');
  assert.throws(()=>trial.fork(-1),/step/i);
});
test('correct intent alone fails with expired proof',()=>{
  for(const mode of ['transfer','control']){
    const a=new Session(options(73,mode),'stale').finish();
    const b=new Session(options(73,mode),'verified').finish();
    assert.deepEqual(a.events.at(-1).action.decision,b.events.at(-2).action.decision);
    assert.equal(a.result.code,'unissued_proof');
    assert.equal(a.result.writes,0);
  }
});
test('visible tags alone never prove a bag was checked',()=>{
  for(const level of ['easy','medium','hard']){
    const r=new Session(options(91259,level),'shelf-only').finish();
    assert.equal(r.result.code,'unscanned_bag');assert.equal(r.result.score,-1);
  }
});
