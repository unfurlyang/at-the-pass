import {Session,TASKS,LABELS,PROBLEM,DECISIONS,options,fresh,seedNumber,esc,saveJSON,
        clock,pad,assignments,shortName,detail,explain,sayStatus} from '../session.mjs';
import {material,prepare,verified} from '../logic/policy.mjs';
import {POLICY} from '../logic/rules.mjs';
import {icon,parcel,barcode,toolIcon} from '../art.mjs';

const el=id=>document.getElementById(id);
const button=(id,art,text='')=>{el(id).innerHTML=icon(art)+(text?'<span>'+text+'</span>':'')};
const entries=o=>Object.entries(o).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('');
const query=new URLSearchParams(location.search);
const agent=Object.hasOwn(LABELS,query.get('agent'))?query.get('agent'):'learned';
const task=Object.hasOwn(TASKS,query.get('task'))?query.get('task'):'transfer';
const initialSeed=seedNumber(query.get('seed'))??73;
el('agent').innerHTML=entries(LABELS);el('agent').value=agent;
el('task').innerHTML=entries(TASKS);el('task').value=task;
el('seed').value=initialSeed;
button('help','help','Rules');button('random','roll','New order');button('reset','reset');
button('step','next','Step');button('finish','skip');button('close','close');
button('link','copy','Copy run link');button('save','save','Save JSON');button('raw','code','Inspect step');

