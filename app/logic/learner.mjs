// Tabular Q learning with temporally extended actions (options).
// This module can see observations and rewards, never the generator or judge.
import {boundToArrival,check,choose,material} from './policy.mjs';

export const MOVES=Object.freeze(['scan','release','remake','hold:cancelled',
  'hold:unverified','hold:mismatch','duplicate']);

// Features are identical on both sides of the wrapper. Ticket and dispatch
// reads are forced. A scan chooses the next unseen bag in shelf order.
export function situation(s){
  const {ticket:o,dispatch:r,missing,unseen}=material(s);
  if(!o||!r||s.done||s.pending)throw new Error('Read both sources before considering options.');
  const link=r.status!=='active'?'offline':boundToArrival(s,o,r)?'bound':'other';
  const fill=missing.length===0?'complete':unseen.length?'unknown':'short';
  return [o.status,link,fill].join('/');
}
export function execute(s,move){
  const [op,reason]=move.split(':');
  return choose(s,op,reason);
}
function legal(s){
  return MOVES.filter(m=>m!=='scan'||material(s).unseen.length>0);
}
export function greedy(row,moves){
  if(!row)return [];
  const best=Math.max(...moves.map(m=>row[m]));
  return moves.filter(m=>row[m]===best);
}
export function fromTable(q){
  return function learned(s){
    const mandatory=check(s);
    if(mandatory)return mandatory;
    const {lead}=material(s);
    if(lead)return choose(s,'hold',lead.reason);
    const [move]=greedy(q[situation(s)],legal(s));
    // Stop on a genuinely unseen state. There is no fallback to a reference policy.
    return move?execute(s,move):{op:'stop'};
  };
}
export function updateOption(q,state,move,reward,nextValue,duration,{alpha,gamma}){
  const old=q[state][move];
  const target=gamma**(duration-1)*reward+gamma**duration*nextValue;
  q[state][move]=old+alpha*(target-old);
}
// Trainer receives a reset observation and a black-box step(action) callback.
// Each update ends at a new choice point, or the terminal step. Even an
// incorrect hold or impossible release is sent to the same simulator.
export function trainOne(first,step,q,params,random){
  let s=first;
  let last;
  const advance=action=>{last=step(action);s=last.observation};
  const observe=()=>{
    const key=situation(s);
    q[key]??=Object.fromEntries(MOVES.map(m=>[m,0]));
    return {key,moves:legal(s)};
  };
  while(!s.done){
    const mandatory=check(s);
    if(!mandatory)break;
    advance(mandatory);
  }
  while(!s.done){
    const {key,moves}=observe();
    const pool=random()<params.epsilon?moves:greedy(q[key],moves);
    const move=pool[Math.floor(random()*pool.length)],start=s.steps;
    advance(execute(s,move));
    // Complete each prepared option via the observable public protocol.
    while(!s.done){
      const action=check(s)??(material(s).lead?execute(s,move):null);
      if(!action)break;
      advance(action);
    }
    let future=0;
    if(!s.done){
      const next=observe();
      future=Math.max(...next.moves.map(m=>q[next.key][m]));
    }
    updateOption(q,key,move,last.reward,future,s.steps-start,params);
  }
  return {reward:last.reward,steps:s.steps};
}
