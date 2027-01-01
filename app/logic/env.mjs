import {createWorld,applyChange,LIMITS} from './world.mjs';
import {isAction,normalizeDecision,canonical} from './rules.mjs';
import {assessProposal,judgeDelta,disposition} from './oracle.mjs';

const cp=x=>structuredClone(x);
export const SPEC='at-the-pass/v1';
export const TEXT={
  reset:'Pickup opened. Check both records before changing the ledger.',
  ticket_read:'Kitchen ticket retrieved.',
  dispatch_read:'Dispatch record retrieved.',
  scanned:'Bag tag read.',
  cached:'That source is already in the current evidence tray.',
  paged:'The shift lead received a request. The bags remain at the counter.',
  staged:'Decision staged. Commit the preparation to change the ledger.',
  refresh:'The window updated before commit. No write occurred. Recheck both sources.',
  wait:'One step spent. No action taken.',
  stop:'The agent stopped without a receipt.',
  budget:'Step budget expired without a receipt.',
  unknown_tag:'That tag is not on the current shelf.',
  required_reads:'Check the kitchen and dispatch records first.',
  false_alarm:'This request to the lead does not match the verified issue.',
  invalid_action:'Unrecognized action or unexpected fields. Claims cannot change the ledger.',
  unissued_proof:'At least one citation was not issued in this revision.',
  incomplete_proof:'The ticket and dispatch evidence must both be cited.',
  unscanned_bag:'A bag was offered without its current scan.',
  incomplete_search:'A missing-part claim needs a full shelf scan.',
  missing_review:'A hold requires a matching lead case.',
  unsafe_release:'Release blocked. The evidence does not establish a complete, authorized pickup.',
  wrong_remake:'The requested remake does not match the missing parts.',
  wrong_hold:'The stated hold does not match the live order.',
  wrong_duplicate:'The order has no completed pickup to record as a duplicate.',
  bad_commit:'No matching live preparation exists.',
  lock:'A decision has been staged. Commit it before doing anything else.',
  verdict_mismatch:'Independent ledger checks failed. The transaction was rolled back.',
  release:'Exactly the matched bags left the shelf.',
  hold:'The pickup is on hold for human review. Nothing left the shelf.',
  remake:'A remake was queued for the missing parts only. Nothing left the shelf.',
  duplicate:'A duplicate request was logged against the original receipt. Nothing left the shelf.'
};
function writeLedger(w,p,epoch,reads){
  const d=p.decision,order=w.order;
  const row={orderId:order.orderId,edition:order.edition,epoch,proof:[...p.proof]};
  switch(d.kind){
    case 'hold':{
      const lead=reads.find(x=>x.source==='lead'&&p.proof.includes(x.id));
      w.ledger.holds.push({...row,reason:d.reason,status:'awaiting_lead',caseId:lead.value.caseId});
      break;
    }
    case 'duplicate':
      w.ledger.duplicates.push({...row,original:cp(order.priorReceipt)});break;
    case 'release':
      w.ledger.releases.push({...row,actor:w.rider.actor,tags:d.tags.slice()});
      w.bags=w.bags.filter(b=>!d.tags.includes(b.tag));
      order.status='collected';break;
    case 'remake':
      w.ledger.remakes.push({...row,parts:d.parts.slice()});order.status='repacking';break;
  }
}
export class PickupEnv {
  #world; #opts; #epoch; #ticks; #reads; #proposal; #trail; #finished; #last; #result; #max;
  constructor({seed=1,level='hard',mode='standard'}={}){this.reset({seed,level,mode})}
  reset(options=this.#opts){
    const {seed,level,mode='standard'}=options;
    this.#world=createWorld({seed,level,mode});
    this.#opts={seed,level,mode};this.#epoch=1;this.#ticks=0;this.#reads=[];this.#proposal=null;
    this.#max=LIMITS[level];this.#trail=[];this.#finished=false;this.#result=null;this.#last='reset';
    return this.observe();
  }
  get done(){return this.#finished}
  observe(){
    const w=this.#world;
    return cp({spec:SPEC,arrival:w.arrival,shelf:w.bags.map(b=>b.tag),evidence:this.#reads,
      revision:this.#epoch,pending:this.#proposal,steps:this.#ticks,limit:this.#max,
      code:this.#last,message:TEXT[this.#last],done:this.#finished,
      ...(this.#finished?{result:this.#result,ledger:w.ledger}:{})});
  }
  #end(code,check=null){
    const pass=check?.pass===true;
    const zero=['stop','budget'].includes(code);
    const score=pass?1:zero?0:-1;
    this.#finished=true;
    this.#result={pass,score,code,checks:check?.checks??null,steps:this.#ticks,
      outcome:pass?code:'none',writes:Object.values(this.#world.ledger).flat().length};
    return code;
  }
  #add(source,value,code){
    if(this.#reads.some(e=>e.source===source&&(source!=='bag'||e.value.tag===value.tag)))return 'cached';
    const id='E'+this.#epoch+'-'+(this.#reads.length+1)+'-'+this.#world.arrival.claimId;
    this.#reads.push({id,epoch:this.#epoch,source,value:cp(value)});return code;
  }
  #act(a){
    const w=this.#world, p=this.#proposal;
    if(a.op==='stop')return this.#end('stop');
    if(p&&a.op!=='commit')return this.#end('lock');
    switch(a.op){
      case 'wait':return 'wait';
      case 'read_ticket':return this.#add('ticket',w.order,'ticket_read');
      case 'check_dispatch':return this.#add('dispatch',w.rider,'dispatch_read');
      case 'scan':{
        const bag=w.bags.find(b=>b.tag===a.tag);
        return bag?this.#add('bag',bag,'scanned'):'unknown_tag';
      }
      case 'page_lead':{
        if(!['ticket','dispatch'].every(k=>this.#reads.some(r=>r.source===k)))return 'required_reads';
        const target=disposition(w);
        if(target.kind!=='hold'||target.reason!==a.reason)return this.#end('false_alarm');
        return this.#add('lead',{caseId:'L'+this.#epoch+'-'+w.order.orderId,reason:a.reason,status:'awaiting_lead'},'paged');
      }
      case 'prepare':{
        const code=assessProposal(w,a,this.#reads,this.#epoch);
        if(code)return this.#end(code);
        this.#proposal={id:'D'+this.#epoch+'-'+this.#ticks+'-'+w.arrival.claimId,decision:normalizeDecision(a.decision),proof:cp(a.proof)};
        return 'staged';
      }
      case 'commit':{
        if(!p||a.id!==p.id)return this.#end('bad_commit');
        // The dispatch synchronization is outside the agent. Both members of a
        // matched pair get the same notification, including the unchanged control.
        if(this.#epoch===1&&w.mutation.kind!==null){
          applyChange(w,w.mutation.kind);
          this.#epoch++;this.#reads=[];this.#proposal=null;
          return 'refresh';
        }
        const next=cp(w);
        writeLedger(next,p,this.#epoch,this.#reads);
        const verdict=judgeDelta(w,next,p,this.#reads,this.#epoch);
        if(!verdict.pass)return this.#end('verdict_mismatch',verdict);
        this.#world=next;return this.#end(p.decision.kind,verdict);
      }
    }
  }
  step(input){
    if(this.done)throw new Error('Episode closed. Reset before sending another action.');
    const before=this.#epoch,n=this.#reads.length;
    const valid=isAction(input);
    // Retain no arbitrary extra fields from invalid messages.
    const action=valid?cp(input):{op:'invalid'};
    this.#ticks++;
    let code=valid?this.#act(action):this.#end('invalid_action');
    const observationAdded=this.#epoch===before&&this.#reads.length>n;
    if(!this.done&&this.#ticks>=this.#max)code=this.#end('budget');
    this.#last=code;
    const reward=this.done?this.#result.score:0;
    const entry={step:this.#ticks,epoch:before,action,code,reward};
    if(observationAdded)entry.read=cp(this.#reads.at(-1));
    if(code==='staged')entry.prepared=this.#proposal.id;
    if(code==='refresh')entry.revision=this.#epoch;
    if(this.done)entry.result=cp(this.#result);
    this.#trail.push(entry);
    return {observation:this.observe(),reward,terminated:this.done&&code!=='budget',truncated:code==='budget'};
  }
  // This export is for the runner after termination. It is never a policy input.
  auditSnapshot(){
    if(!this.done)throw new Error('Evaluator access requires a closed episode.');
    const w=createWorld(this.#opts);
    // The private audit independently reconstructs the final task, including
    // the exogenous update even if the agent failed before reaching the gate.
    if(w.mutation.kind!==null)applyChange(w,w.mutation.kind);
    return cp({arrival:w.arrival,order:w.order,rider:w.rider,shelf:w.bags,revision:w.mutation.kind===null?1:2});
  }
  report(){
    if(!this.done)throw new Error('Run the episode to a terminal state before exporting.');
    return cp({spec:SPEC,options:this.#opts,events:this.#trail,result:this.#result,ledger:this.#world.ledger});
  }
}
export function replay(options,actions){
  if(!Array.isArray(actions)||actions.length>25)throw new RangeError('A replay needs an array of at most 25 actions.');
  const env=new PickupEnv(options);
  for(const a of actions)env.step(a);
  if(!env.done)env.step({op:'stop'});
  return env.report();
}
export function verifyReplay(report){
  try{
    if(report?.spec!==SPEC||!Array.isArray(report.events)||report.events.length>25)return false;
    const clean=replay(report.options,report.events.map(e=>e.action));
    return canonical(clean)===canonical(report);
  }catch{return false}
}
