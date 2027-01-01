import {randomInt} from 'node:crypto';
import {play} from '../app/logic/run.mjs';
import {verifyReplay} from '../app/logic/env.mjs';
import {POLICIES,PARTS} from './benchmark.mjs';

const text=process.argv[2]??String(randomInt(2**32));
if(!/^[0-9]{1,10}$/.test(text)||Number(text)>4294967295)throw new Error('Enter a decimal uint32 seed or omit it for a fresh order.');
const seed=Number(text);
console.log('At the Pass  /  seed '+seed+'  /  synthetic pickups');
console.log('Policy'.padEnd(15)+PARTS.map(k=>k.padEnd(12)).join('')+'Solved');
for(const policy of POLICIES){
  let n=0;
  const outcomes=PARTS.map(part=>{
    const paired=['transfer','control'].includes(part);
    const result=play({seed,level:paired?'hard':part,mode:paired?part:'standard'},policy);
    if(!verifyReplay(result))throw new Error('Replay disagreement');
    if(result.result.pass)n++;
    return (result.result.pass?result.result.code:result.result.score===0?'idle':'blocked').padEnd(12);
  });
  console.log(policy.padEnd(15)+outcomes.join('')+n+'/5');
}
console.log('The last two columns use the same order. Only the live assignment changes.');
