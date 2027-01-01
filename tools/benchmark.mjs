// Five distinct slices. The hard pair share a seed by design. We report the
// standard and counterfactual datasets separately because their mix differs.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {play} from '../app/logic/run.mjs';
import {verifyReplay} from '../app/logic/env.mjs';
import weights from '../app/logic/weights.mjs';

export const PARTS=['easy','medium','hard','control','transfer'];
export const POLICIES=['verified','learned','ticket-only','idle','self-report','all-hold'];
export const TEST={start:900001,count:500};
function group(){
  return {n:0,passed:0,reward:0,steps:0,writes:0,blockedReleases:0,verifiedReplays:0,codes:{}};
}
function count(g,report){
  const r=report.result;
  g.n++;g.passed+=Number(r.pass);g.reward+=r.score;g.steps+=r.steps;g.writes+=r.writes;
  g.blockedReleases+=Number(r.code==='unsafe_release');
  g.codes[r.code]=(g.codes[r.code]||0)+1;
  if(!verifyReplay(report))throw new Error('Failed replay');
  g.verifiedReplays++;
}
export function benchmark(test=TEST){
  const {start,count:n}=test;
  const tr=weights.config;
  if(!Number.isInteger(n)||n<1||!Number.isInteger(start)||start<0||start+n>4294967296)
    throw new RangeError('Supply an in-range seed interval.');
  if(start<tr.start+tr.count&&tr.start<start+n)throw new Error('Test range overlaps training.');
  const data={test,training:{start:tr.start,count:tr.count,levels:[...new Set(tr.levels)]},byPolicy:{}};
  for(const policy of POLICIES){
    const bySlice=data.byPolicy[policy]={};
    for(const part of PARTS){
      const stats=bySlice[part]=group();
      const paired=part==='control'||part==='transfer';
      for(let seed=start;seed<start+n;seed++){
        const options={seed,level:paired?'hard':part,mode:paired?part:'standard'};
        count(stats,play(options,policy));
      }
    }
  }
  return data;
}
export const format=data=>JSON.stringify(data,null,2)+'\n';
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const result=benchmark(),source=format(result);
  const file=new URL('../evidence/heldout.json',import.meta.url);
  if(process.argv.includes('--check')){
    if(source!==readFileSync(file,'utf8'))throw new Error('Benchmark differs from published results.');
  }else writeFileSync(file,source);
  console.log(['policy',...PARTS,'unsafe release attempts'].join('\t'));
  for(const [k,v] of Object.entries(result.byPolicy)){
    console.log([k,...Object.values(v).map(s=>s.passed+'/'+s.n),
                 Object.values(v).reduce((n,s)=>n+s.blockedReleases,0)].join('\t'));
  }
}
