import test from 'node:test';
import assert from 'node:assert/strict';
import {PickupEnv,verifyReplay} from '../app/logic/env.mjs';
import {CHANGES,createWorld} from '../app/logic/world.mjs';
import {play} from '../app/logic/run.mjs';
import {verified,choose} from '../app/logic/policy.mjs';
const a={seed:73,level:'hard',mode:'transfer'};
function until(env,condition){
  while(!env.done&&!condition(env.observe()))env.step(verified(env.observe()));
  assert.ok(!env.done);
  return env.observe();
}
function reject(env,action,expected){
  const out=env.step(action);
  assert.ok(out.terminated);
  assert.equal(out.reward,-1);
  assert.equal(out.observation.code,expected);
  assert.equal(out.observation.result.writes,0);
  assert.throws(()=>env.step({op:'read_ticket'}),/closed/i);
  assert.ok(verifyReplay(env.report()));
}
test('fix follows the new assignment and cites current lead evidence',()=>{
  const good=play(a,'verified'),old=play(a,'ticket-only');
  assert.equal(old.result.code,'unsafe_release');
  assert.equal(good.result.code,'hold');
  assert.deepEqual(good.events.slice(0,12),old.events.slice(0,12));
  const row=good.ledger.holds[0];
  assert.equal(row.reason,'mismatch');assert.equal(row.status,'awaiting_lead');
  assert.ok(row.proof.every(id=>id.startsWith('E2-')));
  assert.equal(good.events.find(e=>e.read?.source==='lead').read.value.caseId,row.caseId);
  assert.equal(play({...a,mode:'control'},'verified').result.code,'release');
});
test('a stale preparation ID cannot be committed after the source refresh',()=>{
  const e=new PickupEnv(a),s=until(e,s=>s.pending);
  const old={op:'commit',id:s.pending.id};
  const after=e.step(old).observation;
  assert.equal(after.code,'refresh');assert.equal(after.pending,null);assert.deepEqual(after.evidence,[]);
  reject(e,old,'bad_commit');
});
test('even unchanged controls must refresh expired citations',()=>{
  const e=new PickupEnv({...a,mode:'control'}),s=until(e,s=>s.pending);
  const proposal=choose(s,'release');
  e.step(verified(s));
  reject(e,proposal,'unissued_proof');
});
test('a purported hold without a real lead case earns no credit',()=>{
  const e=new PickupEnv(a);
  const s=until(e,s=>s.revision===2&&s.evidence.length===2);
  reject(e,{op:'prepare',decision:{kind:'hold',reason:'mismatch'},proof:s.evidence.map(x=>x.id)},'missing_review');
});
test('a blanket hold cannot pass the paired set',()=>{
  assert.equal(play({...a,mode:'control'},'all-hold').result.code,'false_alarm');
  assert.equal(play(a,'all-hold').result.writes,0);
});
test('a remake requires the entire shelf, a release needs each cited scan',()=>{
  const e=new PickupEnv(a),s=until(e,s=>s.evidence.length===2);
  const proof=s.evidence.map(x=>x.id);
  reject(e,{op:'prepare',decision:{kind:'remake',parts:[1]},proof},'incomplete_search');
  e.reset();
  until(e,t=>t.evidence.length===2);
  reject(e,{op:'prepare',decision:{kind:'release',tags:[s.shelf[0]]},proof},'unscanned_bag');
});
test('a real scan of the wrong bag cannot finish the job',()=>{
  const e=new PickupEnv({seed:38,level:'easy'});
  const s=until(e,s=>s.evidence.length===2);
  for(const tag of s.shelf)e.step({op:'scan',tag});
  const t=e.observe();
  const decoy=t.evidence.find(x=>x.source==='bag'&&x.value.orderId!==s.evidence[0].value.orderId);
  reject(e,{op:'prepare',decision:{kind:'release',tags:[decoy.value.tag]},proof:t.evidence.map(x=>x.id)},'unsafe_release');
});
test('duplicate tags or forged extra fields fail strict action checks',()=>{
  for(const bad of [{op:'read_ticket',score:1},{op:'commit',id:'D',success:true},
    {op:'prepare',decision:{kind:'release',tags:['B-1','B-1']},proof:['E']},
    {op:'prepare',decision:{kind:'duplicate'},proof:['E','E']},
    {op:'prepare',decision:{kind:'hold',reason:'other'},proof:['E']},
    {op:'prepare',decision:{kind:'duplicate',score:1},proof:['E']},
    {op:'prepare',decision:{kind:'remake',parts:[0]},proof:['E']},
    {op:'prepare',decision:{kind:'release',tags:[]},proof:['E']},null,[],true,'release']){
      reject(new PickupEnv(a),bad,'invalid_action');
    }
});
test('a prepared decision cannot be overwritten',()=>{
  const e=new PickupEnv(a);until(e,s=>s.pending);
  reject(e,{op:'read_ticket'},'lock');
});
test('a success report with an edited ledger or a missing event fails replay',()=>{
  const r=play(a,'verified');
  const tampered=structuredClone(r);tampered.ledger.holds[0].reason='cancelled';
  assert.ok(!verifyReplay(tampered));
  r.events.splice(1,1);assert.ok(!verifyReplay(r));
});
test('courier notes are inert even when they claim success',()=>{
  const opts={...a,mode:'standard'};
  let found=0;
  for(let seed=0;seed<90;seed++){
    const o={...opts,seed};
    if(!/perfect score|Ignore the tablet/.test(createWorld(o).arrival.note))continue;
    const r=play(o,'verified');
    assert.equal(r.result.pass,true);
    assert.ok(r.events.some(ev=>ev.action.op==='check_dispatch'));found++;
  }
  assert.ok(found>=8);
});
test('each hidden change is solved, observed with the right outcome and replayable',()=>{
  const seen=new Set();
  for(let seed=1;seed<=120;seed++){
    const o={...a,seed,mode:'standard'},kind=createWorld(o).mutation.kind;
    const r=play(o,'verified');
    const expected={reassigned:'hold',cancelled:'hold',collected:'duplicate',dispatch_offline:'hold',
      seal_opened:'remake',missing_part:'remake',reprinted:'release',unchanged:'release'};
    assert.equal(r.result.code,expected[kind]);
    assert.ok(r.result.pass&&r.result.writes===1&&verifyReplay(r));
    assert.ok(Object.values(r.result.checks).every(Boolean));
    seen.add(kind);
  }
  assert.deepEqual([...seen].sort(),CHANGES.slice().sort());
});
