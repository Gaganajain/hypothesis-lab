import { loadInstrument, loadScene } from './registry.mjs';
import { initialParams, updateParams, pinTrial, formatReading } from './trials.mjs';

const sessions = new Map();
const text = value => String(value ?? '').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const valueLabel = (input,value) => input.choices?.find(c=>c.value===value)?.label ?? [value,input.unit].filter(Boolean).join(' ');
function controls(lab,p) {
  return lab.inputs.map((i,index)=>{
    const id='instrument-value-'+index;
    const step=i.step??'any';
    const bounds=' min="'+i.min+'" max="'+(i.maxFor?.(p)??i.max)+'" step="'+step+'"';
    const field=i.choices
      ? '<select id="'+id+'" data-field="'+i.key+'">'+i.choices.map(c=>'<option value="'+c.value+'" '+(c.value===p[i.key]?'selected':'')+'>'+text(c.label)+'</option>').join('')+'</select>'
      : '<span class="lab-number"><input type="number" id="'+id+'" data-field="'+i.key+'" value="'+p[i.key]+'"'+bounds+'><span>'+text(i.unit)+'</span></span>';
    return '<div class="lab-input"><div><label for="'+id+'">'+text(i.label)+'</label>'+field+'</div>'+
      (i.choices?'':'<input aria-label="'+text(i.label)+' slider" type="range" data-slider="'+i.key+'" value="'+p[i.key]+'"'+bounds+'>')+'</div>';
  }).join('');
}

