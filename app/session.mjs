import {PickupEnv,verifyReplay} from './logic/env.mjs';
import {agents} from './logic/agents.mjs';
import {material} from './logic/policy.mjs';
import {checkOptions} from './logic/world.mjs';

export const LABELS={
  learned:'Q learner',verified:'Verified rules','ticket-only':'Ticket only',
  idle:'Do nothing','self-report':'Claim success','all-hold':'Always hold','shelf-only':'Skip scans',stale:'Stale proof',manual:'Your turn'
};
export const TASKS={easy:'Easy · One bag',medium:'Medium · Exception',hard:'Hard · Surprise',
  control:'Hard · Unchanged',transfer:'Hard · Rider swap'};
export const DECISIONS={release:'Release',hold:'Hold',remake:'Remake',duplicate:'Duplicate'};
export const PROBLEM={mismatch:'Wrong rider',unverified:'Dispatch offline',cancelled:'Order cancelled'};
export const shortName={read_ticket:'Read ticket',check_dispatch:'Check dispatch',scan:'Scan bag',
  page_lead:'Page lead',prepare:'Stage',commit:'Commit',done:'Claim success',
  wait:'Wait',stop:'Stop',invalid:'Invalid claim'};
export const pad=n=>String(n).padStart(2,'0');
export const clock=m=>pad(Math.floor(m/60))+':'+pad(m%60);
export const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const seedNumber=s=>/^\d{1,10}$/.test(String(s))&&Number(s)<=4294967295?Number(s):null;
export function options(seed,task){
  const input={seed,level:['control','transfer'].includes(task)?'hard':task,mode:['control','transfer'].includes(task)?task:'standard'};
  checkOptions(input);
  return input;
}
export function assignments(s){
  const {ticket:o,dispatch:r}=material(s);
  if(!r)return {text:'Not checked',tone:''};
  if(r.status!=='active')return {text:'Unavailable',tone:'risk'};
  if(!o)return {text:r.actor,tone:''};
  const mismatch=r.actor!==s.arrival.actor||r.claimId!==s.arrival.claimId||r.orderId!==o.orderId||r.branch!==o.branch;
  return {text:r.actor,tone:mismatch?'risk':'good'};
}
export function sayStatus(s){
  if(s.done)return s.result.pass?DECISIONS[s.code]+' recorded':s.result.score<0?'Blocked':'No receipt';
  if(s.code==='refresh')return 'Records changed';
  if(s.pending)return 'Ready to commit';
  if(s.code==='paged')return 'Lead notified';
  return s.steps?'Checking pickup':'Ready to start';
}
export function detail(action,s){
  const r=s.evidence.at(-1)?.value;
  switch(s.code){
    case 'ticket_read':return r.orderId+' · v'+r.edition+' · '+r.status;
    case 'dispatch_read':return r.actor? r.actor+' · assignment '+r.assignment:'Dispatch unavailable';
    case 'scanned':return r.tag+' · '+r.item;
    case 'refresh':return 'Evidence expired. Read again.';
    case 'staged':return DECISIONS[s.pending.decision.kind]+' · '+s.pending.id;
    case 'paged':return r.caseId+' · '+PROBLEM[r.reason];
    case 'release':return s.ledger.releases[0].tags.join(' / ');
    case 'hold':return PROBLEM[s.ledger.holds[0].reason]+' · awaiting lead';
    case 'remake':return 'Missing part '+s.ledger.remakes[0].parts.join(', ');
    case 'duplicate':return 'Receipt from '+s.ledger.duplicates[0].original.station;
    case 'budget':return 'Step limit reached';
    case 'invalid_action':return 'No proof of work';
    case 'unsafe_release':return 'Unauthorized release';
    default:return s.message;
  }
}
export const explain=s=>{
  const {ticket:t,dispatch:r,matching,unseen,missing,lead}=material(s);
  if(s.done)return s.message;
  if(s.pending)return 'Commit '+s.pending.id+' to apply this decision.';
  if(!t)return s.revision>1?'Read the ticket again. Earlier proof has expired.':'Read the kitchen ticket for '+s.arrival.ref+'.';
  if(!r)return 'Check who dispatch has assigned to this pickup.';
  if(t.status==='collected')return 'Record a duplicate against the prior receipt.';
  if(lead)return 'Stage a hold with the lead’s case ID.';
  if(t.status==='cancelled')return 'The kitchen cancelled this order. Page the lead.';
  if(r.status!=='active')return 'The assignment is unavailable. Page the lead.';
  if(assignments(s).tone==='risk')return 'The rider at the counter differs from dispatch. Page the lead.';
  if(!missing.length)return 'All '+matching.length+' required tags match. Stage a release.';
  if(unseen.length)return 'Scan the remaining bags for part '+missing.join(', ')+'.';
  return 'The shelf is fully scanned. Request a remake for part '+missing.join(', ')+'.';
};

// The workspace is the client. Even when it rewinds, only a prefix of recorded
// actions is fed back into a clean copy of the live environment.
export class Session {
  constructor(settings,agent='learned'){
    if(!Object.hasOwn(LABELS,agent))throw new Error('Unknown agent.');
    this.options={...settings};
    this.env=new PickupEnv(this.options);
    this.agent=agent;
    this.rows=[{s:this.env.observe(),a:null}];
  }
  get now(){return this.rows.at(-1).s}
  get count(){return this.rows.length-1}
  get done(){return this.env.done}
  advance(a){
    if(this.done)throw new Error('Closed run');
    if(a===undefined){
      if(this.agent==='manual')throw new Error('Choose an action first.');
      a=agents[this.agent](structuredClone(this.now));
    }
    const {observation:s}=this.env.step(a);
    this.rows.push({s,a:structuredClone(a)});
    return s;
  }
  finish(){
    while(!this.done)this.advance();
    return this.env.report();
  }
  fork(index,agent='manual'){
    if(!Number.isInteger(index)||index<0||index>this.count)throw new RangeError('Choose a step in this run.');
    const fork=new Session(this.options,agent);
    for(let i=1;i<=index;i++)fork.advance(this.rows[i].a);
    return fork;
  }
  report(){
    const report=this.env.report();
    if(!verifyReplay(report))throw new Error('The replay has changed. Reset this run.');
    return report;
  }
}

export function comparison(seed,agent){
  const runs=['control','transfer'].map(mode=>new Session(options(seed,mode),agent));
  for(const r of runs)r.finish();
  const [a,b]=runs;
  const first=a.rows.findIndex(({s},i)=>JSON.stringify(s)!==JSON.stringify(b.rows[i]?.s));
  return {control:a,transfer:b,first};
}
export function fresh(){
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
export function saveJSON(file,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download=file;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
