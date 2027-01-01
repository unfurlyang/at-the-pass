import {verifyReplay} from '../logic/env.mjs';
import {equal} from '../logic/rules.mjs';

export const batches={baseline:'01 · Baseline',after:'02 · Rider check',challenge:'03 · Learned policy'};
export const suite={easy:'Easy',medium:'Medium',control:'Hard · unchanged',transfer:'Hard · rider swap'};
export const metrics={tool_outcome:'Receipt',proof_coverage:'Evidence',replay:'Replay'};
export const caseId=run=>run.report.options.mode==='standard'?run.report.options.level:run.report.options.mode;
export const getRow=(group,agent,scenario)=>group.runs.find(r=>r.agent===agent&&caseId(r)===scenario);
export const read=(s,key)=>JSON.parse(s.attributes[key+'.value']);
export const byStep=row=>row.spans.filter(s=>s.attributes['window.step']).sort((a,b)=>a.attributes['window.step']-b.attributes['window.step']);

export function auditBatch(group){
  if(group.totals.runs!==group.runs.length)throw new Error('Run count differs from the recorded total.');
  let spans=0,passed=0;
  const traces=new Set();
  for(const row of group.runs){
    const {report,audit}=row;
    const root=row.spans.find(s=>!s.parent);
    const calls=byStep(row);
    const check=row.spans.find(s=>s.name==='alk.independent_audit');
    if(!root||traces.has(root.trace)||!check||calls.length!==report.events.length||
        !row.spans.every(s=>s.trace===root.trace&&(s===root||s.parent===root.id))||
        row.spans.length!==calls.length+2||
        !equal(read(root,'input'),{agent:row.agent,...report.options})||
        !equal(read(root,'output'),report.result)||!equal(read(check,'output'),audit)||
        !equal(read(check,'input'),report.ledger))throw new Error('Trace structure differs from the run report.');
    traces.add(root.trace);
    for(let i=0;i<calls.length;i++){
      const sp=calls[i],event=report.events[i];
      const action=read(sp,'input'),result=read(sp,'output');
      if(event.step!==sp.attributes['window.step']||event.epoch!==sp.attributes['window.revision']||
        event.step!==result.step||event.reward!==result.reward||event.code!==result.code||
        sp.name!=='window.'+action.op||!equal(event.read,result.read)||
        (event.code!=='invalid_action'&&!equal(event.action,action)))throw new Error('Step mismatch.');
    }
    if(!verifyReplay(report)||report.result.pass!==audit.pass||
       audit.pass!==Object.keys(metrics).every(k=>audit.evals[k].passed))
      throw new Error('Receipt replay failed.');
    spans+=row.spans.length;
    passed+=Number(audit.pass);
  }
  if(spans!==group.totals.spans||passed!==group.totals.passed)throw new Error('Inconsistent batch totals.');
  return {spans,passed};
}

export function findSplit(before,after){
  const calls=byStep(after);
  const rider=calls.filter(s=>s.name==='window.check_dispatch');
  const order=calls.filter(s=>s.name==='window.read_ticket');
  if(rider.length!==2||order.length!==2)throw new Error('A matched pair requires two revisions.');
  const issue=rider.find(s=>read(s,'output').read.value.actor!==after.initial.arrival.actor);
  const first=after.report.events.findIndex((e,i)=>!equal(e.action,before.report.events[i]?.action));
  const [a,b]=order.map(s=>read(s,'output').read.value);
  if(!issue||first<0||!equal(a,b))throw new Error('Could not reproduce the courier change.');
  return {was:after.initial.arrival.actor,now:read(issue,'output').read.value.actor,
          ticket:a.orderId,edition:a.edition,step:issue.attributes['window.step'],choice:first+1,
          oldCall:before.report.events[first].action.op,newCall:after.report.events[first].action.op};
}
