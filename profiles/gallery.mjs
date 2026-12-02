import { profiles, findProfile } from './catalog.mjs';
import { prepareResearch } from './research.mjs';
import { lockProfile, revealProfile } from './runner.mjs';
import { chart, esc, number } from './chart.mjs';

const $ = selector => document.querySelector(selector);
const sessions = new Map();
const currentProfile = () => findProfile(new URL(location.href).searchParams.get('profile'));
const caseURL = id => './profiles.html?profile=' + encodeURIComponent(id);

function session(profile) {
  if (!sessions.has(profile.id)) {
    sessions.set(profile.id, { scenario: 'base', proposal: null, busy: false, error: '', sourcesOpen: false,
      literature: { status: 'idle', papers: [], message: '' }, runs: {} });
  }
  return sessions.get(profile.id);
}

function alertStatus(message) {
  $('#gallery-status').textContent = message;
}

function metricLabel(metric) {
  if (metric.type === 'percent') return 'Absolute relative error ≤ ' + number(metric.limit) + '% at every input.';
  if (metric.limit === 0) return 'Every prediction must match the reference exactly.';
  return 'Absolute error ≤ ' + number(metric.limit) + ' in the output units at every input.';
}

function sourceLink(source) {
  return '<a href="' + esc(source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(source.title) + ' ↗</a>';
}

function sources(profile, state) {
  return '<details class="case-sources" id="sources"' + (state.sourcesOpen ? ' open' : '') + '><summary>' +
    (profile.sources.length === 1 ? '1 cited source' : profile.sources.length + ' cited sources') + '</summary><ul>' +
    profile.sources.map(source => '<li>' + sourceLink(source) + '<p>' + esc(source.detail) + '</p></li>').join('') + '</ul></details>';
}

function literaturePanel(state) {
  const { status, papers, message } = state.literature;
  if (status === 'ready') {
    return '<strong id="literature-results" tabindex="-1">Related papers from Crossref</strong>' + (papers.length ? '<ul>' +
      papers.map(paper => '<li>' + sourceLink(paper) + '<small>' + esc([paper.journal, paper.year].filter(Boolean).join(' · ')) +
        '</small></li>').join('') + '</ul>' : '<p>No matching papers were returned.</p>') +
      '<small>Live bibliographic results. The recorded proposal uses the cited sources above.</small>';
  }
  return '<button type="button" data-action="literature" class="btn small"' + (status === 'loading' ? ' disabled' : '') + '>' +
    (status === 'loading' ? 'Searching Crossref…' : status === 'error' ? 'Retry paper search' : 'Find related papers') +
    '</button> <small>Live Crossref search</small>' + (message ? '<p role="status">' + esc(message) + '</p>' : '');
}

function researcher(profile, state) {
  const { proposal } = state;
  const intake = '<section class="case-section" aria-labelledby="research-title"><h3 id="research-title">Researcher</h3>' +
    '<p><strong>' + esc(profile.question) + '</strong></p><p class="lab-note">' + esc(profile.note) + '</p>' + sources(profile, state) +
    '<div class="literature" id="literature">' + literaturePanel(state) + '</div>';
  if (!proposal) return intake + '<div class="actions"><button class="btn primary" data-action="prepare"' +
    (state.busy ? ' disabled>Preparing…' : '>Prepare hypotheses') + '</button></div></section>';
  const anchor = profile.sources[proposal.sourceIndex];
  return intake + '<div class="proposal" id="research-proposal" tabindex="-1"><span class="eyebrow">Recorded model proposal</span>' +
    '<p><strong>' + esc(proposal.question) + '</strong></p><small>' + esc(proposal.model) + ' selected H' + (proposal.focusIndex + 1) +
    ' and its test question from this case’s options. Selected source · ' + sourceLink(anchor) + '</small>' +
    '<small><a href="./profiles/recorded-proposals.json" target="_blank" rel="noopener">Model records ↗</a> · ' +
    esc(proposal.recordedAt.slice(0, 10)) + '</small></div>' +
    '<h4>Competing hypotheses</h4><ol class="hypotheses">' + profile.candidates.map((candidate, i) =>
      '<li><span>H' + (i + 1) + '</span><div><strong>' + esc(candidate.label) + '</strong><p>' + esc(candidate.claim) +
      '</p></div></li>').join('') + '</ol></section>';
}

function predictTable(profile, lock, result, view) {
  const rows = result?.rows || lock.rows;
  const errors = Boolean(result && view === 'error');
  const caption = errors ? 'Inspect per-input errors' : result ? 'Inspect predictions and reference' : 'Inspect locked predictions';
  const yLabel = errors && lock.metric.type === 'percent' ? 'Absolute relative error (%)' :
    errors ? 'Absolute error · ' + profile.axes.y : profile.axes.y;
  return '<details class="values" id="values"><summary>' + caption +
    ' (' + rows.length + ' inputs)</summary><div class="table-scroll"><table aria-label="Numerical values for ' +
    esc(profile.scenarios[lock.scenario].label) + '"><caption>' + esc(yLabel) + '</caption><thead><tr><th scope="col">' + esc(profile.axes.x) + '</th>' +
    lock.candidates.map((candidate, i) => '<th scope="col">H' + (i + 1) + ' · ' + esc(candidate.label) + '</th>').join('') +
    (result && !errors ? '<th scope="col">Reference</th>' : '') + '</tr></thead><tbody>' + rows.map(row =>
      '<tr><th scope="row">' + esc(number(row.x)) + '</th>' + (errors ? row.errors : row.predictions).map(value => '<td>' + esc(number(value)) + '</td>').join('') +
      (result && !errors ? '<td>' + esc(number(row.reference)) + '</td>' : '') + '</tr>').join('') + '</tbody></table></div></details>';
}

function verdicts(profile, result, metric) {
  return '<ul class="scores">' + result.scores.map((score, i) => {
    const miss = score.firstMiss;
    const detail = miss ? '<p>First miss · ' + esc(profile.axes.x) + ' = ' + esc(number(miss.x)) + '. Predicted ' +
      esc(number(miss.predictions[i])) + ', reference ' + esc(number(miss.reference)) + '.</p>' : '';
    const worst = number(score.worst) + (metric.type === 'percent' ? '%' : '');
    return '<li><div class="score-line"><strong>H' + (i + 1) + ' · ' + esc(score.label) + '</strong><span class="' +
      (score.pass ? 'pass">Within limit' : 'miss">Outside limit') + '</span></div><p>' + score.within + '/' + score.total +
      ' inputs within limit · Worst error ' + esc(worst) + '</p>' + detail + '</li>';
  }).join('') + '</ul>';
}

function scoreChoices(active) {
  return '<div class="scenario-choices" role="group" aria-label="Choose plotted quantity">' +
    ['prediction', 'error'].map(mode => '<button type="button" class="btn small" data-view="' + mode + '" aria-pressed="' +
      (mode === active) + '">' + (mode === 'prediction' ? 'Predictions' : 'Errors') + '</button>').join('') + '</div>';
}

function tester(profile, state) {
  const scenario = state.scenario, run = state.runs[scenario];
  const choices = Object.entries(profile.scenarios).map(([id, item]) => '<button type="button" class="btn small" data-scenario="' + id +
    '" aria-pressed="' + (scenario === id) + '">' + (id === 'base' ? 'Baseline' : 'Pressure test') + ' · ' + esc(item.label) +
    (state.runs[id]?.result ? ' ✓' : '') + '</button>').join('');
  let body = '<section class="case-section" aria-labelledby="tester-title"><h3 id="tester-title">Tester</h3>';
  if (!state.proposal) return body + '<p class="scenario-detail">Prepare the research hypotheses to unlock the baseline and pressure test.</p></section>';
  body += '<div class="scenario-choices" role="group" aria-label="Test conditions">' + choices +
    '</div><p class="scenario-detail">' + esc(profile.scenarios[scenario].detail) +
    '</p><p class="test-rule"><strong>Acceptance rule</strong> · ' + esc(metricLabel(profile.metric)) + '</p>';
  if (!run) return body + '<div class="actions"><button type="button" class="btn primary" data-action="lock">Lock predictions</button></div></section>';

  const { lock, result, view } = run;
  if (result) {
    body += '<section class="vis-results" id="result" tabindex="-1" aria-labelledby="result-heading"><h4 id="result-heading">Test results</h4>' +
      '<p class="reference-kind">Reference · ' + esc(profile.evidenceKind) + '</p>' + verdicts(profile, result, lock.metric) + scoreChoices(view);
  } else {
    body += '<div class="vis-results" id="locked" tabindex="-1"><strong>Predictions locked</strong><p class="reference-kind">' +
      lock.rows.length + ' test inputs · Reference held until reveal</p><div class="actions"><button type="button" data-action="reveal" class="btn primary"' +
      (state.busy ? ' disabled>Running test…' : '>Reveal reference') + '</button></div>';
  }
  body += chart(profile, lock, result, view) + predictTable(profile, lock, result, view);
  if (result) {
    const other = scenario === 'base' ? 'stress' : 'base';
    body += '<div class="next-step"><strong>Next experiment</strong>' + esc(profile.next) + '</div><div class="actions">' +
      '<button type="button" class="btn" data-scenario="' + other + '">' + (other === 'stress' ? 'Open pressure test' : 'Open baseline') +
      '</button></div></section>';
  } else { body += '</div>'; }
  return body + '</section>';
}

let labRoute = null;
let closeLab = null;
function inLab() { return new URL(location.href).searchParams.get('view') === 'lab'; }
function render(focusSelector) {
  const host = $('#lab-workspace');
  document.body.classList.toggle('lab-active', inLab());
  host.hidden = !inLab();
  $('.skip').href = inLab() ? '#lab-workspace' : '#case-file';
  if (inLab()) {
    const id = new URL(location.href).searchParams.get('profile') || '';
    if (labRoute === id) return;
    closeLab?.();
    closeLab = null;
    labRoute = id;
    const profile = profiles.find(p => p.id === id);
    if (!profile) {
      host.innerHTML = '<h1>Choose a research instrument</h1><p>Select a researcher from the <a href="./profiles.html">profile gallery</a>.</p>';
      return;
    }
    document.title = profile.role + ' · 3D lab · Hypothesis Lab';
    host.textContent = 'Opening the instrument…';
    const ticket = ++labTicket;
    const active = () => ticket === labTicket && labRoute === id && inLab();
    import('../labs/workspace.mjs').then(async ({ openWorkspace }) => {
      if (!active()) return;
      const close = await openWorkspace(host, profile, profiles, navigate, active);
      if (active()) closeLab = close;
    }).catch(error => {
      if (active()) {
        host.textContent = 'Could not open this instrument. ';
        const link = document.createElement('a');
        link.href = caseURL(id); link.textContent = 'Return to the profile';
        host.append(link);
        console.error(error);
      }
    });
    return;
  }
  if (labRoute !== null) {
    labTicket++;
    closeLab?.();
    closeLab = null;
    labRoute = null;
    host.replaceChildren();
  }
  const profile = currentProfile(), state = session(profile);
  document.title = profile.role + ' · Researcher profiles · Hypothesis Lab';
  for (const link of $('#profile-links').querySelectorAll('a')) {
    if (link.dataset.profile === profile.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('#profile-select').value = profile.id;
  $('#case-file').innerHTML = '<div class="dossier"><header><span class="eyebrow rust">' + esc(profile.role) +
    ' · ' + esc(profile.field) + '</span><h2>' + esc(profile.title) + '</h2><p class="context">' + esc(profile.context) +
    '</p><div class="case-meta"><span>Reference · ' + esc(profile.evidenceKind) + '</span>' +
    '<a class="btn primary" data-open-lab href="' + caseURL(profile.id) + '&amp;view=lab">Open 3D lab ↗</a>' +
    (profile.id === 'experimental-physicist' ? '<a href="./">Open full pendulum workbench ↗</a>' : '') +
    '</div></header>' + researcher(profile, state) + tester(profile, state) +
    (state.error ? '<p role="alert" class="gallery-error">' + esc(state.error) + '</p>' : '') + '</div>';
  $('#sources').addEventListener('toggle', event => { state.sourcesOpen = event.currentTarget.open; });
  const target = focusSelector && $(focusSelector);
  if (target) target.focus({ preventScroll: true });
}

let labTicket = 0;
function navigate(id, lab = false) {
  if (currentProfile().id === id && inLab() === lab) return;
  history.pushState(null, '', caseURL(id) + (lab ? '&view=lab' : ''));
  render();
  (lab ? $('#lab-workspace') : $('#case-file')).focus({ preventScroll: true });
  alertStatus(currentProfile().role + ' selected.');
}

$('#profile-links').innerHTML = profiles.map(profile => '<a class="role-link" data-profile="' + profile.id + '" href="' +
  caseURL(profile.id) + '"><strong>' + esc(profile.role) + '</strong><span>' + esc(profile.field) + '</span></a>').join('');
$('#profile-select').innerHTML = profiles.map(profile => '<option value="' + profile.id + '">' + esc(profile.role) + '</option>').join('');
$('#profile-links').addEventListener('click', event => {
  const link = event.target.closest('a[data-profile]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  navigate(link.dataset.profile);
});
$('#profile-select').addEventListener('change', event => navigate(event.target.value));
window.addEventListener('popstate', () => render());
matchMedia('(max-width: 580px)').addEventListener('change', () => render());

$('#case-file').addEventListener('click', async event => {
  if (event.target.closest('[data-open-lab]') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(currentProfile().id, true);
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  const profile = currentProfile(), state = session(profile);
  const { action, scenario, view } = button.dataset;
  if (action === 'literature') {
    if (state.literature.status === 'loading') return;
    state.literature = { status: 'loading', papers: [], message: '' };
    button.textContent = 'Searching Crossref…';
    button.setAttribute('aria-disabled', 'true');
    try {
      const { findLiterature } = await import('./literature.mjs');
      const papers = await findLiterature(profile.id);
      state.literature = { status: 'ready', papers, message: '' };
    } catch (error) {
      const detail = error.message || 'Crossref could not complete this search.';
      state.literature = { status: 'error', papers: [], message: detail + ' The cited sources and experiment are available.' };
    }
    if (!inLab() && currentProfile().id === profile.id) {
      const refocus = document.activeElement === button;
      $('#literature').innerHTML = literaturePanel(state);
      if (refocus) $('#literature').querySelector('#literature-results,button')?.focus({ preventScroll: true });
      alertStatus(state.literature.message || state.literature.papers.length + ' related papers found.');
    }
    return;
  }
  if (state.busy) return;
  state.error = '';
  if (scenario) {
    state.scenario = scenario;
    render('[data-scenario="' + scenario + '"]');
    $('#tester-title').scrollIntoView({ block: 'nearest' });
    alertStatus(profile.scenarios[scenario].label + ' selected.');
    return;
  }
  const run = state.runs[state.scenario];
  if (view && run?.result) {
    run.view = view;
    render('[data-view="' + view + '"]');
    return;
  }
  let focus, announcement;
  try {
    if (action === 'prepare') {
      state.busy = true;
      render();
      state.proposal = await prepareResearch(profile);
      focus = '#research-proposal'; announcement = 'Hypotheses prepared. The tester is ready.';
    } else if (action === 'lock' && state.proposal && !run) {
      state.runs[state.scenario] = { lock: lockProfile(profile, state.scenario), result: null, view: 'prediction' };
      focus = '#locked'; announcement = 'Predictions locked. Reveal the reference to score this test.';
    } else if (action === 'reveal' && run && !run.result) {
      state.busy = true;
      render();
      run.result = await revealProfile(profile, run.lock);
      focus = '#result'; announcement = 'Reference revealed. Test results are ready.';
    }
  } catch (error) {
    state.error = error.message || 'The experiment could not complete. Try the action again.';
    focus = '[role="alert"]'; announcement = state.error;
  } finally {
    state.busy = false;
    if (!inLab() && currentProfile().id === profile.id) {
      render(focus);
      if (announcement) alertStatus(announcement);
    }
  }
});

render();
