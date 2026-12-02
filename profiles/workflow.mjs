import { chart, esc, number } from './chart.mjs';
import { prepareResearch } from './research.mjs';
import { lockProfile, revealProfile } from './runner.mjs';

function button(action, label, style = 'btn', disabled = false) {
  return `<button type="button" class="${style}" data-case-action="${action}" data-action="${action}"${disabled ? ' disabled' : ''}>${esc(label)}</button>`;
}

function sourceLink(source) {
  return `<a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a>`;
}

function sourceCards(profile) {
  return '<div class="source-list">' + profile.sources.map(source =>
    `<article class="source-card"><h3>${sourceLink(source)}</h3><p>${esc(source.detail)}</p></article>`
  ).join('') + '</div>';
}

function criterion(metric) {
  if (metric.type === 'percent') return `Absolute relative error ≤ ${number(metric.limit)}% at every input.`;
  if (metric.limit === 0) return 'Every prediction must match the reference exactly.';
  return `Absolute error ≤ ${number(metric.limit)} in the output units at every input.`;
}

function literaturePanel(literature) {
  const { status, papers, message } = literature;
  if (status === 'ready') {
    const items = papers.map(paper => `<li>${sourceLink(paper)}<small>${esc(paper.journal)} · ${esc(paper.year)}</small></li>`).join('');
    return `<strong tabindex="-1">Related papers from Crossref</strong>${items ? '<ul>' + items + '</ul>' : '<p>No matching papers were returned.</p>'}
      <small>The recorded proposal cites the case sources above.</small>`;
  }
  const label = status === 'loading' ? 'Searching Crossref…' : status === 'error' ? 'Retry paper search' : 'Find related papers';
  return button('literature', label, 'btn small', status === 'loading') + ' <small>Live Crossref search</small>' +
    (message ? '<p role="status">' + esc(message) + '</p>' : '');
}

function valueTable(profile, run, view) {
  const { lock, result } = run;
  const errors = result && view === 'error';
  const rows = result?.rows || lock.rows;
  const label = errors ? 'Inspect per-input errors' : result ? 'Inspect predictions and reference' : 'Inspect locked predictions';
  const units = errors && lock.metric.type === 'percent' ? 'Absolute relative error (%)' :
    errors ? 'Absolute error · ' + profile.axes.y : profile.axes.y;
  const headers = lock.candidates.map((candidate, i) => `<th scope="col">H${i + 1} · ${esc(candidate.label)}</th>`).join('');
  const values = rows.map(row => {
    const cells = (errors ? row.errors : row.predictions).map(value => '<td>' + esc(number(value)) + '</td>').join('');
    return `<tr><th scope="row">${esc(number(row.x))}</th>${cells}${result && !errors ? '<td>' + esc(number(row.reference)) + '</td>' : ''}</tr>`;
  }).join('');
  return `<details id="values" class="values"><summary>${label} (${rows.length} inputs)</summary>
    <div class="table-scroll"><table><caption>${esc(units)}</caption><thead><tr><th scope="col">${esc(profile.axes.x)}</th>
    ${headers}${result && !errors ? '<th scope="col">Reference</th>' : ''}</tr></thead><tbody>${values}</tbody></table></div></details>`;
}

function verdicts(profile, run) {
  return '<ul class="scores">' + run.result.scores.map((score, index) => {
    const miss = score.firstMiss;
    const detail = miss ? `<p>First miss · ${esc(profile.axes.x)} = ${esc(number(miss.x))}. Predicted ${esc(number(miss.predictions[index]))}, reference ${esc(number(miss.reference))}.</p>` : '';
    return `<li><div class="score-line"><strong>H${index + 1} · ${esc(score.label)}</strong>
      <span class="${score.pass ? 'pass' : 'miss'}">${score.pass ? 'Within limit' : 'Outside limit'}</span></div>
      <p>${score.within}/${score.total} inputs within limit · Worst error ${esc(number(score.worst))}${run.lock.metric.type === 'percent' ? '%' : ''}</p>${detail}</li>`;
  }).join('') + '</ul>';
}