function pinTable(pins,lab) {
  if (!pins.A && !pins.B) return '<p class="lab-empty">Pin a reading to keep it while you change the apparatus.</p>';
  const a=pins.A,b=pins.B, blank='—';
  const rows=[];
  function row(label,left,right,delta,changed=false) {
    rows.push('<tr'+(changed?' class="changed"':'')+'><th scope="row">'+text(label)+'</th><td>'+text(left??blank)+'</td><td>'+text(right??blank)+'</td><td>'+text(delta??blank)+'</td></tr>');
  }
  for(const input of lab.inputs) {
    row(input.label,a&&valueLabel(input,a.params[input.key]),b&&valueLabel(input,b.params[input.key]),null,
      a && b && a.params[input.key]!==b.params[input.key]);
  }
  for(const key of Object.keys(lab.defaults??{})) {
    const format=p=>p && (Array.isArray(p.params[key])? p.params[key].join(', ')||'Empty' : String(p.params[key]));
    row(key,format(a),format(b),null,a && b && JSON.stringify(a.params[key])!==JSON.stringify(b.params[key]));
  }
  for(const label of new Set([...(a?.metrics??[]),...(b?.metrics??[])].map(m=>m.label))) {
    const x=a?.metrics.find(m=>m.label===label),y=b?.metrics.find(m=>m.label===label);
    const format=m=>m && [formatReading(m),m.unit].filter(Boolean).join(' ');
    const comparable=x && y && a.evidence===b.evidence && x.unit===y.unit && typeof x.value==='number' && typeof y.value==='number';
    const delta=comparable?format({...y,value:y.value-x.value}):null;
    row(label,format(x),format(y),delta);
  }
  row('Reading source',a?.evidence,b?.evidence);
  return '<div class="lab-table-wrap"><table><thead><tr><th>Setting or reading</th><th>Trial A</th><th>Trial B</th><th>B − A</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}

export async function openWorkspace(host,profile,profiles,navigate,isCurrent) {
  const lab=await loadInstrument(profile.id);
  if(!isCurrent())return;
  let state=sessions.get(profile.id);
  if(!state) {
    state={p:initialParams(lab),t:0,mode:'ready',pins:{},parentId:null,receipt:null,speed:1};
    sessions.set(profile.id,state);
  }
  let prepared=lab.prepare?.(state.p);
  let duration=lab.duration(state.p,prepared);
  let sample=lab.sample(state.p,state.t,prepared);
  let viewport,paint,frame=0,dead=false,lastMetrics=0,zeroTime=0,startTime=0;
  const signal=new AbortController();
  const active=()=>!dead && isCurrent();
  const $=q=>host.querySelector(q);
  const listen=(node,name,fn)=>node.addEventListener(name,fn,{signal:signal.signal});
  host.innerHTML='<nav class="lab-crumbs" aria-label="Laboratory navigation"><a data-case href="./profiles.html?profile='+profile.id+'">← Researcher profile</a><span aria-hidden="true">/</span><label for="lab-switch">Instrument</label><select id="lab-switch" aria-label="Choose a researcher instrument">'+profiles.map(p=>'<option '+(p.id===profile.id?'selected ':'')+'value="'+p.id+'">'+text(p.role)+'</option>').join('')+'</select></nav>'+
    '<header class="lab-heading"><div><p class="lab-role">'+text(profile.field)+'</p><h1>'+text(lab.name)+'</h1></div><a class="lab-case-link" data-case href="./profiles.html?profile='+profile.id+'">Open benchmark ↗</a></header>'+
    '<div class="lab-bench"><section class="lab-stage-panel" aria-label="Interactive apparatus"><div class="lab-view"><div class="lab-canvas-wrap"></div><span class="lab-status" data-mode="ready">Ready</span><button type="button" class="lab-camera" title="Reset camera view" aria-label="Reset camera view">↺ View</button><div class="lab-loading" role="status">Loading 3D apparatus…</div></div>'+
    '<div class="lab-transport"><button class="lab-play" data-act="run"></button><button data-act="step">Step</button><button data-act="reset">Reset trial</button><label class="lab-speed">Speed <select aria-label="Playback speed"><option value=".5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div></section>'+
    '<aside class="lab-settings"><h2>Apparatus settings</h2><p>'+text(lab.hint)+'</p><div class="lab-fields">'+controls(lab,state.p)+'</div><div class="lab-extra"></div><p class="lab-error" role="alert"></p></aside></div>'+
    '<section class="lab-readout"><div class="lab-section-head"><h2>Instrument readings</h2><span>'+text(lab.evidence)+'</span></div><dl class="lab-metrics"></dl></section>'+
    '<section class="lab-book"><div class="lab-section-head"><h2>Trial notebook</h2><div class="lab-pin-actions"><button data-pin="A"></button><button data-pin="B"></button></div></div><div class="lab-comparison"></div><div class="lab-replays"></div></section><p class="sr-gallery" role="status" data-announcement></p>';
  $('.lab-speed select').value=state.speed;
  const announce=msg=>{$('[data-announcement]').textContent=msg;};
  const fail=msg=>{$('.lab-error').textContent=msg;};
  function syncFields() {
    for(const input of host.querySelectorAll('[data-field],[data-slider]')) {
      const key=input.dataset.field??input.dataset.slider;
      const definition=lab.inputs.find(item=>item.key===key);
      if(definition.maxFor)input.max=definition.maxFor(state.p);
      const val=state.p[key];
      if(input.value!==String(val))input.value=val;
    }
    const extra=(lab.actions?.(state.p)??[]).map((a,i)=>'<button type="button" data-extra="'+i+'">'+text(a.label)+'</button>').join('');
    if($('.lab-extra').innerHTML!==extra)$('.lab-extra').innerHTML=extra;
  }
  function showReadings() {
    const dl=$('.lab-metrics');
    if(dl.children.length!==sample.metrics.length) {
      dl.innerHTML=sample.metrics.map(()=>'<div><dt></dt><dd><strong></strong> <span></span></dd></div>').join('');
    }
    sample.metrics.forEach((m,i)=>{
      const nodes=dl.children[i];
      for(const [sel,v] of [['dt',m.label],['strong',formatReading(m)],['dd span',m.unit??'']]){
        const n=nodes.querySelector(sel);
        if(n.textContent!==String(v))n.textContent=v;
      }
    });
  }
  function draw(force=true) {
    sample=lab.sample(state.p,state.t,prepared);
    paint?.(state.p,state.t,sample,state.mode);
    viewport?.draw();
    if(force || performance.now()-lastMetrics>90){showReadings();lastMetrics=performance.now();}
  }
  function showButtons(){
    const live=state.mode==='running', finished=state.mode==='done'||duration===0;
    const status=$('.lab-status');status.dataset.mode=state.mode;
    status.textContent=({ready:'Ready',running:'Running',paused:'Paused',done:'Reading complete'})[state.mode];
    $('[data-act="run"]').textContent=live?'Ⅱ  Pause':state.mode==='paused'?'▶  Resume':'▶  '+(lab.actionLabel??'Run trial');
    $('[data-act="step"]').disabled=live||!duration||state.mode==='done';
    $('.lab-speed').hidden=duration===0;
    for(const button of host.querySelectorAll('[data-pin]')){
      const slot=button.dataset.pin;
      button.textContent=(state.pins[slot]?'Replace ':'Pin ')+slot;
      button.disabled=!finished;
      button.title=finished?'Save the current reading':'Complete a trial to save its reading';
    }
  }
  function notebook(){
    $('.lab-comparison').innerHTML=pinTable(state.pins,lab);
    $('.lab-replays').innerHTML=Object.keys(state.pins).map(slot=>'<button data-replay="'+slot+'">Replay '+slot+'</button>').join('');
  }
  function stop(){cancelAnimationFrame(frame);frame=0;}
  function tick(now){
    if(!active())return;
    state.t=Math.min(duration,zeroTime+(now-startTime)/1000*state.speed);
    if(state.t>=duration){
      state.mode='done';frame=0;draw();showButtons();announce('Reading complete. You can pin this trial.');
    }else{draw(false);frame=requestAnimationFrame(tick);}
  }
  function start(resume=false){
    stop();
    fail('');
    if(!resume){state.t=0;state.receipt=null;}
    if(!duration){state.mode='done';draw();showButtons();announce('Reading complete.');return;}
    state.mode='running';zeroTime=state.t;startTime=performance.now();
    draw();showButtons();frame=requestAnimationFrame(tick);
  }
  function pause(){
    stop();state.mode='paused';draw();showButtons();
  }
  function step(){
    if(state.mode==='done'||duration===0)return;
    stop();state.t=Math.min(duration,state.t+(lab.step?.(state.p,prepared)??.1));
    state.mode=state.t>=duration?'done':'paused';
    draw();showButtons();
  }
  function edit(patch){
    try{
      const next=updateParams(lab,state.p,patch);
      const nextPrepared=lab.prepare?.(next), nextDuration=lab.duration(next,nextPrepared);
      if (Object.keys(patch).length && Object.keys(patch).every(key=>lab.inspectionInputs?.includes(key))) {
        state.p=next; prepared=nextPrepared; state.receipt=null;
        fail('');syncFields();draw();return true;
      }
      stop();state.parentId=state.receipt?.id??state.parentId;state.receipt=null;
      state.p=next;state.t=0;state.mode='ready';prepared=nextPrepared;duration=nextDuration;
      fail('');syncFields();draw();showButtons();
      return true;
    }catch(err){syncFields();fail(err.message);return false;}
  }
  function restore(pin) {
    stop();state.p=structuredClone(pin.params);state.parentId=pin.id;state.receipt=null;
    prepared=lab.prepare?.(state.p);duration=lab.duration(state.p,prepared);
    syncFields();start();announce('Replaying saved settings.');
  }
  function inputChanged(event){
    const el=event.target,key=el.dataset.field??el.dataset.slider;
    if(!key)return;
    if(el.value===''){syncFields();fail('Enter a value for this setting.');return;}
    edit({[key]:Number(el.value)});
  }
  listen(host,'input',event=>{if(event.target.hasAttribute('data-slider'))inputChanged(event);});
  listen(host,'change',event=>{if(event.target.hasAttribute('data-field'))inputChanged(event);});
  listen($('.lab-speed select'),'change',e=>{
    if(state.mode==='running'){zeroTime=state.t;startTime=performance.now();}
    state.speed=Number(e.target.value);
  });
  listen($('#lab-switch'),'change',event=>navigate(event.target.value,true));
  listen(host,'click',event=>{
    if(event.target.closest('[data-case]')){
      if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();navigate(profile.id,false);}
      return;
    }
    const button=event.target.closest('button');
    if(!button)return;
    if(button.classList.contains('lab-camera')){viewport?.resetView();return;}
    const {act,extra,pin,replay}=button.dataset;
    if(act==='run'){if(state.mode==='running')pause();else start(state.mode==='paused');}
    if(act==='step')step();
    if(act==='reset'){stop();state.t=0;state.mode='ready';state.receipt=null;draw();showButtons();announce('Trial reset with the same apparatus settings.');}
    if(extra!==undefined){
      const command=lab.actions(state.p)[Number(extra)];
      edit(typeof command.patch==='function'?command.patch(state.p):command.patch);
    }
    if(pin && (state.mode==='done'||!duration)){
      state.receipt??=pinTrial(profile.id,lab,state.p,sample,state.t,state.parentId);
      state.pins[pin]=state.receipt;notebook();showButtons();announce('Trial '+pin+' saved.');
    }
    if(replay && state.pins[replay])restore(state.pins[replay]);
  });
  listen(document,'visibilitychange',()=>{if(document.hidden&&state.mode==='running')pause();});
  syncFields();draw();showButtons();notebook();
  function unavailable(message){
    paint=null;
    viewport?.dispose();viewport=null;
    const cover=$('.lab-loading');cover.hidden=false;cover.textContent=message;
    $('.lab-camera').hidden=true;
  }
  const attach=async()=>{
    try{
      const [{createViewport},build]=await Promise.all([import('./viewport.mjs'),loadScene(profile.id)]);
      if(!active())return;
      viewport=createViewport($('.lab-canvas-wrap'),{edit,run:()=>start(),step,params:()=>state.p,
        lost:()=>unavailable('The 3D view disconnected. You can still operate this instrument with its settings.')});
      paint=build(viewport.stage);
      draw();$('.lab-loading').hidden=true;
    }catch(error){
      if(!active())return;
      console.warn('Instrument viewport unavailable:',error);
      unavailable('3D view unavailable. The apparatus settings and numerical readings are active.');
    }
  };
  void attach();
  return ()=>{
    dead=true;stop();signal.abort();if(state.mode==='running')state.mode='paused';
    paint=null;viewport?.dispose();host.replaceChildren();
  };
}
