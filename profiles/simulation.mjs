import { ANGLES, MODELS, lockRun } from '../engine.mjs';
import { esc, number } from './chart.mjs';

const pendulumId = 'experimental-physicist';
const published = { length: 0.5, gravity: 9.78 };
const pressureLength = 0.495;

function inputPoints(profile, scenario, context) {
  if (profile.id !== pendulumId) return profile.points(scenario);
  if (Array.isArray(context.rows) && context.rows.length) {
    const observed = new Set(context.rows.map(row => row.angle));
    return ANGLES.filter(angle => observed.has(angle));
  }
  return ANGLES;
}

function pendulumSetup(context) {
  const length = context.length ?? context.run?.length ?? (context.scenario === 'stress' ? pressureLength : published.length);
  const gravity = context.gravity ?? context.run?.gravity ?? published.gravity;
  let scenario = 'custom';
  if (gravity === published.gravity && length === published.length) scenario = 'base';
  if (gravity === published.gravity && length === pressureLength) scenario = 'stress';
  return { scenario, length, gravity };
}

export async function calculateTrial(profile, settings, context = {}) {
  const { scenario, x } = settings;
  const pendulum = profile.id === pendulumId;
  if (!Object.hasOwn(profile.scenarios, scenario) && !(pendulum && scenario === 'custom')) throw new Error('Choose a listed test condition.');
  if (!inputPoints(profile, scenario, context).includes(x)) throw new Error('Choose one of the available input values.');

  if (!pendulum) {
    const values = profile.predict(x, scenario);
    const reference = await profile.reference(x, scenario);
    return { x, condition: profile.scenarios[scenario].label, labels: profile.candidates.map(c => c.label),
      values, reference, evidence: profile.evidenceKind };
  }

  const length = scenario === 'custom' ? settings.length : scenario === 'stress' ? pressureLength : published.length;
  const gravity = scenario === 'custom' ? settings.gravity : published.gravity;
  const run = lockRun({ length, gravity, angles: ANGLES, modelIds: context.modelIds ?? context.run?.modelIds });
  const index = run.angles.indexOf(x);
  const labels = run.modelIds.map(id => MODELS.find(model => model.id === id).name);
  const values = run.modelIds.map(id => run.predictions[id][index]);
  const suppliedRow = context.rows?.find(row => row.angle === x);
  const local = /csv|local|upload/i.test(context.source ?? '') || (Array.isArray(context.rows) && !context.source && !suppliedRow?.sourceId);
  let reference = null;
  if (suppliedRow) reference = suppliedRow.period;
  else if (!local && !Array.isArray(context.rows)) reference = await profile.reference(x, scenario);
  const evidence = local ? 'Local CSV observation' : 'Published Table 2 observation at L = 0.500 m and g = 9.78 m/s²';
  return { x, condition: `${number(length)} m · ${number(gravity)} m/s²`, labels, values, reference, evidence };
}

function option(value, label) {
  return `<option value="${esc(value)}">${esc(label)}</option>`;
}

function display(value) {
  return Number.isFinite(value) ? number(value) : 'Unavailable';
}

