import {PickupEnv} from './env.mjs';
import {agents} from './agents.mjs';

export function play(options,nameOrPolicy){
  const policy=typeof nameOrPolicy==='function'?nameOrPolicy:Object.hasOwn(agents,nameOrPolicy)?agents[nameOrPolicy]:null;
  if(!policy)throw new TypeError('Select a listed policy.');
  const env=new PickupEnv(options);
  let observation=env.observe();
  while(!env.done)observation=env.step(policy(observation)).observation;
  return env.report();
}
