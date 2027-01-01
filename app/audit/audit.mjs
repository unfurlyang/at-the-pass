import {auditBatch,batches,suite,metrics,caseId,getRow,read,byStep,findSplit} from './metrics.mjs';
import {LABELS,pad,esc,saveJSON} from '../session.mjs';
import {icon} from '../art.mjs';
const q=new URLSearchParams(location.search);
const el=id=>document.getElementById(id);
const raw=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
const groups={};
let panel=['trace','scores','fix'].includes(q.get('panel'))?q.get('panel'):'trace';
let batch=Object.hasOwn(batches,q.get('batch'))?q.get('batch'):'after';
let agent=q.get('agent')||'verified',task=Object.hasOwn(suite,q.get('task'))?q.get('task'):'transfer';
let picked=q.has('step')&&/^\d+$/.test(q.get('step'))?Number(q.get('step')):null;
const block=()=>groups[batch];
const active=()=>getRow(block(),agent,task);
const policies=()=>Object.fromEntries([...new Set(block().runs.map(r=>r.agent))].map(key=>[key,LABELS[key]]));
const pick=(name,label,choices,sel)=>'<label for="'+name+'">'+label+'<select id="'+name+'">'+Object.entries(choices).map(([key,t])=>'<option value="'+key+'"'+(key===sel?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
function fixState(){
  if(!Object.hasOwn(policies(),agent))agent=Object.keys(policies())[0];
  if(!active())task=caseId(block().runs[0]);
}
function route(){
  const url=new URL(location.href);url.search='';
  for(const [k,v] of Object.entries({panel,batch,agent,task,step:picked}))if(v!==null)url.searchParams.set(k,v);
  history.replaceState(null,'',url);
}
function go(which){
  fixState();panel=which;
  for(const b of document.querySelectorAll('[data-panel]'))b.setAttribute('aria-pressed',String(b.dataset.panel===panel));
  if(panel==='trace')trace();
  if(panel==='scores')scores();
  if(panel==='fix')fix();
  route();
}
function fieldset(kind){
  return `<div class="filters">
    ${pick('batch','Experiment',batches,batch)}
    ${kind==='trace'?pick('agent','Operator',policies(),agent)+pick('task','Scenario',suite,task):
      '<div class="column-note"><span>Four tasks per policy · Seed '+block().runs[0].report.options.seed+'</span><span>Each cell opens the recorded run.</span></div>'}
    <button type="button" data-export="${kind}">${icon('save')} Save ${kind==='trace'?'run':'batch'}</button>
  </div>`;
}
const mark=n=>'<span class="mark-score '+(n?'yes':'no')+'">'+(n?'1':'0')+'</span>';
function scorebar(row){
  return '<div class="meter">'+Object.entries(metrics).map(([name,label])=>'<div>'+label+mark(row.audit.evals[name].passed)+'</div>').join('')+
    '<div class="result '+(row.audit.pass?'good':'risk')+'">'+icon(row.audit.pass?'check':'cross',18)+(row.audit.pass?'Pass':'Fail')+'</div></div>';
}
function shape(row){
  const root=row.spans.find(s=>!s.parent),check=row.spans.find(s=>s.name==='alk.independent_audit');
  return [root,...byStep(row),check];
}
function preferred(row){
  const i=shape(row).findIndex(sp=>sp.name==='window.check_dispatch'&&sp.attributes['window.revision']===2);
  return i>0?i:row.report.events.length;
}
const clue=(sp,row)=>{
  const out=read(sp,'output');
  if(!sp.parent)return out.code;
  if(!sp.attributes['window.step'])return Object.values(out.evals).filter(e=>e.passed).length+' / '+Object.keys(out.evals).length;
  if(out.read){
    const r=out.read;
    if(r.source==='ticket')return r.value.orderId+' · v'+r.value.edition;
    if(r.source==='dispatch')return r.value.actor||'unavailable';
    if(r.source==='bag')return r.value.tag;
    return r.value.caseId;
  }
  if(out.code==='staged')return read(sp,'input').decision.kind;
  return out.code;
};
function spanName(s){
  if(!s.parent)return s.name;
  if(!s.attributes['window.step'])return 'alk.independent_audit';
  return s.name.substring(7);
}
function trace(){
  const row=active(),nodes=shape(row);
  if(picked===null||picked>=nodes.length)picked=preferred(row);
  const n=nodes.length,root=nodes[0];
  el('panel').innerHTML=fieldset('trace')+`
   <div class="trace-layout">
     <section class="tree" aria-label="Complete trace">
       <div class="pane-title"><h2>${row.report.events.length} actions</h2><span>${n} spans · ${(root.duration_us/1000).toFixed(2)} ms</span></div>
       <ol class="spans">${nodes.map((sp,i)=>`
         <li><button data-node="${i}" class="span-row ${!i||i===n-1?'root':''} ${read(sp,'output').code==='refresh'?'refresh':''}">
           <span>${!i?'●':i===n-1?'✓':pad(i)}</span><b>${esc(spanName(sp))}</b><span>${esc(clue(sp,row))}</span>
         </button></li>`).join('')}</ol>
     </section>
     <section class="span-detail" aria-label="Selected span">
       ${scorebar(row)}
       <div id="picked"></div>
       <div class="trace-id"><span>Trace</span><code>${root.trace}</code></div>
     </section>
   </div>`;
  selectSpan(picked);
}
function selectSpan(i){
  picked=i;const row=active(),sp=shape(row)[i];
  for(const b of document.querySelectorAll('[data-node]'))b.setAttribute('aria-pressed',String(Number(b.dataset.node)===i));
  const isCheck=sp.name==='alk.independent_audit';
  const result=read(sp,'output'),input=read(sp,'input');
  const description=(!sp.parent?'Agent':isCheck?'Agent Learning Kit':'Step '+i+' · Revision '+sp.attributes['window.revision'])+' · '+(sp.duration_us>0?sp.duration_us.toFixed(2)+' µs':'Below timer resolution');
  const note=result.read?.source==='dispatch'&&row.initial.arrival.actor!==result.read.value.actor?
       '<p class="callout">'+icon('bike',20)+'<span>Rider at counter <b>'+row.initial.arrival.actor+'</b>. Dispatch now lists <b>'+(result.read.value.actor||'no verified rider')+'</b>.</span></p>':'';
  el('picked').innerHTML=`<div class="pickhead"><span class="key">${description}</span><h2>${esc(sp.name)}</h2></div>
    ${note}
    <div class="ios"><div><h3>${isCheck?'Ledger':'Input'}</h3>${raw(input)}</div>
    <div><h3>${isCheck?'Local evals':'Output'}</h3>${raw(result)}</div></div>
    <div class="exit"><span>Terminal outcome</span><code>${row.report.result.code}</code></div>`;
  route();
}
function scores(){
  const group=block(),cells=Object.keys(suite),ids=Object.keys(policies());
  const totals=group.runs.reduce((acc,row)=>{
    for(const k of Object.keys(metrics))acc[k]+=Number(row.audit.evals[k].passed);
    return acc;
  },{tool_outcome:0,proof_coverage:0,replay:0});
  el('panel').innerHTML=fieldset('scores')+`
   <section class="score-sheet" aria-label="Test results">
   <div class="score-head"><h2>Agent Learning Kit · Exact checks</h2>
     <div class="legend"><span>${mark(true)} Pass</span><span>${mark(false)} Fail</span></div></div>
   <div class="score-table">
    <div class="score-row headings"><span>Operator</span>${Object.values(suite).map(t=>'<span>'+t+'</span>').join('')}<span>Passed</span></div>
    ${ids.map(id=>`<div class="score-row">
      <b>${LABELS[id]}</b>
      ${cells.map(k=>{
        const row=getRow(group,id,k);
        return '<button data-drill="'+id+'|'+k+'" aria-label="'+LABELS[id]+' · '+suite[k]+' · '+(row.audit.pass?'passed':'failed')+'"><span class="cell-title">'+suite[k]+'</span>'+
          '<span class="triple">'+Object.keys(metrics).map(m=>mark(row.audit.evals[m].passed)).join('')+'</span><code>'+row.report.result.code+'</code></button>';
       }).join('')}
      <strong><span class="mobile-label">Passed </span>${group.runs.filter(r=>r.agent===id&&r.audit.pass).length} / ${cells.length}</strong>
    </div>`).join('')}
   </div>
   <div class="legend-explain">
     ${Object.entries(metrics).map(([key,label],i)=>'<div><b>'+(i+1)+' · '+label+' <span>'+totals[key]+'/'+group.runs.length+'</span></b><p>'+[
        'Did the ledger match the independently computed outcome?',
        'Did the receipt cite the right records from the current revision?',
        'Did the recorded actions reproduce the report? Failures can replay too.'
     ][i]+'</p></div>').join('')}
   </div></section>
   <p class="formula">A pickup passes when all three checks score 1. Each experiment uses four synthetic scenarios. Larger tests are under <a href="../#scores">Results</a>.</p>`;
}
function fix(){
  const old=getRow(groups.baseline,'ticket-only','transfer'),now=getRow(groups.after,'verified','transfer');
  const x=findSplit(old,now);
  const card=(row,label,copy,file)=>{
    const r=row.report.result,p=row.audit.pass;
    const evt=row.report.events[x.choice-1];
    const terminal=row.report.events.at(-1);
    const count=groups[file].runs.filter(e=>e.agent===row.agent&&e.audit.pass).length;
    return `<article class="side-by-side">
      <div class="pane-title"><h2>${label}</h2><b class="${p?'good':'risk'}">${count} / 4 passed</b></div>
      <div class="inside"><p>${copy}</p>
      <div class="call"><span>Step ${x.choice}</span><code>${evt.action.op}</code><span>${evt.code}</span></div>
      <div class="call"><span>Step ${terminal.step}</span><code>${terminal.action.op}</code><span class="${p?'good':'risk'}">${r.code}</span></div>
      <div class="effect">
        <span><b>${r.writes}</b> ledger ${r.writes===1?'entry':'entries'}</span>
        <span><b>${row.report.ledger.releases.length}</b> releases</span>
        <span><b>${r.score>0?'+':''}${r.score}</b> reward</span>
      </div>
      <button class="show-run" data-which="${file}">Inspect full trace ${icon('right')}</button>
      </div>${scorebar(row)}
    </article>`;
  };
  el('panel').innerHTML=`
   <div class="difference">
    <div><span>Same kitchen ticket</span><b>${x.ticket} · v${x.edition}</b></div>
    <div><span>Rider at the counter</span><b>${x.was}</b></div>
    <div><span>Dispatch at step ${x.step}</span><b>${x.was} ${icon('right',22)} <span>${x.now}</span></b></div>
   </div>
   <div class="sides">
    ${card(old,'Before · Ticket only','The first policy checks the order ID but ignores the new rider. It continues scanning and attempts to release the bags.','baseline')}
    ${card(now,'After · Rider check','The corrected policy compares dispatch with the rider at the counter. It pages the lead and records a hold for human review.','after')}
   </div>
   <div class="formula">Recorded on seed ${old.report.options.seed}. Both policies see identical records through step ${x.step}. On the <a href="?batch=after&amp;agent=verified&amp;task=control">unchanged control</a>, the corrected policy releases the matched bags.</div>`;
}
function handleClick(e){
  const b=e.target.closest('button');
  if(!b)return;
  const d=b.dataset;
  if(d.panel)go(d.panel);
  if(d.node!==undefined)selectSpan(Number(d.node));
  if(d.export)saveJSON('local-traceai-'+batch+(d.export==='trace'?'-'+agent+'-'+task:'')+'.json',d.export==='trace'?active():block());
  if(d.drill){[agent,task]=d.drill.split('|');picked=null;go('trace')}
  if(d.which){batch=d.which;agent=batch==='after'?'verified':'ticket-only';task='transfer';picked=null;go('trace')}
}
async function init(){
  let n=0,spans=0;
  for(const key of Object.keys(batches)){
    const request=await fetch('../evidence/'+key+'.json');
    if(!request.ok)throw new Error('The local trace file is unavailable.');
    const data=await request.json();
    const result=auditBatch(data);
    groups[key]=data;n+=data.runs.length;spans+=result.spans;
  }
  const sdk=groups.after.provenance.sdk;
  el('summary').innerHTML='<span>'+icon('check',18)+n+' runs replayed · '+spans+' recorded spans</span><code>fi-instrumentation-otel '+sdk['fi-instrumentation-otel']+' · agent-learning-kit '+sdk['agent-learning-kit']+'</code>';
  document.addEventListener('click',handleClick);
  document.addEventListener('change',e=>{
    const key=e.target.id;
    if(key==='batch')batch=e.target.value;
    if(key==='agent')agent=e.target.value;
    if(key==='task')task=e.target.value;
    picked=null;go(panel);el(key)?.focus({preventScroll:true});
  });
  go(panel);
}
init().catch(e=>{
  el('summary').textContent='Could not validate the local files. See the public data and reproduction steps on GitHub. '+e.message;
  el('summary').classList.add('error');
});