export function createProfileWorkbench(profile, host) {
  const stage = document.getElementById('stage');
  const state = {
    step: 0, scenario: 'base', note: profile.note, proposal: null, busy: false, runs: {},
    literature: { status: 'idle', papers: [], message: '' },
  };
  let visible = false, epoch = 0, searchController;
  const compactLayout = window.matchMedia('(max-width: 580px)');
  const active = () => visible && host.active();
  const current = () => state.runs[state.scenario];
  const revealed = () => Object.keys(state.runs).filter(id => state.runs[id].result);
  const status = () => ({ step: state.step, protocol: Boolean(state.proposal), comparison: revealed().length > 0, busy: state.busy });

  function scenarios() {
    return '<div class="scenario-choices" role="group" aria-label="Test conditions">' + Object.entries(profile.scenarios).map(([id, item]) =>
      `<button type="button" class="btn small" data-scenario="${id}" aria-pressed="${id === state.scenario}" ${state.busy ? 'disabled' : ''}>
        ${id === 'base' ? 'Baseline' : 'Pressure test'} · ${esc(item.label)}${state.runs[id]?.result ? ' ✓' : ''}</button>`
    ).join('') + '</div>';
  }

  function notePage() {
    return `<div class="stage-grid"><section class="panel"><div class="panel-title"><h2 tabindex="-1">Researcher note</h2></div>
      ${host.picker()}<h3>${esc(profile.question)}</h3><p class="help">${esc(profile.context)}</p>
      <div class="field"><div class="label-row"><label for="case-note">Lab note</label><small>Private to this tab</small></div>
      <textarea id="case-note" maxlength="12000" aria-describedby="case-note-help">${esc(state.note)}</textarea></div>
      <label class="file">Import note<input type="file" data-case-file accept=".txt,.md,text/plain" aria-label="Import a text note"></label>
      <p id="case-note-help" class="help">The recorded model used the supplied case note. Your edits travel with the protocol as researcher annotations.</p>
      <div class="actions">${button(state.proposal ? 'protocol' : 'prepare', state.proposal ? 'Open protocol →' : state.busy ? 'Preparing…' : 'Prepare hypotheses →', 'btn primary', state.busy)}</div></section>
      <aside class="panel"><div class="panel-title"><h2>Evidence shelf</h2></div>${sourceCards(profile)}
      <div data-case-literature class="literature">${literaturePanel(state.literature)}</div></aside></div>`;
  }

  function protocolPage() {
    const p = state.proposal, run = current();
    const hypotheses = profile.candidates.map((candidate, index) =>
      `<li><span>H${index + 1}</span><div><strong>${esc(candidate.label)}</strong><p>${esc(candidate.claim)}</p></div></li>`).join('');
    const cta = !run ? button('lock', 'Lock predictions', 'btn primary') : run.result ? button('comparison', 'Open comparison →', 'btn primary') :
      button('reveal', state.busy ? 'Running test…' : 'Reveal reference →', 'btn primary', state.busy);
    return `<div class="step-heading"><div><h2 tabindex="-1">Protocol</h2><p class="help">${esc(profile.question)}</p></div>
      <span class="status">${run ? 'Predictions locked' : 'Recorded model proposal'}</span></div>
      <div class="stage-grid"><section class="panel"><h3>Testable hypotheses</h3>
      <div class="proposal" id="research-proposal"><strong>${esc(p.question)}</strong><small>${esc(p.model)} selected H${p.focusIndex + 1} and its test question from the supplied case options.
      Selected source · ${sourceLink(profile.sources[p.sourceIndex])}</small>
      <small><a href="./profiles/recorded-proposals.json" target="_blank" rel="noopener">Model records ↗</a> · ${esc(p.recordedAt.slice(0, 10))}</small></div>
      <ol class="hypotheses">${hypotheses}</ol><details${state.note !== profile.note ? ' open' : ''}><summary>Researcher annotation</summary>
      <p class="evidence-note" style="white-space:pre-wrap">${esc(state.note.trim() || 'No annotation supplied.')}</p>
      ${run && run.annotation !== state.note ? '<p class="evidence-note">Annotation at lock · ' + esc(run.annotation || 'None') + '</p>' : ''}</details>
      <div class="actions">${button('note', 'Edit note', 'flat')}</div></section>
      <aside class="panel"><h3>Run manifest</h3>${scenarios()}<p class="help">${esc(profile.scenarios[state.scenario].detail)}</p>
      <dl class="manifest"><div><dt>Input</dt><dd>${esc(profile.axes.x)}</dd></div><div><dt>Output</dt><dd>${esc(profile.axes.y)}</dd></div>
      <div><dt>Reference</dt><dd>${esc(profile.evidenceKind)}</dd></div></dl><p class="test-rule"><strong>Acceptance rule</strong> · ${esc(criterion(profile.metric))}</p>
      ${run && !run.result ? '<p class="evidence-note">Predictions locked for ' + run.lock.rows.length + ' inputs. Reveal the reference to score this run.</p>' : ''}
      <div class="actions">${cta}</div></aside></div>
      ${run && !run.result ? '<section class="wide-card result-section" id="locked"><h3>Locked predictions</h3>' + chart(profile, run.lock, null, 'prediction') + valueTable(profile, run, 'prediction') + '</section>' : ''}`;
  }

  function comparisonPage() {
    const run = current(), other = state.scenario === 'base' ? 'stress' : 'base';
    const views = ['prediction', 'error'].map(view =>
      `<button type="button" class="btn small" data-view="${view}" aria-pressed="${run.view === view}">${view === 'prediction' ? 'Predictions' : 'Errors'}</button>`).join('');
    return `<div class="result-heading"><div><h2 tabindex="-1">Comparison</h2><p class="help">${esc(profile.scenarios[state.scenario].detail)}</p></div>
      <span class="status dark">Reference revealed</span></div>${scenarios()}
      <section class="wide-card result-section" id="result"><h3>Predictions and reference</h3>
      <p class="reference-kind">Reference · ${esc(profile.evidenceKind)}</p>
      <div class="scenario-choices" role="group" aria-label="Choose plotted quantity">${views}</div>
      ${chart(profile, run.lock, run.result, run.view)}${valueTable(profile, run, run.view)}</section>
      <div class="stage-grid result-section"><section class="panel"><h3>Model verdicts</h3><p class="help">${esc(criterion(run.lock.metric))}</p>
      ${verdicts(profile, run)}</section><aside class="panel next"><h3>Next experiment</h3><p>${esc(profile.next)}</p>
      <div class="actions">${button('simulate', 'Open simulation', 'btn primary')}<button class="btn" type="button" data-scenario="${other}">Open ${other === 'stress' ? 'pressure test' : 'baseline'}</button></div></aside></div>`;
  }

  function render(focus) {
    if (!active()) return;
    stage.innerHTML = '<div data-profile-workbench="' + esc(profile.id) + '">' + [notePage, protocolPage, comparisonPage][state.step]() + '</div>';
    const view = stage.firstElementChild;
    view.addEventListener('click', onClick);
    view.querySelector('#case-note')?.addEventListener('input', event => { state.note = event.target.value; });
    view.querySelector('[data-case-file]')?.addEventListener('change', importNote);
    host.changed();
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
  }

  function show(step) {
    if (!visible) compactLayout.addEventListener('change', resizeChart);
    visible = true;
    if (step === 2 && !current()?.result && revealed().length) state.scenario = revealed().at(-1);
    state.step = step === 2 && current()?.result ? 2 : step >= 1 && state.proposal ? 1 : 0;
    render('h2');
  }

  function resizeChart() {
    if (active() && state.step > 0 && current()) render();
  }

  function scrollWorkbench() {
    document.getElementById('workbench')?.scrollIntoView({ block: 'start' });
  }

  async function importNote(event) {
    const file = event.target.files?.[0], requestEpoch = epoch;
    if (!file) return;
    try {
      if (file.size > 65536) throw new Error('Choose a text note smaller than 64 KiB.');
      const text = await file.text();
      if (text.length > 12000) throw new Error('Use a note of up to 12,000 characters.');
      if (!active() || epoch !== requestEpoch || state.step !== 0 || !event.target.isConnected) return;
      state.note = text;
      render('#case-note');
      host.notify('Imported the researcher annotation for this case.');
    } catch (error) { if (active() && epoch === requestEpoch) host.notify(error.message); }
  }

  async function searchPapers() {
    if (state.literature.status === 'loading') return;
    const controller = new AbortController();
    searchController = controller;
    state.literature = { status: 'loading', papers: [], message: '' };
    const update = () => {
      if (!active() || state.step !== 0) return;
      const panel = stage.querySelector('[data-case-literature]');
      if (panel) panel.innerHTML = literaturePanel(state.literature);
    };
    update();
    try {
      const { findLiterature } = await import('./literature.mjs');
      const papers = await findLiterature(profile.id, { signal: controller.signal });
      if (!controller.signal.aborted) state.literature = { status: 'ready', papers, message: '' };
    } catch (error) {
      if (!controller.signal.aborted) state.literature = { status: 'error', papers: [], message: error.message };
    } finally {
      if (searchController === controller) {
        searchController = undefined;
        update();
        if (active() && state.step === 0) host.notify(state.literature.message || state.literature.papers.length + ' related papers found.');
      }
    }
  }

  async function onClick(event) {
    const control = event.target.closest('[data-case-action],[data-scenario],[data-view]');
    if (!control || control.disabled || !active()) return;
    event.stopPropagation();
    const { caseAction: action, scenario, view } = control.dataset;
    if (action === 'literature') return searchPapers();
    if (state.busy) return;
    const run = current(), requestEpoch = epoch, initialStep = state.step;
    if (scenario && Object.hasOwn(profile.scenarios, scenario)) {
      state.scenario = scenario;
      if (state.step === 2 && !current()?.result) state.step = 1;
      render('[data-scenario="' + scenario + '"]');
      if (initialStep !== state.step) scrollWorkbench();
      host.notify(profile.scenarios[scenario].label + ' selected.');
      return;
    }
    if (view && run?.result && ['prediction', 'error'].includes(view)) {
      run.view = view;
      render('[data-view="' + view + '"]');
      return;
    }
    const targetStep = { note: 0, protocol: 1, comparison: 2 }[action];
    if (targetStep !== undefined) {
      show(targetStep);
      scrollWorkbench();
      return;
    }
    if (action === 'simulate' && run?.result) return host.simulate();
    let message, focus = 'h2';
    try {
      if (action === 'prepare') {
        state.busy = true;
        render();
        const proposal = await prepareResearch(profile);
        if (epoch !== requestEpoch) return;
        state.proposal = proposal;
        state.step = 1;
        message = 'The research proposal is ready. Choose a test condition and lock its predictions.';
      } else if (action === 'lock' && state.proposal && !run) {
        state.runs[state.scenario] = { lock: lockProfile(profile, state.scenario), result: null, view: 'prediction', annotation: state.note };
        message = 'Predictions locked. Reveal the reference to compare.';
        focus = '[data-case-action="reveal"]';
      } else if (action === 'reveal' && run && !run.result) {
        state.busy = true;
        render();
        const result = await revealProfile(profile, run.lock);
        if (epoch !== requestEpoch) return;
        run.result = result;
        state.step = 2;
        message = 'Reference revealed. The comparison is ready.';
      }
    } catch (error) {
      message = error.message || 'This experiment could not complete.';
    } finally {
      if (epoch === requestEpoch) {
        state.busy = false;
        render(focus);
        if (active() && message) {
          host.notify(message);
          if (initialStep !== state.step) scrollWorkbench();
        }
      }
    }
  }

  function sources() {
    host.openDialog('Sources & provenance', `<p class="help">${esc(profile.evidenceKind)}</p>${sourceCards(profile)}
      <p class="evidence-note">The recorded researcher used the supplied source summaries before the reference was revealed.</p>`);
  }

  function history() {
    const rows = Object.entries(state.runs).map(([id, run]) => `<div class="log-entry"><strong>${esc(profile.scenarios[id].label)}</strong>
      · ${run.lock.rows.length} inputs · ${run.result ? 'Reference revealed' : 'Predictions locked'}
      <button class="btn small" data-case-history="${id}">Open run</button></div>`).join('');
    host.openDialog('Run history', rows || '<p class="help">Lock a protocol to start the session record.</p>');
    for (const control of document.querySelectorAll('[data-case-history]')) {
      control.addEventListener('click', () => {
        if (!active()) return;
        state.scenario = control.dataset.caseHistory;
        control.closest('dialog')?.close();
        show(current().result ? 2 : 1);
      }, { once: true });
    }
  }

  function suspend() {
    visible = false;
    compactLayout.removeEventListener('change', resizeChart);
    epoch++;
    state.busy = false;
    if (searchController) {
      searchController.abort();
      searchController = undefined;
      state.literature = { status: 'idle', papers: [], message: '' };
    }
  }

  return { show, status, sources, history, suspend, simulationContext: () => ({ scenario: state.scenario }) };
}
