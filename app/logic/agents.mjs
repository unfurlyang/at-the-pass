import {agents as policies,verified,check,prepare} from './policy.mjs';
import {fromTable} from './learner.mjs';
import weights from './weights.mjs';

// Both negative controls use the normal action schema. One submits all visible
// shelf tags after reading the records. The other makes the correct decision
// but reuses the ID of the original kitchen ticket after synchronization.
function shelfOnly(s){
  const first=check(s);
  if(first)return first;
  return prepare(s,{kind:'release',tags:s.shelf.slice()});
}
function stale(s){
  const a=verified(s);
  if(s.revision>1&&a.op==='prepare'){
    a.proof[0]=a.proof[0].replace(/^E\d+-/,'E1-');
  }
  return a;
}
export const agents=Object.freeze({...policies,learned:fromTable(weights.q),'shelf-only':shelfOnly,stale});
