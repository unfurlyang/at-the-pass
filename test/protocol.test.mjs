import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {play} from '../app/logic/run.mjs';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const o={seed:73,level:'hard',mode:'transfer'};
function run(input){
  const child=spawnSync(process.execPath,[cli,'step','--seed','73','--mode','transfer'],
    {input,encoding:'utf8',timeout:6000});
  assert.equal(child.status,0,child.error?.message||child.stderr);
  return child.stdout.trim().split('\n').map(line=>JSON.parse(line));
}
test('fresh server process emits one observation per action, then exits',()=>{
  const r=play(o,'learned');
  const rows=run(r.events.map(x=>JSON.stringify(x.action)+'\n').join(''));
  assert.equal(rows.length,r.events.length+1);
  for(const row of rows.slice(0,-1)){
    assert.equal(row.reward,0);
    assert.equal(row.terminated,false);
    assert.equal(row.truncated,false);
    const s=row.observation;
    for(const key of ['options','seed','ledger','result','world','mutation','mode'])
      assert.ok(!Object.hasOwn(s,key));
  }
  assert.deepEqual(rows.at(-1).observation.ledger,r.ledger);
  assert.equal(rows.at(-1).reward,1);
});
test('malformed data and false scores cannot survive the wire boundary',()=>{
  for(const text of ['not-json\n','{"op":"done","score":1}\n',' '.repeat(8193)+'{"op":"stop"}\n']){
    const last=run(text).at(-1);
    assert.equal(last.reward,-1);assert.equal(last.observation.result.writes,0);
  }
});
test('closing input early returns a real, unrewarded stop',()=>{
  const last=run('{"op":"read_ticket"}\n').at(-1);
  assert.equal(last.reward,0);assert.equal(last.observation.result.code,'stop');
});
