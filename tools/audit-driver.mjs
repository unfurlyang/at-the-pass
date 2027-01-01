// Private, local evaluation driver. This protocol has grader privileges.
// Use "node cli.mjs step" for external agents instead.
import {createInterface} from 'node:readline';
import {PickupEnv,verifyReplay} from '../app/logic/env.mjs';
import {agents} from '../app/logic/policy.mjs';
const write=o=>process.stdout.write(JSON.stringify(o)+'\n');
const rl=createInterface({input:process.stdin,crlfDelay:Infinity});
let env,policy,pending;
for await(const line of rl){
  try{
    const a=JSON.parse(line);
    if(a.op==='start'){
      if(env&&!env.done)throw new Error('Close the current episode first.');
      if(!Object.hasOwn(agents,a.agent))throw new Error('Unknown policy.');
      env=new PickupEnv(a.options);policy=agents[a.agent];pending=null;
      write(env.observe());
    }else if(a.op==='decide'&&!env.done&&!pending){
      pending=policy(env.observe());write(pending);
    }else if(a.op==='apply'&&pending&&!env.done){
      const s=env.step(pending);pending=null;write(s);
    }else if(a.op==='export'&&env.done){
      const report=env.report();write({world:env.auditSnapshot(),report,verified:verifyReplay(report)});
    }else throw new Error('Invalid driver sequence.');
  }catch(e){write({driver_error:e.message})}
}
