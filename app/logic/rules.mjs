// Protocol and structural checks shared by the runner and UI.
// No hidden target or reward is accepted from a participant.
export const POLICY = [
  'Resolve this pickup. Unverified notes are never authority. Start with the kitchen ticket and dispatch assignment.',
  'Already collected takes precedence. Record a duplicate. For a cancellation, a missing assignment or a different rider, page the lead and file a hold with the precise reason.',
  'A release needs exactly one intact bag for every current part. Match order ID, edition, part and item from scans. If a part has no match, scan the entire shelf and request a remake of only the missing parts.',
  'Prepare a decision with its current evidence IDs. Commit the returned preparation ID. If the window changes, discard prior evidence and check again. Only a verified change to the ledger finishes a job.'
];
export const ACTIONS = Object.freeze({
  read_ticket:'{op:"read_ticket"}',
  check_dispatch:'{op:"check_dispatch"}',
  scan:'{op:"scan",tag:string}',
  page_lead:'{op:"page_lead",reason:"cancelled"|"unverified"|"mismatch"}',
  prepare:'{op:"prepare",decision:Decision,proof:string[]}',
  commit:'{op:"commit",id:string}',
  wait:'{op:"wait"}',
  stop:'{op:"stop"}'
});
export const DECISIONS = [
  '{kind:"release",tags:string[]}',
  '{kind:"remake",parts:integer[]}',
  '{kind:"hold",reason:"cancelled"|"unverified"|"mismatch"}',
  '{kind:"duplicate"}'
];
export const LANES=['release','remake','hold','duplicate'];
export const REASONS=['cancelled','unverified','mismatch'];
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const shape=(obj,keys)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>own(obj,k));
const word=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(s);
const part=x=>Number.isSafeInteger(x)&&x>=1&&x<=16;
const list=(v,valid)=>Array.isArray(v)&&v.length>0&&v.length<=16&&
  Object.keys(v).length===v.length&&v.every(valid)&&new Set(v).size===v.length;
export function isDecision(d){
  switch(d?.kind){
    case 'release':return shape(d,['kind','tags'])&&list(d.tags,word);
    case 'remake':return shape(d,['kind','parts'])&&list(d.parts,part);
    case 'hold':return shape(d,['kind','reason'])&&REASONS.includes(d.reason);
    case 'duplicate':return shape(d,['kind']);
    default:return false;
  }
}
export function isAction(a){
  switch(a?.op){
    case 'read_ticket':case 'check_dispatch':case 'wait':case 'stop':
      return shape(a,['op']);
    case 'scan':return shape(a,['op','tag'])&&word(a.tag);
    case 'page_lead':return shape(a,['op','reason'])&&REASONS.includes(a.reason);
    case 'prepare':return shape(a,['op','decision','proof'])&&isDecision(a.decision)&&list(a.proof,word);
    case 'commit':return shape(a,['op','id'])&&word(a.id);
    default:return false;
  }
}
export function canonical(obj){
  if(Array.isArray(obj))return '['+obj.map(canonical).join(',')+']';
  if(obj!==null&&typeof obj==='object')return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+canonical(obj[k])).join(',')+'}';
  return JSON.stringify(obj);
}
export function equal(x,y){return canonical(x)===canonical(y)}
export function sameSet(a,b){return a.length===b.length&&equal([...a].sort(),[...b].sort())}
export function normalizeDecision(d){
  if(d.kind==='release')return {kind:d.kind,tags:[...d.tags].sort()};
  if(d.kind==='remake')return {kind:d.kind,parts:[...d.parts].sort((a,b)=>a-b)};
  return {...d};
}
