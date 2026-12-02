// All chart marks come from a run's frozen predictions or its revealed source rows.
const SVG_NS = 'http://www.w3.org/2000/svg';
const pens = {
  constant: { label: 'Constant period', color: '#5b6871', dash: '3 4' },
  quadratic: { label: 'Quadratic', color: '#007468', dash: '' },
  ideal: { label: 'Full ideal', color: '#b54923', dash: '9 3' },
};
const boardState = new WeakMap();
let figureId = 0;

function svg(tag, attrs = {}, content = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (content !== null) node.textContent = content;
  return node;
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function line(x1, y1, x2, y2, attrs = {}) {
  return svg('line', { x1, y1, x2, y2, ...attrs });
}

function text(x, y, content, attrs = {}) {
  return svg('text', { x, y, ...attrs }, content);
}

/** Draw the release geometry; the arc is measured from the downward vertical. */
export function renderApparatus(container, { length, angle, gravity }) {
  const px = 184, py = 50, radius = 155;
  const at = (degrees, distance) => {
    const radians = degrees * Math.PI / 180;
    return [px + distance * Math.sin(radians), py + distance * Math.cos(radians)];
  };
  const [bx, by] = at(angle, radius);
  const diagram = svg('svg', {
    viewBox: '0 0 450 265', class: 'hl-apparatus', role: 'img',
    'aria-label': `Pendulum released at ${angle} degrees from vertical. Effective length ${length} metres and gravity ${gravity} metres per second squared.`,
  });
  const id = 'hl-grid-' + ++figureId;
  const defs = svg('defs');
  const grid = svg('pattern', { id, width: 18, height: 18, patternUnits: 'userSpaceOnUse' });
  grid.append(svg('path', { d: 'M18 0H0V18', fill: 'none', stroke: '#84aa9c', 'stroke-opacity': '.28', 'stroke-width': '.8' }));
  defs.append(grid);
  diagram.append(defs, svg('rect', { width: 450, height: 265, fill: '#e9f0e6' }),
    svg('rect', { width: 450, height: 265, fill: 'url(#' + id + ')' }));

  const guide = { stroke: '#618b7e', fill: 'none', 'stroke-width': 1 };
  // Survey crosses and a graduated quadrant locate the release on the drawing.
  for (const [x, y] of [[20, 20], [430, 20], [20, 245], [430, 245]]) {
    diagram.append(line(x - 4, y, x + 4, y, guide), line(x, y - 4, x, y + 4, guide));
  }
  diagram.append(line(px, py, px, py + radius + 20, { ...guide, 'stroke-dasharray': '4 4' }),
    line(px + 12, py, px + radius + 16, py, { ...guide, 'stroke-dasharray': '2 5', opacity: .6 }),
    svg('path', { d: `M ${px} ${py + radius} A ${radius} ${radius} 0 0 0 ${px + radius} ${py}`, ...guide, 'stroke-dasharray': '3 4' }));
  for (let deg = 0; deg <= 90; deg += 5) {
    const major = deg % 30 === 0;
    const [x1, y1] = at(deg, radius + 6);
    const [x2, y2] = at(deg, radius + (major ? 15 : 10));
    diagram.append(line(x1, y1, x2, y2, { ...guide, opacity: major ? 1 : .65 }));
    if (major) {
      const [tx, ty] = at(deg, radius + 28);
      diagram.append(text(tx, ty + 3, deg + '°', { class: 'hl-ap-scale', 'text-anchor': 'middle' }));
    }
  }
  const angleRadius = 46;
  const [ax, ay] = at(angle, angleRadius);
  diagram.append(svg('path', {
    d: `M ${px} ${py} v ${angleRadius} A ${angleRadius} ${angleRadius} 0 0 0 ${ax} ${ay} Z`,
    fill: '#4e9d86', 'fill-opacity': .18,
  }), svg('path', {
    d: `M ${px} ${py + angleRadius} A ${angleRadius} ${angleRadius} 0 0 0 ${ax} ${ay}`,
    fill: 'none', stroke: '#267563', 'stroke-width': 1.3,
  }));

  diagram.append(svg('rect', { x: px - 37, y: py - 16, width: 74, height: 7, rx: 1, fill: '#33584e' }));
  for (let x = px - 32; x <= px + 28; x += 8) {
    diagram.append(line(x, py - 17, x + 6, py - 23, { stroke: '#61877b', 'stroke-width': 1.1 }));
  }
  diagram.append(svg('path', { d: `M ${px - 7} ${py - 9} l 4 12 h 6 l 4 -12`, fill: '#719486', stroke: '#21483e' }),
    line(px, py, bx, by, { stroke: '#254d41', 'stroke-width': 2.6 }),
    svg('circle', { cx: px, cy: py, r: 4, fill: '#f6f5ef', stroke: '#24483d', 'stroke-width': 2 }));
  if (angle > 7) {
    diagram.append(svg('circle', { cx: px, cy: py + radius, r: 10, ...guide, 'stroke-dasharray': '3 3', opacity: .65 }));
  }
  diagram.append(svg('circle', { cx: bx, cy: by, r: 11, fill: '#17544a', stroke: '#113a32', 'stroke-width': 1.5 }),
    svg('path', { d: `M ${bx - 7} ${by - 1} a 7.5 7.5 0 0 1 6 -6`, fill: 'none', stroke: '#b3d0bc', 'stroke-width': 1.5 }));
  if (angle >= 20) {
    const [tx, ty] = at(angle / 2, 64);
    diagram.append(text(tx, ty + 3, angle + '°', { class: 'hl-ap-angle', 'text-anchor': 'middle' }));
  }
  // The dimension witness lines point to the pivot and bob centre.
  const dimX = 136;
  diagram.append(line(dimX, py, dimX, py + radius, guide),
    line(dimX - 4, py, px - 11, py, guide), line(dimX - 4, py + radius, px - 12, py + radius, guide),
    line(dimX - 3, py + 3, dimX + 3, py - 3, guide),
    line(dimX - 3, py + radius + 3, dimX + 3, py + radius - 3, guide),
    text(dimX - 10, py + radius / 2 - 1, 'L = ' + Number(length).toFixed(3) + ' m', { 'text-anchor': 'end', class: 'hl-ap-label' }));
  diagram.append(text(28, 235, 'g = ' + gravity + ' m/s²', { class: 'hl-ap-scale' }));
  container.replaceChildren(diagram);
}

function tickRange(min, max, intervals = 5) {
  const span = max - min || Math.max(.01, Math.abs(max) * .05);
  const rough = span / intervals;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const multiple = [1, 2, 2.5, 5, 10].find(n => n * magnitude >= rough) || 10;
  const step = multiple * magnitude;
  let low = Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  if (high === low) { low -= step; high += step; }
  const ticks = [];
  for (let i = 0; low + i * step <= high + step / 1000; i++) {
    ticks.push(Number((low + i * step).toPrecision(9)));
  }
  return { low, high, ticks, step };
}

function makePlot(width, xTicks, xDomain, yRange, unit, description) {
  const height = 224, left = 52, right = width - 22, top = 22, bottom = height - 45;
  const x = value => left + (value - xDomain[0]) / (xDomain[1] - xDomain[0] || 1) * (right - left);
  const y = value => bottom - (value - yRange.low) / (yRange.high - yRange.low) * (bottom - top);
  const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'hl-graph', role: 'img', 'aria-label': description });
  const backdrop = svg('g'), grid = svg('g'), series = svg('g'), targets = svg('g');
  chart.append(backdrop, grid, series, targets);
  const decimals = yRange.step.toFixed(10).replace(/0+$/, '').split('.')[1]?.length || 0;
  for (const value of yRange.ticks) {
    const cy = y(value);
    grid.append(line(left, cy, right, cy, { class: value === 0 ? 'hl-zero' : 'hl-grid-line' }),
      text(left - 9, cy + 3.5, unit === 's' ? value.toFixed(Math.max(2, decimals)) : String(value), { 'text-anchor': 'end', class: 'hl-tick' }));
  }
  for (const value of xTicks) {
    const cx = x(value);
    grid.append(line(cx, bottom, cx, bottom + 4, { class: 'hl-axis' }),
      text(cx, bottom + 17, value + '°', { class: 'hl-tick', 'text-anchor': 'middle' }));
  }
  grid.append(line(left, bottom, right, bottom, { class: 'hl-axis' }),
    text(left, top - 10, unit === 's' ? 'Period (s)' : 'Error (%)', { class: 'hl-axis-label' }),
    text((left + right) / 2, height - 5, 'Release angle', { class: 'hl-axis-label', 'text-anchor': 'middle' }));
  return { chart, backdrop, series, targets, x, y, left, right, top, bottom };
}

