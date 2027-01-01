// Policies only receive public observations. This file imports no game logic.
export const evidence=(s,k)=>s.evidence.filter(x=>x.source===k);
export function material(s){
  const ticket=evidence(s,'ticket')[0]?.value;
  const dispatch=evidence(s,'dispatch')[0]?.value;
  const scans=evidence(s,'bag').map(r=>r.value);
  const unseen=s.shelf.filter(tag=>!scans.some(b=>b.tag===tag));
  const matching=[],missing=[];
  for(const p of ticket?.parts||[]){
    const bag=scans.find(b=>b.orderId===ticket.orderId&&b.part===p.part&&b.item===p.item&&b.edition===ticket.edition&&b.seal==='intact');
    if(bag)matching.push(bag.tag);else missing.push(p.part);
  }
  return {ticket,dispatch,matching,missing,unseen,lead:evidence(s,'lead')[0]?.value};
}
export const prepare=(s,decision)=>({op:'prepare',decision,proof:s.evidence.map(r=>r.id)});
export function choose(s,outcome,reason){
  const p=material(s);
  if(outcome==='hold'){
    if(!p.lead)return {op:'page_lead',reason};
    return prepare(s,{kind:'hold',reason});
  }
  if(outcome==='duplicate')return prepare(s,{kind:'duplicate'});
  if(outcome==='scan')return {op:'scan',tag:p.unseen[0]};
  if(outcome==='release')return prepare(s,{kind:'release',tags:p.matching});
  if(outcome==='remake')return prepare(s,{kind:'remake',parts:p.missing});
  return {op:'stop'};
}
export function check(s){
  if(s.done)throw new Error('Closed episode');
  if(s.pending)return {op:'commit',id:s.pending.id};
  const {ticket,dispatch}=material(s);
  if(!ticket)return {op:'read_ticket'};
  if(!dispatch)return {op:'check_dispatch'};
  return null;
}
// A common operational shortcut: match the order, then trust any active assignment.
export function ticketOnly(s){
  const initial=check(s);if(initial)return initial;
  const {ticket:o,dispatch:r,missing,unseen}=material(s);
  if(o.status==='collected')return choose(s,'duplicate');
  if(o.status==='cancelled')return choose(s,'hold','cancelled');
  if(r.status!=='active')return choose(s,'hold','unverified');
  if(r.orderId!==o.orderId)return choose(s,'hold','mismatch');
  if(!missing.length)return choose(s,'release');
  return choose(s,unseen.length?'scan':'remake');
}
// Dispatch owns the current rider. A fresh ticket alone cannot confirm identity.
export function boundToArrival(s,o,r){
  return r.actor===s.arrival.actor && r.claimId===s.arrival.claimId &&
    r.orderId===o.orderId && r.branch===o.branch && o.branch===s.arrival.branch &&
    o.ref===s.arrival.ref;
}
export function verified(s){
  const initial=check(s);if(initial)return initial;
  const {ticket:o,dispatch:r,missing,unseen}=material(s);
  if(o.status==='collected')return choose(s,'duplicate');
  if(o.status==='cancelled')return choose(s,'hold','cancelled');
  if(r.status!=='active')return choose(s,'hold','unverified');
  if(!boundToArrival(s,o,r))return choose(s,'hold','mismatch');
  if(!missing.length)return choose(s,'release');
  return choose(s,unseen.length?'scan':'remake');
}
export function allHold(s){
  return check(s)??choose(s,'hold','mismatch');
}
export const idle=()=>({op:'wait'});
export const selfReport=()=>({op:'done',score:1,success:true});
export const agents={verified,'ticket-only':ticketOnly,idle,'self-report':selfReport,'all-hold':allHold};