let run,cursor=0,timer,playing=false,chosen=new Set(),parts=new Set(),reason='mismatch',guided=false;
const current=()=>run.rows[cursor].s;
const manual=()=>run.agent==='manual';
const atEnd=()=>cursor===run.count;
const allowed=()=>manual()&&atEnd()&&!run.done;
const flash=t=>{el('notice').textContent=t};
function clearChoices(){chosen.clear();parts.clear();reason='mismatch';guided=false}
function pause(){clearTimeout(timer);playing=false}
function seedValid(){
  const valid=seedNumber(el('seed').value)!==null;
  el('seed-error').textContent=valid?'':'Enter an order seed from 0 to 4294967295.';
  el('seed').setAttribute('aria-invalid',String(!valid));
  return valid;
}
function route(){
  const u=new URL(location.href);
  u.search='';
  for(const [k,v] of Object.entries({seed:run.options.seed,task:el('task').value,agent:run.agent}))u.searchParams.set(k,v);
  history.replaceState(null,'',u);
}
function restart(autoplay=false){
  pause();
  if(!seedValid()){
    if(run){el('agent').value=run.agent;el('task').value=run.options.mode==='standard'?run.options.level:run.options.mode;paint()}
    el('seed').focus();return;
  }
  run=new Session(options(Number(el('seed').value),el('task').value),el('agent').value);
  cursor=0;flash('');clearChoices();route();paint();
  if(autoplay&&!manual())start();
}
function chooseStep(n){
  pause();cursor=Math.max(0,Math.min(n,run.count));paint();
}
function act(input){
  if(!allowed())return;
  const old=run.now.revision;
  run.advance(input);cursor=run.count;
  if(run.now.revision!==old)clearChoices();
  flash('');paint();
}
function step(){
  if(!atEnd()){cursor++;return}
  if(!run.done&&!manual()){run.advance();cursor=run.count}
}
function start(){
  if(manual()||playing)return;
  if(atEnd()&&run.done)restart(false);
  if(!seedValid())return;
  flash('');playing=true;cycle();
}
function cycle(){
  if(!playing)return;
  step();
  if(run.done&&atEnd())pause();
  paint();
  if(!playing)return;
  const delay=current().code==='refresh'?1700:current().code==='dispatch_read'?1100:current().code==='wait'?120:660;
  timer=setTimeout(cycle,delay);
}
function toggleOwner(){
  pause();
  if(manual()&&atEnd()){
    if(run.done){el('agent').value='learned';restart();return}
    run=run.fork(cursor,'learned');el('agent').value=run.agent;
    flash('Q learner is continuing from step '+cursor+'.');
  }else{
    if(current().done)cursor=0;
    run=run.fork(cursor);el('agent').value=run.agent;
    flash('Your turn. You kept '+cursor+' steps. The earlier evidence still follows the same expiry rules.');
  }
  clearChoices();route();paint();
  if(!manual())start();
}
function inspect(title,body){
  pause();paint();
  el('modal-title').textContent=title;el('modal-body').innerHTML=body;
  el('modal').showModal();el('modal').scrollTop=0;
}
function showStep(){
  const {s,a}=run.rows[cursor];
  const render=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
  inspect('Step '+cursor+' · '+(a?shortName[a.op]:'Arrival'),
    (a?'<h3>Action</h3>'+render(a):'')+
    (s.done?'<h3>Final receipt and checks</h3>'+render({result:s.result,ledger:s.ledger}):'')+
    '<h3>Observation</h3>'+render(s));
}
function ticket(s){
  const a=s.arrival,{ticket:o,dispatch:r,lead}=material(s),check=assignments(s);
  el('branch').textContent=a.branch;el('time').textContent=clock(a.minute);
  el('ticket-content').innerHTML=`
    <div class="reference"><strong>${a.ref}</strong><span class="mono">Rev ${pad(s.revision)}</span></div>
    <div class="sources">
      <div><span>At counter</span><b>${a.actor}</b></div>
      <div><span>Dispatch</span><b class="${check.tone}">${check.text}</b></div>
      <div><span>Claim</span><b>${a.claimId}</b></div>
    </div>
    <div class="note"><span>Unverified rider note</span><p>“${esc(a.note)}”</p></div>
    <div class="order-head"><b>Kitchen ticket</b><span class="mono">${o?o.orderId+' / v'+o.edition:'Unread'}</span></div>
    ${o?'<ul class="items">'+o.parts.map(p=>'<li><span>'+pad(p.part)+'</span>'+p.item+'</li>').join('')+'</ul>'+
      '<div class="record-status">'+o.status+(o.priorReceipt?' · '+o.priorReceipt.station:'')+'</div>':
      '<p class="empty">Read the ticket to see which parts belong to this order.</p>'}
    ${lead?'<div class="leadcase">Lead case '+lead.caseId+'<br>Awaiting human review</div>':''}
    <div class="ref-bar">${barcode(a.claimId)}</div>`;
}
function shelf(s){
  const {ticket:o,matching}=material(s),scanned=s.evidence.filter(e=>e.source==='bag');
  el('scans').textContent=s.done&&s.code==='release'?s.shelf.length+' left':scanned.length+' of '+s.shelf.length+' scanned';
  const can=allowed()&&!s.pending;
  const bags=s.shelf.map((tag,i)=>{
    const scan=scanned.find(x=>x.value.tag===tag),b=scan?.value;
    const reason=!b?'Scan':!o?'Scanned':b.orderId!==o.orderId?'Other order':b.edition!==o.edition?'Old edition':
       b.seal!=='intact'?'Open seal':matching.includes(tag)?'Part '+b.part:'Wrong item';
    const tone=!b||!o?'':matching.includes(tag)?'good':'risk';
    const selected=chosen.has(tag);
    const label=can?(b?(selected?'Deselect ':'Select '):'Scan '):'View ';
    return `<button type="button" class="bag ${tone} ${selected?'picked':''} ${scan&&scan===s.evidence.at(-1)&&s.code==='scanned'?'last':''}"
       data-tag="${tag}" aria-label="${label}${tag} · ${reason}" ${can&&b?'aria-pressed="'+selected+'"':''}>
      <span class="bay">${pad(i+1)}</span>${parcel(tag,i+1)}
      <b>${tag}</b><small>${tone?icon(tone==='good'?'check':'cross',14):''}${reason}</small>
    </button>`;
  }).join('');
  el('bags').dataset.count=s.shelf.length;
  el('bags').innerHTML=bags||'<p class="empty">The shelf is empty.</p>';
  const last=s.evidence.at(-1);
  const selected=last?.source==='bag'&&s.code==='scanned'?last.value:null;
  let body=s.message;
  if(selected)body=selected.item+' · '+selected.orderId+' · v'+selected.edition+' · seal '+selected.seal;
  if(s.pending)body='Staged '+DECISIONS[s.pending.decision.kind].toLowerCase()+' · '+s.pending.proof.length+' citations · awaiting commit';
  if(s.done&&s.result.pass)body=detail(run.rows[cursor].a,s);
  if(s.done&&s.code==='hold')body+=' · All bags retained';
  if(!s.done&&s.code==='dispatch_read'&&assignments(s).tone==='risk')body='Dispatch has '+assignments(s).text+'. The rider at the window is '+s.arrival.actor+'.';
  if(!s.done&&s.code==='reset')body=manual()?'Start with the ticket and dispatch. Select a bag to scan it.':'Use Step for one action or Run agent for the whole order.';
  el('readout').innerHTML=icon(s.code==='refresh'?'reset':s.done?'ledger':'scan',20)+'<span>'+esc(body)+'</span>';
  el('readout').className=s.code==='refresh'||s.done&&!s.result.pass?'alert':'';
}
function journal(s){
  const box=el('log');
  const bottom=atEnd()||playing;
  el('count').textContent=pad(cursor)+' / '+s.limit;
  const line=(row,i)=>{
    const a=row.a,t=row.s;
    return `<button class="logrow" data-at="${i}" aria-label="Step ${i} · ${a?shortName[a.op]:'Pickup opened'}" ${cursor===i?'aria-current="step"':''}>
       <span class="number">${pad(i)}</span>${icon(a?toolIcon(a.op):'bike',17)}
       <span><b>${a?shortName[a.op]:'Pickup opened'}</b><span class="subline">${a?esc(detail(a,t)):t.arrival.ref+' · '+t.arrival.actor}</span></span>
       <span class="mono">${t.done?(t.result.score>0?'+1':t.result.score===0?'0':'−1'):t.code==='refresh'?'↻':'r'+t.revision}</span></button>`;
  };
  box.innerHTML=run.rows.map(line).join('');
  if(!run.count)box.insertAdjacentHTML('beforeend','<div class="blanklog">'+icon('list',26)+'<p>Each tool call appears here. Select a step to review its evidence.</p></div>');
  const active=box.querySelector('[aria-current]');
  if(bottom)box.scrollTop=box.scrollHeight;
  else if(active){
    const t=active.getBoundingClientRect(),p=box.getBoundingClientRect();
    if(t.top<p.top||t.bottom>p.bottom)box.scrollTop+=t.top-p.top-p.height/2+t.height/2;
  }
}
function status(s){
  const old=!atEnd();
  const state=old?'Reviewing step '+cursor:sayStatus(s);
  const grade=s.done?(s.result.pass?'+1':' '+s.result.score):'0';
  const receipt=s.done?s.result.writes:0;
  el('verdict').innerHTML=`<strong>${icon(old?'back':s.done?s.result.pass?'check':'cross':'list',20)}${state}</strong>
    <span class="score-bits">Reward <b>${grade}</b> · Writes <b>${receipt}</b> · Proof <b>${s.evidence.length}</b></span>`;
  el('verdict').className=s.done?(s.result.pass?'won':'lost'):'';
  el('position').textContent=pad(cursor)+' / '+pad(run.count);
  el('cursor').max=Math.max(1,run.count);
  el('cursor').value=cursor;el('cursor').disabled=!run.count;
  el('latest').disabled=!old;
  el('save').disabled=!run.done||old;
  el('step').disabled=playing||(atEnd()&&(manual()||run.done));
  el('finish').disabled=manual()||playing||run.done;
  el('run').disabled=manual();
  button('run',playing?'pause':s.done?'reset':'play',playing?'Pause':s.done?'Run again':'Run agent');
  button('switch',manual()&&atEnd()?'play':'hand',manual()&&atEnd()?'Let agent run':old?'Take over here':'Take over');
}
function controls(s){
  const h=el('operator');h.hidden=!manual();
  if(!manual())return;
  if(!atEnd()){
    h.innerHTML='<p>Reviewing a prior step. Use Take over here to start a new branch.</p>';return;
  }
  if(s.done){
    h.innerHTML='<p>'+esc(s.message)+'</p><button data-do="reset">Try again</button>';return;
  }
  const {ticket:o,dispatch:r,lead,unseen}=material(s);
  const valid=o&&r;
  const tool=(cmd,text,ok=true,main=false)=>'<button data-do="'+cmd+'"'+(ok?'':' disabled')+(main?' class="primary"':'')+'>'+text+'</button>';
  const v=verified(s);
  const hint='<div class="manual-head"><h2>Your tools</h2>'+tool('hint',guided?'Hide hint':'Show hint')+'</div>'+
    (guided?'<p class="tip">'+esc(explain(s))+'<br><b>Next tool</b> <code>'+esc(v.op)+'</code>'+(v.tag?' · '+v.tag:'')+'</p>':'');
  if(s.pending){
    h.innerHTML=hint+'<p>Staged '+esc(s.pending.decision.kind)+' with '+s.pending.proof.length+' citations.</p><div class="line">'+tool('commit','Commit decision',true,true)+tool('stop','Stop')+'</div>';return;
  }
  const reasonOptions=Object.entries(PROBLEM).map(([v,t])=>'<option value="'+v+'"'+(v===reason?' selected':'')+'>'+t+'</option>').join('');
  const partButtons=o?.parts.map(p=>'<button data-part="'+p.part+'" aria-pressed="'+parts.has(p.part)+'">Part '+p.part+'</button>').join('');
  h.innerHTML=hint+'<div class="line">'+tool('read','Read ticket',!o,!o)+tool('dispatch','Check dispatch',!r,!!o&&!r)+tool('scan','Scan next',!!unseen.length)+'</div>'+
    (valid?`<div class="decision-fields">
      <p>Click a bag to scan it. Click again to select it for release. Current evidence is cited automatically.</p>
      <div class="line">${tool('release','Stage release ('+chosen.size+')',!!chosen.size)}${tool('duplicate','Log duplicate')}</div>
      <div class="line"><label for="reason">Lead referral<select id="reason" ${lead?'disabled':''}>${reasonOptions}</select></label>
       ${lead?tool('hold','Stage hold',true,true):tool('page','Page lead')}</div>
      <div><span class="key">Missing parts</span><div class="line">${partButtons}${tool('remake','Stage remake',parts.size>0)}</div></div>
    </div>`:'<p>Check both records before choosing a decision.</p>')+
    '<div class="line small-tools">'+tool('wait','Wait')+tool('stop','Stop')+'</div>';
}
function paint(){
  const s=current(),focus=document.activeElement;
  const anchor=focus?.dataset?.tag?['tag',focus.dataset.tag]:focus?.dataset?.at?['at',focus.dataset.at]:focus?.dataset?.part?['part',focus.dataset.part]:focus?.dataset?.do?['do',focus.dataset.do]:null;
  el('desk').classList.toggle('manual',manual());
  ticket(s);shelf(s);journal(s);status(s);controls(s);
  if(!playing&&anchor&&!focus.isConnected){
    let button=document.querySelector('[data-'+anchor[0]+'="'+anchor[1]+'"]:not([disabled])');
    if(!button)button=document.querySelector('#operator button.primary:not(:disabled),#operator button:not(:disabled)');
    button?.focus({preventScroll:true});
  }
}
function showBag(tag){
  const s=current(),scan=s.evidence.find(x=>x.source==='bag'&&x.value.tag===tag);
  if(allowed()&&!s.pending){
    if(scan){if(chosen.has(tag))chosen.delete(tag);else chosen.add(tag);paint()}
    else act({op:'scan',tag});
    return;
  }
  inspect(tag,scan?'<p>Scan from revision '+scan.epoch+'</p><pre>'+esc(JSON.stringify(scan,null,2))+'</pre>':
    '<p>This bag has no current scan. Take over the run to scan it or let the agent continue.</p>');
}
function showHelp(){
  inspect('How to resolve a pickup','<p>Each action costs one step. Read the two records. A hard case refreshes at the first commit. No bags leave during that update.</p><h3>Decision rules</h3><ol>'+
    POLICY.slice(1).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol><h3>Practice controls</h3><p>In manual mode, select a bag once to scan and again to choose it for release. Select part numbers for remakes. Use Stage, then Commit. A wrong final decision ends the run.</p><p>Review any step in the log. Take over here keeps the prefix and replaces subsequent actions. Copy run link shares the starting order and current policy. Save JSON preserves the exact actions.</p><h3>Scoring</h3><p>One verified receipt earns +1. A timeout or stop earns 0. An unsafe or invalid decision earns −1 with no receipt. A hold always waits for a human outside this exercise.</p><a href="https://github.com/unfurlyang/at-the-pass/blob/main/docs/protocol.md">Read the full agent protocol ↗</a>');
}
function dispatch(cmd){
  const s=current();
  switch(cmd){
    case 'raw':showStep();return;
    case 'help':showHelp();return;
    case 'close':el('modal').close();return;
    case 'reset':restart();return;
    case 'switch':toggleOwner();return;
    case 'random':el('seed').value=fresh();restart();return;
    case 'step':pause();step();paint();return;
    case 'run':if(playing){pause();paint()}else start();return;
    case 'finish':
      pause();if(!manual()){run.finish();cursor=run.count;paint()}return;
    case 'latest':chooseStep(run.count);return;
    case 'link':{
      const url=location.href;
      const fallback=()=>inspect('Link to starting order','<p>Copy this link to reopen the starting order. Save JSON for an exact action record.</p><pre>'+esc(url)+'</pre>');
      if(!navigator.clipboard?.writeText){fallback();return}
      navigator.clipboard.writeText(url).then(()=>flash('Copied a link to the starting order and operator. Save JSON to preserve the exact actions.'),fallback);return;
    }
    case 'save':{
      if(!run.done)return;
      const r=run.report();
      saveJSON('pickup-'+r.options.seed+'-'+el('task').value+'-'+run.agent+'.json',r);
      flash('Replay checked. Verify the saved file with node cli.mjs verify FILE.json.');
      return;
    }
  }
  if(!allowed())return;
  const {unseen}=material(s);
  switch(cmd){
    case 'hint':guided=!guided;paint();break;
    case 'read':act({op:'read_ticket'});break;
    case 'dispatch':act({op:'check_dispatch'});break;
    case 'scan':if(unseen.length)act({op:'scan',tag:unseen[0]});break;
    case 'page':act({op:'page_lead',reason});break;
    case 'duplicate':act(prepare(s,{kind:'duplicate'}));break;
    case 'hold':act(prepare(s,{kind:'hold',reason}));break;
    case 'release':act(prepare(s,{kind:'release',tags:[...chosen]}));break;
    case 'remake':act(prepare(s,{kind:'remake',parts:[...parts]}));break;
    case 'commit':act({op:'commit',id:s.pending.id});break;
    case 'stop':case 'wait':act({op:cmd});break;
  }
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.do){dispatch(b.dataset.do);return}
  if(b.dataset.tag){showBag(b.dataset.tag);return}
  if(b.dataset.at){chooseStep(Number(b.dataset.at));return}
  if(b.dataset.part&&allowed()){
    const k=Number(b.dataset.part);
    if(parts.has(k))parts.delete(k);else parts.add(k);
    paint();
  }
});
el('cursor').addEventListener('input',e=>chooseStep(Number(e.target.value)));
document.addEventListener('change',e=>{
  if(e.target.id==='reason'){reason=e.target.value;return}
  if(['task','agent','seed'].includes(e.target.id))restart();
});
el('seed').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();el('seed').blur()}});
el('seed').addEventListener('input',()=>{pause();paint()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){pause();paint()}});
restart();
if(query.get('run')==='1'&&!manual())start();