function modelLine(plot, modelId, points) {
  const pen = pens[modelId];
  const path = points.map(([x, y], i) => (i === 0 ? 'M' : 'L') + plot.x(x) + ' ' + plot.y(y)).join(' ');
  plot.series.append(svg('path', { d: path, fill: 'none', stroke: pen.color, 'stroke-width': 2.5,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': pen.dash }));
}

function selection(plot, angles, chosen, onSelect) {
  if (angles.includes(chosen)) {
    plot.backdrop.append(line(plot.x(chosen), plot.top, plot.x(chosen), plot.bottom,
      { stroke: '#63776d', 'stroke-width': 1, 'stroke-dasharray': '4 4' }));
  }
  if (typeof onSelect !== 'function') return;
  angles.forEach((angle, i) => {
    const start = i === 0 ? plot.left - 5 : (plot.x(angles[i - 1]) + plot.x(angle)) / 2;
    const end = i === angles.length - 1 ? plot.right + 5 : (plot.x(angles[i + 1]) + plot.x(angle)) / 2;
    const hit = svg('rect', { x: start, y: plot.top, width: end - start, height: plot.bottom - plot.top,
      class: 'hl-hit', fill: 'transparent' });
    hit.append(svg('title', {}, 'Inspect ' + angle + '°'));
    hit.addEventListener('click', () => onSelect(angle));
    plot.targets.append(hit);
  });
}

function legend(modelIds, revealed) {
  const list = element('ul', 'hl-legend');
  for (const id of modelIds) {
    const item = element('li');
    const icon = svg('svg', { width: 23, height: 10, 'aria-hidden': true });
    icon.append(line(1, 5, 22, 5, { stroke: pens[id].color, 'stroke-width': 2.5, 'stroke-dasharray': pens[id].dash }));
    item.append(icon, document.createTextNode(pens[id].label));
    list.append(item);
  }
  if (revealed) {
    const item = element('li'), icon = svg('svg', { width: 12, height: 10, 'aria-hidden': true });
    icon.append(svg('circle', { cx: 6, cy: 5, r: 3, class: 'hl-measured' }));
    item.append(icon, document.createTextNode('Measured'));
    list.append(item);
  }
  return list;
}

function angleControl(rows, selected, onSelect, container) {
  const label = element('label', 'hl-angle-control', 'Inspect angle ');
  const select = element('select', 'hl-angle-select');
  for (const row of rows) {
    const option = element('option', '', row.angle + '°');
    option.value = row.angle;
    option.selected = row.angle === selected;
    select.append(option);
  }
  select.addEventListener('change', () => {
    onSelect(Number(select.value));
    // The parent may synchronously redraw the board while updating its row detail.
    if (!select.isConnected) container.querySelector('.hl-angle-select')?.focus({ preventScroll: true });
  });
  label.append(select);
  return label;
}

function figureBox(title, control) {
  const section = element('section', 'hl-chart-box');
  const head = element('div', 'hl-chart-head');
  head.append(element('h3', 'hl-chart-title', title));
  if (control) head.append(control);
  section.append(head);
  return section;
}

function periodPlot(width, run, rows, selected, onSelect) {
  const periodValues = run.modelIds.flatMap(id => run.predictions[id]);
  if (rows) periodValues.push(...rows.map(r => r.period));
  const low = Math.min(...periodValues), high = Math.max(...periodValues);
  const padding = (high - low || Math.max(high * .1, .01)) * .08;
  const xDomain = [Math.min(0, ...run.angles), Math.max(...run.angles)];
  const ticks = [0, 15, 30, 45, 60, 75, 90].filter(a => a >= xDomain[0] && a <= xDomain[1]);
  const plot = makePlot(width, ticks, xDomain, tickRange(low - padding, high + padding), 's',
    rows ? 'Predicted curves and measured periods at the release angles.' : 'Predicted period curves. Measurements are sealed.');
  plot.backdrop.append(svg('rect', { x: plot.x(60), y: plot.top, width: plot.x(90) - plot.x(60),
    height: plot.bottom - plot.top, fill: '#e9eee2' }));
  for (const id of run.modelIds) modelLine(plot, id, run.angles.map((angle, i) => [angle, run.predictions[id][i]]));
  if (rows) {
    for (const { angle, period } of rows) {
      if (angle === selected) {
        plot.series.append(svg('circle', { cx: plot.x(angle), cy: plot.y(period), r: 7, class: 'hl-selection-ring' }));
      }
      plot.series.append(svg('circle', { cx: plot.x(angle), cy: plot.y(period), r: 3.4, class: 'hl-measured' }));
    }
    selection(plot, rows.map(r => r.angle), selected, onSelect);
  }
  return plot.chart;
}

function residualPlot(width, scores, tolerance, selected, onSelect) {
  const angles = scores[0].points.map(point => point.angle);
  const values = scores.flatMap(score => score.points.map(point => point.signedPct));
  const low = Math.min(-tolerance, ...values), high = Math.max(tolerance, ...values);
  const padding = (high - low) * .04 || .1;
  const plot = makePlot(width, angles, [angles[0], angles.at(-1)],
    tickRange(low - padding, high + padding, 6), '%', 'Signed percentage errors in the scored range. The shaded band shows the current tolerance.');
  plot.backdrop.append(svg('rect', { x: plot.left, width: plot.right - plot.left, y: plot.y(tolerance),
    height: plot.y(-tolerance) - plot.y(tolerance), fill: '#deecd9' }));
  for (const bound of [-tolerance, tolerance]) {
    plot.backdrop.append(line(plot.left, plot.y(bound), plot.right, plot.y(bound), { stroke: '#63875a', 'stroke-dasharray': '3 4' }));
  }
  for (const score of scores) {
    modelLine(plot, score.id, score.points.map(p => [p.angle, p.signedPct]));
    for (const point of score.points) {
      plot.series.append(svg('circle', { cx: plot.x(point.angle), cy: plot.y(point.signedPct),
        r: point.angle === selected ? 4.1 : 2.5, fill: '#f9f9f3', stroke: pens[score.id].color, 'stroke-width': 1.6 }));
    }
  }
  selection(plot, angles, selected, onSelect);
  return plot.chart;
}

/** With rows === null no observation, error, or scored mark is rendered. */
export function renderFigures(container, { run, rows, scores, tolerance, selectedAngle, onSelectAngle }) {
  const board = element('div', 'hl-figure-board');
  const width = Math.min(920, Math.max(295, (container.clientWidth || 720) - 38));
  const control = rows?.length && typeof onSelectAngle === 'function'
    ? angleControl(rows, selectedAngle, onSelectAngle, container) : null;
  const periods = figureBox('Period by release angle', control);
  periods.append(legend(run.modelIds, Boolean(rows)),
    periodPlot(width, run, rows, selectedAngle, onSelectAngle),
    element('p', 'hl-chart-caption', rows
      ? 'Dots show reported periods. The shaded interval marks the seven scored angles.'
      : 'Predictions only. The shaded interval marks the seven reserved angles.'));
  board.append(periods);
  const allScores = rows && scores?.length ? scores : null;
  if (allScores) {
    const canZoom = allScores.some(s => s.id === 'constant') && allScores.some(s => s.id !== 'constant');
    const amplitudeOnly = canZoom && boardState.get(container) === 'amplitude';
    let zoom;
    if (canZoom) {
      zoom = element('button', 'hl-zoom', amplitudeOnly ? 'Show all models' : 'Isolate amplitude models');
      zoom.type = 'button';
      zoom.addEventListener('click', () => {
        boardState.set(container, amplitudeOnly ? 'all' : 'amplitude');
        renderFigures(container, { run, rows, scores, tolerance, selectedAngle, onSelectAngle });
        container.querySelector('.hl-zoom')?.focus({ preventScroll: true });
      });
    }
    const active = amplitudeOnly ? allScores.filter(score => score.id !== 'constant') : allScores;
    const errors = figureBox('Signed prediction error', zoom);
    errors.append(legend(active.map(s => s.id), false), residualPlot(width, active, tolerance, selectedAngle, onSelectAngle),
      element('p', 'hl-chart-caption', `Green band ±${tolerance}%. Positive values mean the model predicts a longer period than measured.`));
    board.append(errors);
  }
  container.replaceChildren(board);
}
