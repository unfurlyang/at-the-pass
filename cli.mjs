#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {PickupEnv,verifyReplay} from './app/logic/env.mjs';
import {POLICY,ACTIONS,DECISIONS} from './app/logic/rules.mjs';
import {agents} from './app/logic/policy.mjs';
import {play} from './app/logic/run.mjs';

const write=x=>process.stdout.write(JSON.stringify(x)+'\n');
const usage=()=>console.log([
 'At the Pass · simulated restaurant pickup for agent evaluation',
 'node cli.mjs run --agent ticket-only --level hard --mode transfer --seed 73',
 'node cli.mjs step [--seed 73] [--level easy|medium|hard] [--mode standard|control|transfer]',
 'node cli.mjs verify FILE.json',
 'node cli.mjs describe',
 'Policies: '+Object.keys(agents).join(', '),
 'Omit the seed to draw one at random. Output is JSON. Demo failures are results, not CLI errors.'
].join('\n'));
async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    seed:{type:'string'},level:{type:'string',default:'hard'},mode:{type:'string',default:'standard'},
    agent:{type:'string',default:'verified'},help:{type:'boolean',short:'h'}
  }});
  const [cmd,path]=positionals;
  if(!cmd||values.help){usage();return}
  if(cmd==='describe'){write({policy:POLICY,actions:ACTIONS,decisions:DECISIONS});return}
  if(cmd==='verify'){
    if(!path)throw new Error('Provide a saved report path.');
    const r=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
    const valid=verifyReplay(r);write({valid,pass:valid&&r.result.pass});
    if(!valid)process.exitCode=1;
    return;
  }
  if(values.seed!==undefined&&!/^\d{1,10}$/.test(values.seed))throw new Error('Enter a decimal seed.');
  const options={seed:values.seed===undefined?randomInt(2**32):Number(values.seed),level:values.level,mode:values.mode};
  if(cmd==='run'){write(play(options,values.agent));return}
  if(cmd!=='step')throw new Error('Expected run, step, verify or describe.');
  // Each process owns one episode. The agent receives a copy of the public
  // observation, never the seed, grader tables, late event, or target outcome.
  const env=new PickupEnv(options);
  write({observation:env.observe(),reward:0,terminated:false,truncated:false});
  const rl=createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of rl){
    let action=null;
    if(Buffer.byteLength(line)<=8192){try{action=JSON.parse(line)}catch{}}
    write(env.step(action));
    if(env.done){rl.close();process.stdin.pause();return}
  }
  if(!env.done)write(env.step({op:'stop'}));
}
main().catch(e=>{console.error(e.message);process.exitCode=2});
