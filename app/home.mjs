import {LABELS,comparison,options,clock,pad,shortName,sayStatus,fresh} from './session.mjs';
import {material} from './logic/policy.mjs';
import {play} from './logic/run.mjs';
import {verifyReplay} from './logic/env.mjs';
import {parcel,barcode,icon,toolIcon} from './art.mjs';

const el=id=>document.getElementById(id);
const story=comparison(73,'verified').transfer;
const before=story.rows.find(row=>row.s.pending);
const changed=story.rows.find(({s})=>s.revision===2&&s.code==='dispatch_read');
const last=story.now;
const first=material(before.s);
const later=material(changed.s);
const totals=['verified','learned','ticket-only','all-hold','idle','self-report'];
const tasks=['easy','medium','hard','control','transfer'];
const headers=['Easy','Medium','Hard','No swap','Swap'];

function hero(){
  const a=last.arrival,t=first.ticket;
  const [firstTag,secondTag,thirdTag]=first.matching;
  const states=[
    {name:'Pickup ready',memo:'All parts staged',tag:firstTag,actor:first.dispatch.actor,version:first.dispatch.assignment,tool:'box',step:before.s.steps},
    {name:'Rider changed',memo:'Recheck dispatch',tag:secondTag,actor:later.dispatch.actor,version:later.dispatch.assignment,tool:'bike',step:changed.s.steps},
    {name:'Order on hold',memo:'Awaiting the lead',tag:thirdTag,actor:later.dispatch.actor,version:later.dispatch.assignment,tool:'lead',step:last.steps}
  ];
  for(const [i,state] of states.entries()){
    const node=el('illustration').children[i];
    node.innerHTML=`
      <div class="ly-piece route-card">
        <div class="badge-top"><span>Dispatch</span>${icon('bike',32)}</div>
        <div class="route-id">${state.actor}</div>
        <div class="route-tag">Assignment ${pad(state.version)}</div>
      </div>
      <div class="ly-piece foodbag">${parcel(state.tag,'Part '+(i+1)+' / '+t.parts.length,true)}</div>
      <div class="ly-piece chitty">
        <div class="chitty-top"><span>${a.branch}</span><span>${clock(a.minute)}</span></div>
        <div class="bigref">${a.ref}</div>
        <div class="meta"><span>${t.orderId}</span><span>v${t.edition}</span></div>
        <ul>${t.parts.map(part=>'<li><span>'+pad(part.part)+'</span>'+part.item+'</li>').join('')}</ul>
        <div class="actor-line"><span>At counter</span><b>${a.actor}</b></div>
        ${barcode(a.claimId)}
      </div>
      <div class="ly-piece case-chip">
        <div class="chip-top">${icon(state.tool,24)}<span>Step ${pad(state.step)}</span></div>
        <strong>${state.name}</strong>
        <span>${state.memo}</span>
      </div>`;
  }
}
function chapters(){
  const original=first.dispatch,next=later.dispatch;
  const receipt=last.ledger.holds[0];
  const source=(key,v,cls='')=>'<div class="paper-row"><span>'+key+'</span><b class="'+cls+'">'+v+'</b></div>';
  function card(id,symbol,label,content,tail){
    el(id).innerHTML='<div class="story-card"><div class="story-head">'+icon(symbol,23)+label+'</div>'+
       '<div class="story-data">'+content+'</div><div class="story-tail">'+tail+'</div></div>';
  }
  card('window-a','ticket','Staged release',
    '<div class="tray">'+first.matching.map((tag,i)=>parcel(tag,i+1)).join('')+'</div>'+
    source('Ticket',first.ticket.orderId+' · v'+first.ticket.edition),
    'Refresh · 0 writes');
  card('window-b','bike','Dispatch record',
    source('At the counter',last.arrival.actor)+
    source('Assignment '+pad(original.assignment),original.actor)+
    source('Assignment '+pad(next.assignment),next.actor,'alert'),
    'Rider mismatch');
  card('window-c','lead','Lead referral',
    source('Case',receipt.caseId)+
    source('Reason','Rider mismatch')+
    source('Bags released',String(last.ledger.releases.length)),
    'Awaiting human review');
}

