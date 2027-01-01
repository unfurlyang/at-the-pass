import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fromTable,updateOption} from '../app/logic/learner.mjs';
import {play} from '../app/logic/run.mjs';
import {benchmark,PARTS,POLICIES} from '../tools/benchmark.mjs';
import {TRAIN,fit} from '../tools/train.mjs';
import weights from '../app/logic/weights.mjs';

test('a stopped learner gets zero instead of a scripted rescue',()=>{
  const o={seed:142511,level:'hard'};
  const r=play(o,fromTable({}));
  assert.equal(r.result.code,'stop');
  assert.equal(r.result.score,0);
  assert.equal(r.result.steps,3);
});
test('changing the table changes actual behavior',()=>{
  const q=structuredClone(weights.q);
  const key='ready/bound/unknown';
  q[key].duplicate=2;
  const o={seed:52101,level:'easy'};
  assert.equal(play(o,'learned').result.code,'release');
  assert.equal(play(o,fromTable(q)).result.code,'wrong_duplicate');
});
test('the discount covers every step of an option including the commit',()=>{
  const q={k:{m:0}};
  updateOption(q,'k','m',1,0,3,{alpha:1,gamma:0.9});
  assert.equal(q.k.m,0.81);
  updateOption(q,'k','m',0,0.5,1,{alpha:1,gamma:0.9});
  assert.equal(q.k.m,0.45);
});
test('training on a fixed action stream is deterministic',()=>{
  const config={...TRAIN,count:80,window:20};
  const a=fit(config);assert.deepEqual(fit(config),a);assert.equal(a.curve.length,4);
  assert.ok(Object.keys(a.q).length>=5);
});
test('training excludes late events and shares no test seeds',()=>{
  assert.ok(!weights.config.levels.includes('hard'));
  assert.throws(()=>benchmark({start:weights.config.start-2,count:3}),/overlaps/);
  const sample=benchmark({start:3258666,count:9});
  for(const k of PARTS){
    assert.equal(sample.byPolicy.learned[k].passed,9);
    assert.equal(sample.byPolicy.verified[k].passed,9);
    assert.equal(sample.byPolicy['self-report'][k].passed,0);
    assert.equal(sample.byPolicy.idle[k].passed,0);
  }
});
test('all cells in the published measurement reconcile',()=>{
  const d=JSON.parse(readFileSync(new URL('../evidence/heldout.json',import.meta.url)));
  assert.deepEqual(Object.keys(d.byPolicy),POLICIES);
  for(const policy of POLICIES){
    assert.deepEqual(Object.keys(d.byPolicy[policy]),PARTS);
    for(const s of Object.values(d.byPolicy[policy])){
      assert.equal(s.n,d.test.count);
      assert.equal(s.n,Object.values(s.codes).reduce((a,b)=>a+b,0));
      assert.equal(s.n,s.verifiedReplays);
      assert.equal(s.passed,s.writes);
      assert.equal(s.blockedReleases,s.codes.unsafe_release??0);
    }
  }
});
