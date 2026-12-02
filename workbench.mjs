import { createPendulumWorkbench } from './app.mjs';
import { profiles } from './profiles/catalog.mjs';
import { createProfileWorkbench } from './profiles/workflow.mjs';
import { esc } from './profiles/chart.mjs';

const get = id => document.getElementById(id);
const physicist = 'experimental-physicist';
const steps = ['Research note', 'Protocol', 'Comparison', 'Simulation'];
const workspaces = new Map();
let selected, workspace, sim = false, restoring = false, openingOverlay = false, lastStep = 0;
let cleanupSimulation, renderVersion = 0;
let instrumentsReady = false;

function requestedProfile() {
  const id = new URL(location.href).searchParams.get('profile');
  return profiles.find(profile => profile.id === id) || profiles.find(profile => profile.id === physicist);
}

function instrumentURL() {
  return './profiles.html?profile=' + encodeURIComponent(selected.id) + '&view=lab';
}

function instrumentLink() {
  return '<a class="text-btn instrument-link" data-instrument-link href="' + instrumentURL() +
    '"' + (instrumentsReady ? '' : ' hidden') + '>Open 3D instrument ↗</a>';
}

function picker() {
  const options = profiles.map(profile => '<option value="' + profile.id + '"' +
    (profile.id === selected.id ? ' selected' : '') + '>' + esc(profile.role) + '</option>').join('');
  return '<div class="field profile-picker"><div class="label-row"><label for="profile-select">Researcher profile</label>' +
    instrumentLink() + '</div><select id="profile-select" name="researcher-profile">' + options + '</select></div>';
}

function notify(message) { get('notice').textContent = message; }

function openDialog(title, content) {
  get('dialog-title').textContent = title;
  get('dialog-body').innerHTML = content;
  if (!get('drawer').open) get('drawer').showModal();
}

function updateLocation(step, method) {
  const url = new URL(location.href);
  if (selected.id !== physicist || url.searchParams.has('profile')) url.searchParams.set('profile', selected.id);
  if (step === 3) url.searchParams.set('view', 'simulation');
  else url.searchParams.delete('view');
  history[method]({ profile: selected.id, workbenchStep: step }, '', url);
}

function updateSteps() {
  if (!workspace) return;
  const state = workspace.status();
  const step = sim ? 3 : state.step;
  const available = [true, state.protocol, state.comparison, state.comparison || sim];
  get('steps').innerHTML = steps.map((label, i) => {
    const past = i < step && available[i];
    return '<button type="button" class="step' + (i === step ? ' active' : past ? ' done' : '') + '" data-step="' + i +
      '"' + (i === step ? ' aria-current="step"' : '') + (available[i] && !state.busy ? '' : ' disabled') +
      '><span class="disc" aria-hidden="true">' + (past ? '✓' : i + 1) + '</span><b>' + label + '</b></button>';
  }).join('');
  document.body.classList.toggle('in-run', step !== 0);
  if (!restoring && step !== lastStep) updateLocation(step, 'pushState');
  lastStep = step;
}

function showHero(profile) {
  const physics = profile.id === physicist;
  document.body.dataset.profile = profile.id;
  document.title = profile.role + ' · Hypothesis Lab';
  get('pendulum-hero').hidden = !physics;
  get('case-hero').hidden = physics;
  get('hero-field').textContent = profile.field;
  get('experiment-title').innerHTML = physics ? 'The large-angle<br> pendulum<span class="accent">.</span>' : esc(profile.title);
  get('hero-description').textContent = physics
    ? 'How far can a small-angle approximation go? Freeze a set of predictions, then test them against a published pendulum experiment.'
    : profile.context;
  get('hero-evidence').textContent = physics ? 'Retrospective study · 19 release angles' : profile.evidenceKind;
  get('hero-base').textContent = profile.scenarios.base.label;
  get('hero-stress').textContent = profile.scenarios.stress.label;
  get('hero-response').textContent = profile.axes.x + ' → ' + profile.axes.y;
}

function clearSimulation() {
  renderVersion++;
  cleanupSimulation?.();
  cleanupSimulation = undefined;
  sim = false;
}