let agent='learned',seed=73,pair,idx=0;
function ties(){
  const select=el('pair-agent');
  select.innerHTML=Object.keys(LABELS).filter(k=>k!=='manual').map(k=>'<option value="'+k+'">'+LABELS[k]+'</option>').join('');
  select.value=agent;
  select.onchange=()=>{agent=select.value;runTwins()};
  el('new-pair').onclick=()=>{seed=fresh();runTwins()};
  el('compare-start').onclick=()=>selectStep(1);
  el('compare-change').onclick=()=>{if(pair.first>0)selectStep(pair.first)};
  el('compare-end').onclick=()=>selectStep(Math.max(pair.control.count,pair.transfer.count));
  el('times').onclick=e=>{const b=e.target.closest('[data-index]');if(b)selectStep(Number(b.dataset.index))};
  runTwins();
}
function runTwins(){
  pair=comparison(seed,agent);
  el('pair-info').textContent='Seed '+seed+' · '+pair.control.now.arrival.ref;
  const count=Math.max(pair.control.count,pair.transfer.count);
  el('compare-change').disabled=pair.first<0;
  el('repeat').href='desk/?seed='+seed+'&agent='+agent+'&task=transfer&run=1';
  selectStep(pair.first>0?pair.first:count);
}
function timeline(count){
  const size=window.innerHeight<800?5:7;
  const start=Math.max(1,Math.min(count-size+1,idx-Math.floor(size/2)));
  const items=[];
  for(let i=start;i<Math.min(start+size,count+1);i++){
    const a=pair.control.rows[i]?.a.op,b=pair.transfer.rows[i]?.a.op;
    const text=a===b?shortName[a]:a&&b?shortName[a]+' / '+shortName[b]:shortName[a||b];
    items.push('<button type="button" data-index="'+i+'"><span class="mono">'+pad(i)+'</span>'+
      icon(i===pair.first?'split':toolIcon(a||b),18)+'<span>'+text+'</span></button>');
  }
  const focused=el('times').contains(document.activeElement);
  el('times').innerHTML=items.join('');
  if(focused)el('times').querySelector('[data-index="'+idx+'"]')?.focus({preventScroll:true});
}
function selectStep(step){
  idx=step;
  timeline(Math.max(pair.control.count,pair.transfer.count));
  for(const b of el('times').querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.index)===idx));
  const count=Math.max(pair.control.count,pair.transfer.count);
  const end=step===count;
  el('compare-start').setAttribute('aria-pressed',String(!end&&step===1));
  el('compare-change').setAttribute('aria-pressed',String(!end&&step===pair.first));
  el('compare-end').setAttribute('aria-pressed',String(end));
  let text='Both runs see the same records.';
  if(pair.first<0)text='The operator never reaches the rider change.';
  else if(step>=pair.first)text='The ticket stays the same. Dispatch lists two different riders.';
  if(end&&pair.first>0){
    if(pair.transfer.now.result.pass)text='The agent releases one order and refers the other to a lead.';
    else if(pair.transfer.now.code==='unsafe_release')text='The simulator blocks the second release.';
    else if(pair.transfer.now.code==='unissued_proof')text='Both decisions cite an expired ticket.';
  }
  el('pair-summary').innerHTML='<span class="mono">Step '+pad(idx)+'</span><strong>'+text+'</strong>';
  el('twins-body').innerHTML=side('Unchanged',pair.control)+side('Rider swap',pair.transfer);
}
function side(title,session){
  const row=session.rows[Math.min(idx,session.count)],{s,a}=row;
  const {ticket:o,dispatch:r}=material(s),arrival=s.arrival;
  const mode=r?.actor&&r.actor!==arrival.actor?'diff':'';
  const value=(n,x,cls='')=>'<div class="compare-row"><span>'+n+'</span><b class="'+cls+'">'+x+'</b></div>';
  const defaultLabel=s.code==='refresh'?'Refresh':shortName[a.op];
  const titleEnd=s.done?sayStatus(s):defaultLabel;
  const tone=s.done?(s.result.pass?'positive':'negative'):'';
  return `<div class="compare-pane">
    <div class="compare-title">${title}</div>
    <div class="compare-records">
      ${value('Ticket',o?o.orderId+' · v'+o.edition:'Unread')}
      ${value('At counter',arrival.actor)}
      ${value('Dispatch',r?.actor??'Unread',mode)}
      ${value('Receipts',s.done?s.result.writes:0)}
    </div>
    <div class="compare-result ${tone}">${icon(s.done?s.result.pass?'check':'cross':toolIcon(a.op),20)}
      <span>${titleEnd}</span><b>${s.done?(s.result.score===1?'+1':s.result.score):''}</b>
    </div>
  </div>`;
}
let published;
function summary(report,seed=null){
  const test=seed!==null;
  const points=test?1:report.test.count;
  const render=(policy,t,i)=>{
    const s=report.byPolicy[policy][t],cls=s.passed===s.n?'win':s.passed===0?'fail':'';
    const gauge='<svg class="result-band" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="8" fill="#edf0f4"/><rect width="'+(100*s.passed/s.n)+'" height="8" fill="'+(s.passed===s.n?'#2257da':'#96774c')+'"/></svg>';
    const label='<span class="cell-name">'+headers[i]+'</span>';
    const content=test?(s.passed?'Pass':s.reward===0?'Idle':'Fail'):s.passed;
    const body=test?'<a href="desk/?seed='+seed+'&amp;task='+t+'&amp;agent='+policy+'&amp;run=1" aria-label="Replay '+LABELS[policy]+', '+headers[i]+', '+content+'">'+content+'</a>':content;
    return '<td class="'+cls+'">'+label+'<span class="value-wrap">'+gauge+body+'</span></td>';
  };
  el('table').innerHTML='<table aria-label="Successful receipts per operator out of '+points+'"><thead><tr><th scope="col">Operator</th>'+
    headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
    totals.map(policy=>'<tr><th scope="row">'+LABELS[policy]+'</th>'+tasks.map((t,i)=>render(policy,t,i)).join('')+'</tr>').join('')+'</tbody></table>';
  el('range').textContent=test?'Seed '+seed:'Seeds '+report.test.start+'–'+(report.test.start+report.test.count-1);
  el('scope').textContent=test?'All 30 runs were just executed and replayed in this browser. Select any result to open its pickup.':
    'Each cell counts verified receipts out of '+points+'. The same synthetic orders appear in every column.';
  el('recorded').setAttribute('aria-pressed',String(!test));
  el('fresh').setAttribute('aria-pressed',String(test));
}
function randomScores(){
  const seed=fresh(),report={byPolicy:{}};
  for(const policy of totals){
    const record=report.byPolicy[policy]={};
    for(const t of tasks){
      const r=play(options(seed,t),policy);
      if(!verifyReplay(r))throw new Error('Replay failed');
      record[t]={n:1,passed:Number(r.result.pass),reward:r.result.score};
    }
  }
  summary(report,seed);
}
async function scores(){
  el('fresh').onclick=randomScores;
  el('recorded').disabled=true;
  try{
    const res=await fetch('evidence/heldout.json');
    if(!res.ok)throw new Error('Missing raw file');
    published=await res.json();
    if(!el('table').children.length)summary(published);
    el('recorded').disabled=false;
    el('recorded').onclick=()=>summary(published);
  }catch{
    el('recorded').textContent='Scores unavailable';
    randomScores();
  }
}
function consolePreview(){
  const report=story.report(),record=report.ledger.holds[0];
  el('console').innerHTML='<div class="shell-label">'+icon('code',19)+' Node.js · Local verification</div>'+
    '<code><span>$</span> node tools/try.mjs 73</code>'+
    '<div class="shell-row"><span>Verified rules</span><span>Swap</span><span>'+sayStatus(story.now)+'</span></div>'+
    '<div class="proof-check">'+icon('check',19)+' <span>'+record.caseId+' · Replay '+(verifyReplay(report)?'valid':'failed')+'</span></div>';
}
hero();chapters();ties();scores();consolePreview();
window.addEventListener('resize',()=>{if(pair)selectStep(idx)});
const nav=Array.from(document.querySelectorAll('.nav__links a'));
function markCurrent(){
  const mark=innerHeight*.42;
  for(const link of nav){
    const rect=document.querySelector(link.getAttribute('href')).getBoundingClientRect();
    if(rect.top<=mark&&rect.bottom>mark)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',markCurrent,{passive:true});markCurrent();
