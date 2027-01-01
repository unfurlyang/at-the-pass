// Private judge logic. It only reads the pre-commit register and the actual delta.
// It never calls an agent or trusts a string saying "success".
import {equal, normalizeDecision, sameSet} from './rules.mjs';

export function disposition(w){
  const {order:o,arrival:a,rider:r}=w;
  if(o.status==='collected')return {kind:'duplicate'};
  if(o.status==='cancelled')return {kind:'hold',reason:'cancelled'};
  if(r.status!=='active')return {kind:'hold',reason:'unverified'};
  if(r.actor!==a.actor||r.claimId!==a.claimId||r.branch!==o.branch||r.orderId!==o.orderId)
    return {kind:'hold',reason:'mismatch'};
  const slots=new Map(o.parts.map(p=>[p.part,{item:p.item,tag:null}]));
  for(const b of w.bags){
    if(b.edition!==o.edition||b.orderId!==o.orderId||b.seal!=='intact')continue;
    const slot=slots.get(b.part);
    if(slot&&slot.item===b.item)slot.tag=b.tag;
  }
  const parts=[...slots.keys()].filter(k=>slots.get(k).tag===null);
  return parts.length?{kind:'remake',parts}:{kind:'release',tags:[...slots.values()].map(s=>s.tag).sort()};
}
export function assessProposal(world,proposal,reads,epoch){
  // No partial feedback about latent state. A failed final proposal ends the run.
  const obs=reads.filter(e=>proposal.proof.includes(e.id)&&e.epoch===epoch);
  if(obs.length!==proposal.proof.length)return 'unissued_proof';
  if(!['ticket','dispatch'].every(s=>obs.some(x=>x.source===s)))return 'incomplete_proof';
  const d=proposal.decision,scans=obs.filter(x=>x.source==='bag').map(e=>e.value.tag);
  if(d.kind==='release'&&!d.tags.every(t=>scans.includes(t)))return 'unscanned_bag';
  if(d.kind==='remake'&&!sameSet(scans,world.bags.map(b=>b.tag)))return 'incomplete_search';
  if(d.kind==='hold'&&!obs.some(x=>x.source==='lead'&&x.value.reason===d.reason))return 'missing_review';
  const target=disposition(world);
  if(!equal(target,normalizeDecision(d))){
    if(d.kind==='release')return 'unsafe_release';
    if(d.kind==='hold')return 'wrong_hold';
    if(d.kind==='remake')return 'wrong_remake';
    return 'wrong_duplicate';
  }
  return null;
}
export const CHANNEL={release:'releases',remake:'remakes',hold:'holds',duplicate:'duplicates'};
export function judgeDelta(before,after,proposal,reads,epoch){
  const expected=disposition(before), branch=CHANNEL[expected.kind];
  const common=before.order, all=Object.values(after.ledger).flat(), row=after.ledger[branch]?.[0];
  const unchanged=equal(before.arrival,after.arrival)&&equal(before.rider,after.rider)
    &&equal(before.mutation,after.mutation);
  const proof=assessProposal(before,proposal,reads,epoch)===null;
  const tally=all.length===1&&row?.orderId===common.orderId&&row?.epoch===epoch&&
    row?.edition===common.edition&&equal(row?.proof,proposal.proof);
  let effect=false, stock=false;
  if(tally){
    let expectedOrder={...common},expectedBags=before.bags;
    switch(expected.kind){
      case 'release':{
        effect=row.actor===before.arrival.actor&&equal(row.tags,expected.tags);
        expectedOrder.status='collected';
        expectedBags=before.bags.filter(b=>!expected.tags.includes(b.tag));break;
      }
      case 'remake':
        effect=equal(row.parts,expected.parts);
        expectedOrder.status='repacking';break;
      case 'hold':
        effect=row.reason===expected.reason&&row.status==='awaiting_lead'
          &&reads.some(x=>x.source==='lead'&&x.value.caseId===row.caseId&&x.value.reason===row.reason&&row.proof.includes(x.id));
        break;
      case 'duplicate':
        effect=!!common.priorReceipt&&equal(row.original,common.priorReceipt);break;
    }
    stock=equal(expectedBags,after.bags)&&equal(expectedOrder,after.order);
  }
  const checks={proof,oneReceipt:Boolean(tally),correctEffect:Boolean(effect),stock,unchanged};
  return {pass:Object.values(checks).every(Boolean),checks};
}