async function enterSimulation() {
  clearSimulation();
  sim = true;
  const version = renderVersion;
  const profile = selected;
  const context = workspace.simulationContext();
  notify('');
  get('stage').innerHTML = '<div class="step-heading"><div><div class="eyebrow rust">' + esc(profile.role) +
    '</div><h2 tabindex="-1" id="simulation-title">Simulation</h2><p class="help">' +
    esc(profile.question) + '</p></div>' + instrumentLink() + '</div><div id="simulation-body" aria-busy="true"></div>';
  updateSteps();
  try {
    const { mountSimulation } = await import('./profiles/simulation.mjs');
    if (version !== renderVersion) return;
    const container = get('simulation-body');
    const dispose = await mountSimulation(container, profile, context);
    if (version !== renderVersion) { if (typeof dispose === 'function') dispose(); return; }
    cleanupSimulation = typeof dispose === 'function' ? dispose : undefined;
    container.removeAttribute('aria-busy');
  } catch (error) {
    if (version !== renderVersion) return;
    get('simulation-body').removeAttribute('aria-busy');
    notify('Could not open the simulation. ' + error.message);
  }
}

function showStep(step, scroll = false) {
  if (step === 3 && !workspace.status().comparison) step = 0;
  if (step === 3) enterSimulation();
  else { clearSimulation(); notify(''); workspace.show(step); updateSteps(); }
  if (scroll) get('workbench').scrollIntoView({ block: 'start' });
}

function activate(profile, requestedStep = 0, method = 'replaceState') {
  restoring = true;
  clearSimulation();
  if (workspace) workspace.suspend();
  if (get('drawer').open) get('drawer').close();
  selected = profile;
  showHero(profile);
  if (!workspaces.has(profile.id)) {
    const host = { picker, notify, openDialog, changed: updateSteps, simulate: () => showStep(3, true),
      active: () => selected.id === profile.id && (!sim || openingOverlay || get('drawer').open) };
    const controller = profile.id === physicist ? createPendulumWorkbench(host) : createProfileWorkbench(profile, host);
    workspaces.set(profile.id, controller);
  }
  workspace = workspaces.get(profile.id);
  const state = workspace.status();
  const step = [true, state.protocol, state.comparison, state.comparison][requestedStep] ? requestedStep : 0;
  showStep(step);
  restoring = false;
  if (method) updateLocation(step, method);
}

get('stage').addEventListener('change', event => {
  if (event.target.id !== 'profile-select') return;
  const profile = profiles.find(item => item.id === event.target.value);
  if (!profile || profile.id === selected.id) return;
  activate(profile, 0, 'pushState');
  get('profile-select')?.focus({ preventScroll: true });
  notify(profile.role + ' selected. The research note and sources are ready.');
});

get('steps').addEventListener('click', event => {
  const button = event.target.closest('button[data-step]');
  if (!button || button.disabled || button.hasAttribute('aria-current')) return;
  showStep(Number(button.dataset.step), true);
});
function openOverlay(kind) {
  openingOverlay = true;
  try { workspace[kind](); } finally { openingOverlay = false; }
}
get('nav-evidence').addEventListener('click', () => openOverlay('sources'));
get('nav-history').addEventListener('click', () => openOverlay('history'));
get('drawer').addEventListener('click', event => {
  if (sim && event.target.closest('[data-openrun],[data-case-history]')) clearSimulation();
}, true);
get('close-dialog').addEventListener('click', () => get('drawer').close());
get('toggle-apparatus').addEventListener('click', () => {
  const open = document.body.classList.toggle('show-apparatus');
  get('toggle-apparatus').setAttribute('aria-expanded', String(open));
  get('toggle-apparatus').textContent = open ? 'Hide pendulum diagram' : 'Show pendulum diagram';
});
get('drawer').addEventListener('click', event => {
  if (event.target !== get('drawer')) return;
  const box = get('drawer').getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) get('drawer').close();
});

function restoreFromURL() {
  const profile = requestedProfile();
  const intent = new URL(location.href).searchParams.get('view');
  const step = intent === 'simulation' || intent === 'lab' ? 3 :
    history.state?.profile === profile.id ? history.state.workbenchStep : 0;
  activate(profile, step);
}
window.addEventListener('popstate', restoreFromURL);
restoreFromURL();

// The dedicated instrument is independently deployed at the profile's stable lab URL.
// Only expose the 3D link when the instrument shell is present on this same origin.
fetch('./profiles.html', { credentials: 'same-origin', cache: 'no-cache' }).then(response => response.ok ? response.text() : '').then(html => {
  instrumentsReady = Boolean(new DOMParser().parseFromString(html, 'text/html').getElementById('lab-workspace'));
  if (instrumentsReady) document.querySelectorAll('[data-instrument-link]').forEach(link => { link.hidden = false; });
}).catch(() => {});
