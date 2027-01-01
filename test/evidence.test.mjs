import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyReplay} from '../app/logic/env.mjs';
import {play} from '../app/logic/run.mjs';

for(const file of ['baseline','after','challenge']){
  test('replay every recorded decision and reconcile TraceAI spans in '+file,()=>{
    const data=JSON.parse(readFileSync(new URL('../evidence/'+file+'.json',import.meta.url)));
    const seen=new Set();
    let n=0,passes=0;
    for(const row of data.runs){
      const {report,spans,audit}=row;
      assert.deepEqual(play(report.options,row.agent),report);
      assert.ok(verifyReplay(report));
      assert.equal(report.result.pass,audit.pass);
      assert.ok(audit.evals.replay.passed);
      assert.equal(audit.pass,Object.values(audit.evals).every(v=>v.passed));
      const root=spans.find(sp=>!sp.parent);
      assert.ok(!seen.has(root.trace));seen.add(root.trace);
      assert.equal(root.name,'pickup.'+row.agent);
      assert.deepEqual(JSON.parse(root.attributes['output.value']),report.result);
      assert.deepEqual(JSON.parse(root.attributes['input.value']),{agent:row.agent,...report.options});
      assert.equal(spans.length,report.events.length+2);
      assert.ok(spans.every(s=>s.trace===root.trace&&(s===root||s.parent===root.id)));
      const check=spans.find(s=>s.name==='alk.independent_audit');
      assert.deepEqual(JSON.parse(check.attributes['output.value']),audit);
      assert.deepEqual(JSON.parse(check.attributes['input.value']),report.ledger);
      for(const e of report.events){
        const call=spans.find(s=>s.attributes['window.step']===e.step);
        const out=JSON.parse(call.attributes['output.value']);
        assert.equal(out.code,e.code);assert.equal(out.reward,e.reward);
        assert.equal(call.attributes['window.revision'],e.epoch);
        if(e.read)assert.deepEqual(out.read,e.read);
        const input=JSON.parse(call.attributes['input.value']);
        if(e.code!=='invalid_action')assert.deepEqual(input,e.action);
        else assert.deepEqual(input,{op:'done',success:true,score:1});
      }
      n+=spans.length;passes+=Number(audit.pass);
    }
    assert.deepEqual(data.totals,{runs:data.runs.length,spans:n,passed:passes});
  });
}
