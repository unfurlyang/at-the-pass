import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditBatch,batches,getRow,findSplit} from '../app/audit/metrics.mjs';

const data=Object.fromEntries(Object.keys(batches).map(key=>[key,
  JSON.parse(readFileSync(new URL('../evidence/'+key+'.json',import.meta.url)))]));
test('viewer checks original reports before displaying them',()=>{
  assert.equal(Object.values(data).reduce((sum,g)=>sum+auditBatch(g).spans,0),487);
  const copy=structuredClone(data.after);
  const row=getRow(copy,'verified','transfer');
  const span=row.spans.find(s=>s.attributes['window.step']===12);
  span.attributes['output.value']='{}';
  assert.throws(()=>auditBatch(copy),/mismatch/);
});
test('the recorded first changed action follows the new rider',()=>{
  const fixed=getRow(data.after,'verified','transfer');
  const old=getRow(data.baseline,'ticket-only','transfer');
  const x=findSplit(old,fixed);
  assert.equal(x.step,12);assert.equal(x.choice,13);
  assert.equal(x.oldCall,'scan');assert.equal(x.newCall,'page_lead');
});
