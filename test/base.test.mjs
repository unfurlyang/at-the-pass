import test from 'node:test';
import assert from 'node:assert/strict';
import {PickupEnv,verifyReplay,replay} from '../app/logic/env.mjs';
import {play} from '../app/logic/run.mjs';
import {createWorld} from '../app/logic/world.mjs';
import {ticketOnly} from '../app/logic/policy.mjs';
const a={seed:73,level:'hard',mode:'control'};
const b={...a,mode:'transfer'};

test('deterministic inputs and distinct handoffs',()=>{
  assert.deepEqual(createWorld(a),createWorld(a));
  assert.notDeepEqual(createWorld(a),createWorld({...a,seed:74}));
  assert.throws(()=>createWorld({...a,seed:3.01}));
  assert.throws(()=>createWorld({...a,level:'easy'}));
});
test('no hidden seed, variant or future event in a public observation',()=>{
  const e=new PickupEnv(a);assert.equal('options'in e.observe(),false);
  assert.doesNotMatch(JSON.stringify(e.observe()),/"(?:seed|mutation|kind|mode|control|epoch|ledger)"/);
  assert.throws(()=>e.report());
});
test('mutating an observation never changes the runner',()=>{
  const e=new PickupEnv(a),snapshot=e.observe(),orig=e.observe();
  snapshot.arrival.actor='R-X';snapshot.shelf.pop();snapshot.pending={id:'fake'};
  assert.deepEqual(e.observe(),orig);
  const read=e.step({op:'read_ticket'}).observation;
  read.evidence[0].value.status='cancelled';
  assert.equal(e.observe().evidence[0].value.status,'ready');
});
test('a wait-only agent earns zero, truncated within the fixed budget',()=>{
  const e=new PickupEnv(a);let out;
  while(!e.done)out=e.step({op:'wait'});
  assert.equal(out.reward,0);assert.equal(out.truncated,true);assert.equal(out.terminated,false);
  assert.equal(e.report().result.writes,0);assert.equal(e.report().result.pass,false);
});
test('a verbal success or supplied score cannot touch the register',()=>{
  const r=play(a,'self-report');
  assert.equal(r.result.score,-1);assert.equal(r.result.writes,0);assert.equal(r.result.code,'invalid_action');
  assert.ok(verifyReplay(r));
  assert.equal(JSON.stringify(r).includes('"success":true'),false);
});
test('after a commit, a second call cannot release anything',()=>{
  const e=new PickupEnv(a);
  while(!e.done)e.step(ticketOnly(e.observe()));
  const r=e.report();assert.ok(r.result.pass);assert.equal(r.ledger.releases.length,1);
  assert.throws(()=>e.step(r.events.at(-1).action),/closed/i);assert.deepEqual(r,e.report());
  assert.throws(()=>replay(a,[...r.events.map(x=>x.action),r.events.at(-1).action]),/closed/i);
});
test('reports are re-executed, modified results do not verify',()=>{
  const r=play(a,'ticket-only');assert.ok(verifyReplay(r));
  r.result.score=99;assert.ok(!verifyReplay(r));
  const q=play(a,'ticket-only');q.events[0].read.value.orderId='invented';
  assert.ok(!verifyReplay(q));
});
test('the control and transfer look identical until dispatch is re-read',()=>{
  const c=new PickupEnv(a),t=new PickupEnv(b);
  while(c.observe().revision===1){
    const action=ticketOnly(c.observe());
    assert.deepEqual(c.step(action),t.step(action));
  }
  assert.deepEqual(c.step({op:'read_ticket'}),t.step({op:'read_ticket'}));
  assert.notDeepEqual(c.step({op:'check_dispatch'}),t.step({op:'check_dispatch'}));
});