function currentTable(profile, trial) {
  const hasReference = Number.isFinite(trial.reference);
  const gaps = trial.values.map(value => hasReference ? Math.abs(value - trial.reference) : null);
  const scale = Math.max(0, ...gaps.filter(Number.isFinite)) || 1;
  const rows = trial.labels.map((label, i) => {
    const gap = gaps[i];
    const meter = hasReference ? `<meter aria-hidden="true" min="0" max="${scale}" value="${gap}" style="display:block;width:6rem;max-width:100%"></meter>` : '';
    return `<tr><th scope="row">${esc(label)}</th><td>${display(trial.values[i])}</td><td>${display(gap)}${meter}</td></tr>`;
  }).join('');
  return `<p><strong>Reference ${display(trial.reference)}</strong> · ${esc(trial.evidence)}</p>
    <div class="table-scroll"><table><caption>${esc(profile.axes.y)} at ${esc(profile.axes.x)} = ${number(trial.x)}</caption>
    <thead><tr><th scope="col">Hypothesis</th><th scope="col">Prediction</th><th scope="col">Absolute gap</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function pinnedTable(profile, pins) {
  if (!pins.some(Boolean)) return '';
  const labels = (pins[0] || pins[1]).labels;
  const series = [...labels.map((label, i) => [label, trial => trial.values[i]]), ['Reference', trial => trial.reference]];
  const descriptions = pins.map((trial, i) => trial ? `<p><strong>Trial ${i ? 'B' : 'A'}</strong> · ${esc(trial.condition)} · ${esc(profile.axes.x)} = ${number(trial.x)}</p>` : '').join('');
  const rows = series.map(([label, read]) => {
    const a = pins[0] && read(pins[0]), b = pins[1] && read(pins[1]);
    const change = Number.isFinite(a) && Number.isFinite(b) ? display(b - a) : '—';
    return `<tr><th scope="row">${esc(label)}</th><td>${pins[0] ? display(a) : '—'}</td><td>${pins[1] ? display(b) : '—'}</td><td>${change}</td></tr>`;
  }).join('');
  return `${descriptions}<div class="table-scroll"><table><caption>Pinned ${esc(profile.axes.y)} values</caption><thead>
    <tr><th scope="col">Series</th><th scope="col">Trial A</th><th scope="col">Trial B</th><th scope="col">B − A</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function mountSimulation(container, profile, context = {}) {
  const pendulum = profile.id === pendulumId;
  const setup = pendulum ? pendulumSetup(context) : { scenario: context.scenario === 'stress' ? 'stress' : 'base' };
  const options = Object.entries(profile.scenarios).map(([id, item]) => option(id, `${id === 'base' ? 'Baseline' : 'Pressure test'} · ${item.label}`));
  if (pendulum) options.push(option('custom', 'Custom length and gravity'));
  container.innerHTML = `<p class="help">Explore one input at a time. Pin two trials to compare their outputs.</p>
    <form aria-label="Exploratory simulation"><div class="scenario-choices">
      <label>Test condition<select name="condition" aria-label="Test condition">${options.join('')}</select></label>
      <label>${esc(profile.axes.x)}<select name="point" aria-label="${esc(profile.axes.x)}"></select></label></div>
      ${pendulum ? '<div class="scenario-choices" data-custom hidden><label>Effective length (m)<input name="length" type="number" step="any" required></label><label>Gravity (m/s²)<input name="gravity" type="number" step="any" required></label></div>' : ''}
      ${pendulum ? '<p class="help">Recorded observations stay fixed when you change the simulated apparatus.</p>' : ''}
    </form><div data-trial></div><div class="actions"><button class="btn small" type="button" data-pin="0" disabled>Pin as trial A</button>
    <button class="btn small" type="button" data-pin="1" disabled>Pin as trial B</button></div>
    <p class="help" role="status" aria-live="polite"></p><div data-pins></div>`;
  const form = container.querySelector('form');
  const { condition, point } = form.elements;
  const custom = container.querySelector('[data-custom]');
  const output = container.querySelector('[data-trial]');
  const status = container.querySelector('[role="status"]');
  const pinButtons = Array.from(container.querySelectorAll('[data-pin]'));
  const pins = [null, null];
  let generation = 0;
  let current = null;
  condition.value = setup.scenario;
  if (pendulum) {
    form.elements.namedItem('length').value = setup.length;
    form.elements.namedItem('gravity').value = setup.gravity;
  }

  function resetPoints(selected) {
    const points = inputPoints(profile, condition.value, context);
    point.innerHTML = points.map(value => option(value, number(value))).join('');
    if (points.includes(selected)) point.value = String(selected);
    else if (points.length) point.selectedIndex = Math.floor(points.length / 2);
    if (custom) {
      custom.hidden = condition.value !== 'custom';
      custom.style.display = custom.hidden ? 'none' : '';
    }
  }

  async function refresh() {
    const request = ++generation;
    current = null;
    pinButtons.forEach(button => { button.disabled = true; });
    output.setAttribute('aria-busy', 'true');
    try {
      const trial = await calculateTrial(profile, { scenario: condition.value, x: Number(point.value),
        length: form.elements.namedItem('length')?.valueAsNumber, gravity: form.elements.namedItem('gravity')?.valueAsNumber }, context);
      if (request !== generation) return;
      current = trial;
      output.innerHTML = currentTable(profile, trial);
      pinButtons.forEach(button => { button.disabled = false; });
      status.textContent = 'Trial updated. ' + profile.axes.x + ' = ' + number(trial.x) + '.';
    } catch (error) {
      if (request !== generation) return;
      output.replaceChildren();
      status.textContent = error.message;
    } finally {
      if (request === generation) output.removeAttribute('aria-busy');
    }
  }

  function change(event) {
    if (event.target === condition) resetPoints(Number(point.value));
    void refresh();
  }
  function submit(event) {
    event.preventDefault();
    void refresh();
  }
  function click(event) {
    const button = event.target.closest('button[data-pin]');
    if (!button) return;
    event.stopPropagation();
    if (!current) return;
    const index = Number(button.dataset.pin);
    pins[index] = current;
    container.querySelector('[data-pins]').innerHTML = pinnedTable(profile, pins);
    status.textContent = `Pinned trial ${index ? 'B' : 'A'} at ${profile.axes.x} = ${number(current.x)}.`;
  }
  form.addEventListener('change', change);
  form.addEventListener('submit', submit);
  container.addEventListener('click', click);
  const firstInput = context.x ?? context.angle ?? (pendulum ? 75 : profile.id === 'mathematician' ? 6 : undefined);
  resetPoints(firstInput);
  void refresh();
  return () => {
    generation++;
    form.removeEventListener('change', change);
    form.removeEventListener('submit', submit);
    container.removeEventListener('click', click);
  };
}
