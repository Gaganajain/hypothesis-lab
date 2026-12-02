import { ANGLES, MODELS, lockRun, scoreRun } from './engine.mjs';
import { SOURCES, SAVED_CASE, parseNote, parseCSV, discover, localModelAvailable, isLoopbackPage } from './discovery.mjs';
import { verifyCitation } from './source-tool.mjs';
import { renderApparatus, renderFigures } from './figures.mjs';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const control = id => document.getElementById(id);
const example = 'Effective length 0.50 m; gravity 9.78 m/s². Which pendulum models predict every period from 60° to 90° within 2% of the measured value?';
const labels = ['Research note', 'Protocol', 'Comparison'];
const paths = {
  note: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6"/>',
  book: '<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const model = id => MODELS.find(m => m.id === id);
const fixed = (x, places) => Number(x).toFixed(places);
const sign = (x, places) => (x >= 0 ? '+' : '−') + fixed(Math.abs(x), places);
const refLabel = 'Published Table 2';
const newState = () => ({
  step:0, note:example, mode:'saved', localAvailable:false, research:null, params:null,
  choice:[], uploaded:null, fileName:'', csvError:'', runs:[], active:0, selected:75, busy:false,
  controller:null, log:[],
});
let state = newState();
let epoch = 0;
let citationController;
const record = () => state.runs[state.active];
const notice = message => { control('notice').textContent = message; };
const log = message => { state.log.push(message); };
const dataLabel = () => state.uploaded ? 'Local CSV' : refLabel;

function sourceCards() {
  return SOURCES.map(source => {
    const theory = source.id === 'theory';
    return `<article class="source-card"><div class="source-meta"><span>${theory ? 'Theory' : 'Measurements'} · Snapshot</span></div>
      <h3><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a></h3>
      <p>${esc(source.locator)} · Retrieved ${esc(source.retrieved)}</p></article>`;
  }).join('');
}
function evidencePanel() {
  return `<aside class="panel"><div class="panel-title"><span class="panel-icon">${icon('book')}</span><h2>Evidence shelf</h2></div>
    <p class="help">Two cited sources ground the reference experiment.</p><div class="source-list">${sourceCards()}</div>
    <p class="evidence-note">The period values enter the workbench when you reveal the measurements.</p></aside>`;
}
function updateSteps() {
  control('steps').innerHTML = labels.map((label,i) => {
    const available = i===0 || (i===1 && state.research) || (i===2 && record()?.rows);
    return `<button class="step ${i===state.step?'active':''} ${i<state.step?'done':''}" data-step="${i}" ${i===state.step?'aria-current="step"':''} ${available && !state.busy?'':'disabled'}><span class="disc">${i<state.step?'✓':i+1}</span><b>${label}</b></button>`;
  }).join('');
  document.body.classList.toggle('in-run',state.step!==0);
}
function render() {
  updateSteps();
  if (state.step===0) renderNote();
  if (state.step===1) renderProtocol();
  if (state.step===2) renderComparison();
}
function gotoStep(step) {
  state.step = step;
  notice('');
  render();
  control('workbench').scrollIntoView({block:'start'});
}
function sourceDialog() {
  openDialog('Sources & provenance',`<p class="help">This is a retrospective replay of public data. Theory and apparatus metadata can guide proposals. Observed periods stay outside the proposal context.</p><div class="source-list">${sourceCards()}</div>
    <p class="evidence-note">The experimental apparatus and Table 2 come from the same paper. The MIT chapter supplies independent theory. The publisher reports no per-point uncertainty for the period table.</p>
    <p class="evidence-note"><a href="https://pdfs.semanticscholar.org/25fa/5bec420429938bc1bec048046ad83a5f62a2.pdf#page=20" target="_blank" rel="noopener noreferrer">Open the public Table 2 mirror ↗</a></p>
    <div class="actions"><button class="btn small" data-action="verify-citation">Verify citation with Crossref</button></div><p id="citation-status" class="help" role="status"></p>`);
}
function openDialog(title,html) {
  control('dialog-title').textContent=title;
  control('dialog-body').innerHTML=html;
  if (!control('drawer').open) control('drawer').showModal();
}
function historyDialog() {
  const rows = state.runs.map((item,i) => `<div class="log-entry"><b>${esc(item.name)}</b> · ${fixed(item.run.length,3)} m · ${item.rows?'revealed':'locked'} <button class="btn small" data-openrun="${i}">Open run</button></div>`).join('');
  openDialog('Run history',(rows || '<p class="help">Lock a protocol to start the session record.</p>') + traceList(state.log));
}
function traceList(items) {
  return items.length ? '<ol class="trace">' + items.map(t=>'<li>'+esc(t)+'</li>').join('') + '</ol>' : '';
}
function renderNote() {
  const locked = Boolean(state.runs.length);
  const disabled = locked || state.busy ? 'disabled' : '';
  stage.innerHTML = `<div class="stage-grid"><section class="panel">
    <div class="panel-title"><span class="panel-icon">${icon('note')}</span><h2>Researcher note</h2></div>
    <p class="help">Describe the apparatus, its units, and the question you want to test.</p>
    <div class="field"><div class="label-row"><label for="note">Lab note</label><small>${locked?'Frozen at lock':'Private to this tab'}</small></div><textarea id="note" maxlength="12000" ${disabled}>${esc(state.note)}</textarea></div>
    ${locked?'':`<div class="note-tools"><label class="file">${icon('upload')} Import note<input type="file" id="note-file" accept=".txt,.md,text/plain" aria-label="Import a text note" ${disabled}></label>
    <label class="file">${icon('upload')} Import CSV<input type="file" id="csv-file" accept=".csv,text/csv" aria-label="Import measurements CSV" ${disabled}></label><button class="flat" data-action="format">CSV format</button></div>`}
    ${state.uploaded||state.csvError?`<div class="help">${esc(state.csvError || ('Measurements · '+state.fileName))} <button class="text-btn" data-action="default-data" ${disabled}>Use published table</button></div>`:''}
    <div class="field"><div class="label-row"><label for="mode">Hypothesis source</label></div>
    <select id="mode" ${disabled}><option value="saved">Recorded local model · published case</option><option value="baseline">Deterministic baseline · editable note</option>${isLoopbackPage()?'<option value="ollama">Live local Ollama · llama3.2:1b</option>':''}<option value="local" ${state.localAvailable?'':'disabled'}>On-device browser model${state.localAvailable?'':' · unavailable'}</option></select></div>
    <div class="actions">${locked?'<button class="btn primary" data-action="resume">Open locked protocol →</button><button class="btn" data-action="new">New session</button>':
    state.busy?'<button class="btn" data-action="stop">Stop preparation</button>':
    '<button class="btn primary" data-action="prepare">Prepare hypotheses <span class="arrow">→</span></button>'}
    </div></section>${evidencePanel()}</div>`;
  control('mode').value=state.mode;
  if (!locked && !state.busy) {
    control('note').addEventListener('input', e=>{ state.note=e.target.value; invalidateProposal(); });
    control('mode').addEventListener('change', e=>{ state.mode=e.target.value; invalidateProposal(); });
    for (const type of ['note','csv']) control(type+'-file').addEventListener('change', e=>loadFile(e,type));
  }
  const setup = state.params || {length:.5,gravity:9.78};
  renderApparatus(control('apparatus'),{...setup,angle:75});
  control('apparatus-state').textContent = state.params ? 'Prepared setup' : 'Reference setup';
}
function invalidateProposal() {
  state.research=null;
  state.params=null;
  state.choice=[];
  updateSteps();
}
async function loadFile(event,type) {
  const file=event.target.files[0];
  if (!file) return;
  const current = ++epoch;
  invalidateProposal();
  state.busy=true;
  render();
  try {
    if (file.size>65536) throw Error('Choose a file smaller than 64 KiB.');
    const value=await file.text();
    if (current!==epoch) return;
    if (type==='note') {
      if (value.length>12000) throw Error('Use a note of at most 12,000 characters.');
      state.note=value;
    } else {
      state.uploaded=parseCSV(value);
      state.fileName=file.name;
      state.csvError='';
    }
    notice(type==='note'?'Note imported into this tab.':'CSV validated. Period values remain sealed until reveal.');
  } catch(err) {
    if (current!==epoch) return;
    if (type==='csv') { state.uploaded=null; state.fileName=''; state.csvError=err.message; }
    notice(err.message);
  } finally { if(current===epoch) { state.busy=false;render(); } }
}
async function prepare() {
  if (state.csvError) { notice('Correct the CSV or select “Use published table” before continuing.'); return; }
  const current=++epoch;
  try {
    state.params=parseNote(state.note);
    state.controller=new AbortController();
    state.busy=true;
    render();
    notice('Preparing candidates from the permitted evidence…');
    const research=await discover({note:state.note,mode:state.mode,signal:state.controller.signal});
    if (current!==epoch) return;
    state.research=research;
    state.choice=[...research.modelIds];
    state.log=[...research.trace];
    state.busy=false;
    state.controller=null;
    gotoStep(1);
  } catch(err) {
    if (current!==epoch) return;
    state.busy=false;state.controller=null;
    state.research=null;
    render();notice(err.message);
  }
}
function cancel() {
  ++epoch;
  state.controller?.abort();
  state.controller=null;state.busy=false;
  render();notice('Stopped. You can edit the note and prepare again.');
}
function manifest(params) {
  return `<dl class="manifest"><div><dt>Effective length</dt><dd>${fixed(params.length,3)} m</dd></div>
    <div><dt>Gravity</dt><dd>${fixed(params.gravity,3)} m/s²</dd></div>
    <div><dt>Release angles</dt><dd>1°–90° · 19 rows</dd></div>
    <div><dt>Scored range</dt><dd>60°–90° · 7 rows</dd></div>
    <div><dt>Initial criterion</dt><dd>≤ 2% at every scored angle</dd></div>
    <div><dt>Measurements</dt><dd>${esc(dataLabel())}</dd></div></dl>`;
}
function candidateCards(locked) {
  const ids=locked?record().run.modelIds:state.research.modelIds;
  return ids.map(id=>{
    const m=model(id);
    const candidate=state.research.candidates.find(c=>c.id===id);
    return `<label class="candidate"><input type="checkbox" value="${id}" name="candidate" ${state.choice.includes(id)?'checked':''} ${locked || id==='constant'?'disabled':''}><span><span class="name">${esc(m.name)}</span><span class="formula">${esc(m.formula)}</span><small>${esc(candidate?.rationale)} ${esc(m.assumptions)}</small></span></label>`;
  }).join('');
}
function renderProtocol() {
  const item=record();
  const locked=Boolean(item);
  const params=item?.run||state.params;
  const title=locked?'Locked protocol':'Prepare the protocol';
  stage.innerHTML=`<div class="step-heading"><div><h2>${title}</h2><p class="help">${esc(state.research.label)}</p></div><span class="status ${locked?'dark':''}">${locked?'Predictions frozen':'Draft · editable'}</span></div>
    ${locked?`<div class="locked-bar"><div><strong>${esc(item.name)} · ${params.modelIds.length * params.angles.length} predictions locked</strong><small>${item.rows?'The source rows have been revealed.':'The seven high-angle periods are still withheld.'}</small></div>
    <button class="btn primary" data-action="${item.rows?'results':'reveal'}" ${state.busy?'disabled':''}>${item.rows?'Open comparison':'Reveal measurements'} →</button></div>`:''}
    <div class="stage-grid"><section class="panel"><h3>Testable hypotheses</h3><p class="help">Keep the constant baseline and select its rivals. Reject a candidate if any scored row exceeds the criterion.</p>
    <div class="candidates">${candidateCards(locked)}</div>
    ${locked?'':`<div class="actions"><button class="btn primary" data-action="lock">${icon('lock')} Lock protocol</button><button class="flat" data-action="back">Edit note</button></div>`}
    <details><summary>Proposal evidence & tool trace</summary>${traceList(state.research.trace)}${state.research.sourceIds.map(id=>{const s=SOURCES.find(c=>c.id===id);return '<p class="evidence-note"><b>'+esc(s.id)+'</b> · '+esc(s.detail)+'</p>';}).join('')}${state.research.requests?.length?'<div class="actions"><button class="btn small" data-action="model-record">Inspect model calls</button></div>':''}</details></section>
    <section class="panel"><h3>Run manifest</h3>${manifest(params)}<p class="help">No fitting. Score unrounded absolute relative errors. The angle in each formula is in radians.</p></section></div>
    ${locked?'<section class="result-section" id="figures" aria-label="Protocol figure board"></section>':''}`;
  if (locked) drawFigures(item);
}
function lock() {
  state.choice=[...stage.querySelectorAll('input[name=candidate]:checked')].map(e=>e.value);
  const run=lockRun({...state.params,modelIds:state.choice,angles:ANGLES,tolerance:2});
  const scenario=state.uploaded?'local-observations':run.length===.5 && run.gravity===9.78?'published-apparatus':'assumed-apparatus';
  state.runs.push({name:scenario==='assumed-apparatus'?'Assumed apparatus run':'Original run',scenario,run,rows:null,tolerance:2,source:dataLabel()});
  log('Locked '+(run.modelIds.length*run.angles.length)+' predictions before opening any scored period.');
  render();
  notice('Protocol locked. Reveal the source rows when you are ready.');
}
async function reveal() {
  const current=++epoch;
  const item=record();
  state.busy=true;
  render();
  try {
    const rows=state.uploaded || (await import('./measurements.mjs')).MEASUREMENTS;
    if (current!==epoch) return;
    scoreRun(item.run,rows,item.tolerance);
    item.rows=rows;
    log('Revealed '+rows.length+' observations and scored the seven reserved angles.');
    state.busy=false;gotoStep(2);
  } catch(err) { if (current===epoch) { state.busy=false;render();notice(err.message); } }
}
function drawFigures(item,scores=null) {
  renderFigures(control('figures'),{
    run:item.run,rows:item.rows,scores:scores || (item.rows?scoreRun(item.run,item.rows,item.tolerance):null),
    tolerance:item.tolerance, selectedAngle:state.selected,
    onSelectAngle:angle=>{ state.selected=angle; drawFigures(item,scores); if(control('point-detail')) pointDetail(item); },
  });
}
function scoreTable(scores) {
  return `<div class="table-scroll"><table><thead><tr><th>Hypothesis</th><th>RMSE</th><th>Worst error</th><th>Within limit</th><th>Decision</th></tr></thead><tbody>${scores.map(s=>`<tr><td>${esc(model(s.id).name)}</td><td class="num">${fixed(s.rmseMs,2)} ms</td><td class="num">${fixed(s.worstPct,3)}% · ${s.worstAngle}°</td><td class="num">${s.within} / ${s.total}</td><td><span class="${s.pass?'pass':'miss'}">${s.pass?'Pass':'Miss'}</span></td></tr>`).join('')}</tbody></table></div>`;
}
function pointDetail(item) {
  const row=item.rows.find(r=>r.angle===state.selected);
  const idx=item.run.angles.indexOf(row.angle);
  const scored=item.run.scoredAngles.includes(row.angle);
  control('point-detail').innerHTML=`<div class="step-heading"><div><div class="eyebrow rust">Selected source row</div><h2>${row.angle}° release</h2></div><span class="status">${scored?'Scored angle':'Context angle'}</span></div>
    <p>Observed <strong class="num">${esc(row.period)} s</strong> · ${item.source===refLabel?'Table 2':'Local CSV'} · row ${esc(row.row)}</p>
    <div class="table-scroll"><table><thead><tr><th>Prediction</th><th>Period</th><th>Signed error</th></tr></thead><tbody>
    ${item.run.modelIds.map(id=>{const p=item.run.predictions[id][idx];return `<tr><td>${esc(model(id).name)}</td><td class="num">${fixed(p,5)} s</td><td class="num">${sign(100*(p-row.period)/row.period,3)}%</td></tr>`;}).join('')}</tbody></table></div>
    <p class="evidence-note">${item.source===refLabel?'Oliveira & Rodrigues · Table 2, p. 17681. No per-point uncertainty is reported.':'User-supplied observations. The CSV contains no uncertainty column.'}</p>
    <details><summary>Model assumptions</summary>${item.run.modelIds.map(id=>'<p class="help"><b>'+esc(model(id).name)+'</b> · '+esc(model(id).assumptions)+'</p>').join('')}</details>`;
  const apparatus=control('selected-apparatus');
  if(apparatus) renderApparatus(apparatus,{length:item.run.length,gravity:item.run.gravity,angle:row.angle});
}
function nextMeasurement(item,scores) {
  const p=item.run.predictions,idx=item.run.angles.indexOf(90);
  let text='Check the distance from the pivot to the bob’s centre, then time repeated 90° releases with a photogate. Record the spread as well as the mean period.';
  if (p.quadratic&&p.ideal) text=`At 90°, the quadratic and full ideal predictions are ${fixed(p.quadratic[idx],3)} s and ${fixed(p.ideal[idx],3)} s, a ${fixed(1000*Math.abs(p.ideal[idx]-p.quadratic[idx]),1)} ms difference. `+text;
  const q=scores.find(s=>s.id==='quadratic');
  if (item.tolerance===1 && q?.worstAngle===75 && !q.pass && item.source===refLabel && item.run.length===.5 && item.run.gravity===9.78) {
    const point=q.points.find(v=>v.angle===75);
    const delta=1000*Math.abs(point.predicted/1.01-point.observed);
    text+=` Repeat 75° as well. An increase of ${fixed(delta,2)} ms in its reported period would put the quadratic prediction at the 1% limit.`;
  }
  return text;
}
function renderComparison() {
  const item=record(), scores=scoreRun(item.run,item.rows,item.tolerance);
  const passing=scores.filter(s=>s.pass);
  const verdict=passing.length?passing.map(s=>model(s.id).name).join(' and ')+(passing.length===1?' meets':' meet'):'No tested model meets';
  stage.innerHTML=`<div class="result-heading"><div><div class="eyebrow rust">Numerical comparison</div><h2>${esc(item.name)} · ${fixed(item.run.length,3)} m</h2><p class="help">${esc(verdict)} the ${item.tolerance}% limit across all seven high-angle rows.</p></div><span class="status dark">Locked predictions</span></div>
    ${item.scenario==='assumed-apparatus'?'<p class="scope">The note supplies hypothetical apparatus parameters. The observed periods still come from the published 0.500 m apparatus.</p>':''}
    <div class="results-controls"><label>Re-score limit <select id="limit" aria-label="Re-score limit"><option value="2">2%</option><option value="1">1%</option></select></label>
    ${state.active===0 && item.run.length!==.495?`<button class="btn small" data-action="branch">Recalculate at 0.495 m ↗</button>`:''}
    ${state.runs.length>1?`<label>View run <select id="run-index">${state.runs.map((r,i)=>`<option value="${i}">${esc(r.name)} · ${fixed(r.run.length,3)} m</option>`).join('')}</select></label>`:''}
    <button class="flat" data-action="export">Download run ↓</button></div>
    <div id="figures" aria-label="Period and residual plots"></div>
    <section class="wide-card result-section"><h2>Model verdicts</h2>${scoreTable(scores)}<p class="evidence-note">The criterion applies to this apparatus, angle range, and set of observations. All comparisons use unrounded values.</p></section>
    <div class="stage-grid result-section"><section class="panel" id="point-detail"></section><aside class="panel next"><div class="eyebrow rust">Next measurement</div><h2>Back to the apparatus</h2><p>${esc(nextMeasurement(item,scores))}</p><div id="selected-apparatus" aria-label="Selected angle geometry"></div></aside></div>
    <div class="actions"><button class="btn" data-action="resume">Inspect locked protocol</button><button class="flat" data-action="new">Start a fresh session</button></div>`;
  control('limit').value=String(item.tolerance);
  control('limit').addEventListener('change', e=>{
    item.tolerance=Number(e.target.value);state.selected=item.tolerance===1?75:state.selected;
    log('Re-scored '+item.name+' at '+item.tolerance+'% with its frozen predictions.');
    renderComparison();control('limit').focus({preventScroll:true});
    notice('Re-scored the existing predictions at '+item.tolerance+'%.');
  });
  if (control('run-index')) {
    control('run-index').value=String(state.active);
    control('run-index').addEventListener('change',e=>{state.active=Number(e.target.value);notice('');renderComparison();});
  }
  drawFigures(item,scores);pointDetail(item);
}
function branch() {
  const original=state.runs[0];
  if (state.runs.length===1) {
    const run=lockRun({length:.495,gravity:original.run.gravity,modelIds:original.run.modelIds,angles:original.run.angles,parentId:original.run.id,tolerance:2});
    state.runs.push({name:'Length sensitivity run',scenario:'length-sensitivity',run,rows:original.rows,tolerance:2,source:original.source});
    log('Created a child of the original run at 0.495 m. Recomputed all predictions and applied the original 2% criterion to the same observations.');
  }
  state.active=1;renderComparison();
  notice('Exploratory child run. Only the assumed length changed from the original protocol. The child uses the original 2% rule.');
}
function download() {
  const item=record();
  const research=state.research;
  const payload={schema:'hypothesis-lab/replay-v1',scenario:item.scenario,source:item.source,
    dataset:item.source===refLabel?'oliveira-rodrigues-2023-table-2-v1':'session-csv-v1',sources:SOURCES,
    proposal:{mode:research.mode,label:research.label,sourceIds:research.sourceIds,context:research.context,candidates:research.candidates,
      trace:research.trace,requests:research.requests,...(research.mode==='saved'?{recordedAt:SAVED_CASE.recordedAt,model:SAVED_CASE.model,
        modelDigest:SAVED_CASE.modelDigest,seed:SAVED_CASE.seed,temperature:SAVED_CASE.temperature}:{})},
    protocol:item.run,parentProtocol:item.run.parentId?state.runs[0].run:null,parentActiveTolerancePct:item.run.parentId?state.runs[0].tolerance:null,
    activeTolerancePct:item.tolerance,observations:item.rows,scores:scoreRun(item.run,item.rows,item.tolerance)};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='pendulum-run-'+fixed(item.run.length,3)+'m.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function detectLocal() {
  const current=state;
  try { const available=await localModelAvailable(); if(current!==state) return; state.localAvailable=available; const opt=control('mode')?.querySelector('option[value=local]'); if(opt){opt.disabled=!available;opt.textContent='On-device browser model'+(available?'':' · unavailable');} } catch { /* Baseline and saved modes remain available. */ }
}
const actions={
  prepare,stop:cancel,lock,reveal,branch,export:download,back:()=>gotoStep(0),resume:()=>gotoStep(1),results:()=>gotoStep(2),
  'default-data':()=>{invalidateProposal();state.csvError='';state.uploaded=null;state.fileName='';render();notice('Published table selected.');},
  format:()=>openDialog('Observation CSV','<p>Use the exact column names <code>angle_deg,period_s</code>. Supply one positive period in seconds for each of the 19 angles from the reference table, starting at 1°, then 5°, 10°, …, 90°. The seven rows from 60° through 90° are scored.</p>'),
  'model-record':()=>openDialog('Model calls','<p class="help">'+esc(state.research.label)+(state.research.mode==='saved'?' · '+esc(SAVED_CASE.recordedAt):'')+'</p>'+state.research.requests.map(r=>'<details><summary>'+esc(r.stage)+'</summary><pre class="record-text">'+esc(r.prompt)+'</pre><pre class="record-text">'+esc(r.response)+'</pre></details>').join('')),
  'verify-citation':async()=>{
    citationController?.abort();
    const controller=new AbortController();
    citationController=controller;
    const el=control('citation-status');
    el.textContent='Looking up the public DOI…';
    try { const result=await verifyCitation({signal:controller.signal});
      el.textContent='Verified live · '+result.title+' · '+result.year+' · DOI '+result.doi;
    } catch { if(!controller.signal.aborted) el.textContent='Crossref could not verify the citation. The dated source snapshot remains available.'; }
  },
  new:()=>openDialog('Start a fresh session?','<p>This clears the note, local uploads, and run history from this tab.</p><div class="actions"><button class="btn primary" data-action="reset">Clear and start</button><button class="btn" data-action="close">Keep session</button></div>'),
  reset:()=>{++epoch;state.controller?.abort();state=newState();control('drawer').close();gotoStep(0);detectLocal();},
  close:()=>control('drawer').close(),
};
document.addEventListener('click',async e=>{
  const button=e.target.closest('button');
  if (!button || button.disabled) return;
  try {
    if (button.dataset.step!==undefined) {gotoStep(Number(button.dataset.step));return;}
    if (button.dataset.openrun!==undefined) {state.active=Number(button.dataset.openrun);control('drawer').close();gotoStep(record().rows?2:1);return;}
    const action=actions[button.dataset.action];
    if(action) await action();
  } catch(err) {notice(err.message);}
});
stage.addEventListener('change',e=>{ if (e.target.name==='candidate') state.choice=[...stage.querySelectorAll('input[name=candidate]:checked')].map(input=>input.value); });
control('nav-evidence').addEventListener('click',sourceDialog);
control('nav-history').addEventListener('click',historyDialog);
control('close-dialog').addEventListener('click',()=>control('drawer').close());
control('drawer').addEventListener('close',()=>citationController?.abort());
control('drawer').addEventListener('click',e=>{if(e.target===control('drawer')) {const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
render();detectLocal();
