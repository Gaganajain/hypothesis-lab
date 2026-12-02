import { deck, frontCylinder, group, label, paint, panel, segments, snap } from './engineering-bench.mjs';
import { printedFaces, specimenRack } from './discrete-hardware.mjs';

const keys = Array.from({ length: 128 }, (_, i) => i);
const railLeft = -2.20, railRight = 1.55;
const sizeX = size => railLeft + (size - 2) / 126 * (railRight - railLeft);

function layout(size) {
  const columns = Math.min(16, size);
  const rows = Math.ceil(size / columns);
  const pitchX = Math.min(0.59, 4.80 / columns);
  const pitchY = Math.min(0.44, 1.47 / rows);
  const x0 = -(columns - 1) * pitchX / 2;
  const y0 = 1.37 + (rows - 1) * pitchY / 2;
  return {
    columns, rows, pitchX, pitchY, x0, y0,
    width: pitchX - 0.035, height: pitchY - 0.035,
    x: index => x0 + (index % columns) * pitchX,
    y: index => y0 - Math.floor(index / columns) * pitchY,
  };
}

export function build(stage) {
  const { THREE } = stage;
  stage.view([1.72, 2.91, 6.96], [0, 1.13, -0.03]);
  deck(stage, 2.56);
  for (const x of [-2.31, 2.31]) {
    stage.box(0.22, 0.41, 0.64, paint.base, x, 0.43, -0.61);
    stage.rod([x, 0.27, -0.97], [x, 1.54, -0.49], 0.063, paint.steel);
  }
  panel(stage, 5.38, 1.92, 0.24, 0.14, paint.base, 0, 1.37, -0.44);
  panel(stage, 5.27, 1.82, 0.035, 0.10, paint.brass, 0, 1.37, -0.300);
  panel(stage, 5.16, 1.72, 0.06, 0.082, '#455e50', 0, 1.37, -0.249);
  for (const x of [-2.57, 2.57]) {
    for (const y of [0.54, 2.20]) frontCylinder(stage, 0.038, 0.024, paint.steel, x, y, -0.212);
    stage.rod([x, 2.16, -0.41], [x, 2.53, -0.23], 0.081, paint.base);
    frontCylinder(stage, 0.11, 0.13, paint.brass, x, 2.48, -0.20);
  }
  for (const y of [2.43, 2.54]) stage.rod([-2.57, y, -0.14], [2.57, y, -0.14], 0.035, paint.steel);

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const sockets = specimenRack(stage, cube, 128);
  const caps = specimenRack(stage, cube, 128, { roughness: 0.34 });
  const numbers = printedFaces(stage, keys, 128);
  stage.grip(caps.object, {
    tap(point, p) {
      const rack = layout(p.size);
      const col = Math.round((point.x - rack.x0) / rack.pitchX);
      const row = Math.round((rack.y0 - point.y) / rack.pitchY);
      const key = row * rack.columns + col;
      if (col >= 0 && col < rack.columns && row >= 0 && row < rack.rows && key < p.size) stage.edit({ target: key });
    },
  });
  const carriage = group(stage,
    panel(stage, 0.47, 0.25, 0.22, 0.045, paint.base, 0, 0, 0),
    panel(stage, 0.397, 0.17, 0.038, 0.036, paint.brass, 0, 0, 0.126),
    frontCylinder(stage, 0.035, 0.036, paint.orange, -0.148, 0, 0.158),
    label(stage, 'PROBE', 0.035, 0.005, 0.154, 0.076, paint.ink));
  const stem = stage.cylinder(0.034, 0.034, 1, paint.steel, 0, 2.15, 0.105);
  const head = group(stage,
    stage.cylinder(0.092, 0.083, 0.125, paint.orange, 0, 0.067, 0),
    stage.cylinder(0.062, 0.008, 0.105, paint.brass, 0, -0.045, 0),
    stage.cylinder(0.101, 0.101, 0.035, paint.dark, 0, 0.118, 0));
  for (const part of [carriage, stem, head]) stage.grip(part, { tap: () => stage.step(), end: () => stage.step() });

  const rail = stage.box(railRight - railLeft + 0.24, 0.096, 0.33, paint.base, (railLeft + railRight) / 2, 0.328, 0.63);
  stage.rod([railLeft - 0.06, 0.43, 0.63], [railRight + 0.06, 0.43, 0.63], 0.034, paint.brass);
  const ticks = [];
  for (let pos = 0; pos <= 16; pos++) {
    const x = railLeft + pos / 16 * (railRight - railLeft);
    ticks.push([[x, 0.38, 0.716], [x, 0.38, pos % 4 === 0 ? 0.773 : 0.744]]);
  }
  segments(stage, ticks, paint.paper);
  for (const n of [2, 32, 64, 96, 128]) label(stage, String(n), sizeX(n), 0.285, 0.96, 0.085);
  label(stage, 'RACK SIZE', (railLeft + railRight) / 2, 0.27, 1.18, 0.11);
  const slider = group(stage, stage.box(0.17, 0.18, 0.34, paint.orange, 0, 0, 0),
    stage.box(0.037, 0.010, 0.21, paint.paper, 0, 0.097, 0));
  function slide(point) {
    const size = snap(2 + (point.x - railLeft) / (railRight - railLeft) * 126, 2, 128, 1);
    stage.edit({ size });
  }
  stage.grip(rail, { drag: slide, tap: slide });
  stage.grip(slider, { drag: slide, tap: (_point, p) => stage.edit({ size: p.size === 128 ? 2 : p.size + 1 }) });
  stage.cylinder(0.211, 0.242, 0.102, paint.dark, 2.20, 0.307, 0.54);
  const allButton = stage.cylinder(0.164, 0.196, 0.143, paint.brass, 2.20, 0.422, 0.54);
  stage.grip(allButton, { tap: () => stage.edit({ allTargets: true }) });
  label(stage, 'ALL TARGETS', 2.20, 0.281, 0.99, 0.107);

  let lastSize, lastTarget, lastProbes;
  return (p, _time, state) => {
    if (p.size === lastSize && p.target === lastTarget && state.probes === lastProbes) return;
    lastSize = p.size;
    lastTarget = p.target;
    lastProbes = state.probes;
    const rack = layout(p.size);
    for (let key = 0; key < p.size; key++) {
      const x = rack.x(key), y = rack.y(key);
      const active = key >= state.low && key <= state.high;
      const capZ = active ? -0.028 : -0.193;
      const color = key === p.target ? (state.found ? '#e6b65d' : '#e7a06e') :
        key === state.middle ? '#c19e6c' : active ? '#e2e7d2' : '#89a092';
      sockets.put(key, x, y, -0.213, rack.width + 0.026, rack.height + 0.025, 0.028, '#293f35');
      caps.put(key, x, y, capZ - 0.087, rack.width, rack.height, 0.174, color);
      numbers.put(key, key, x, y, capZ + 0.002, Math.min(rack.width * 0.89, rack.height * 1.79), rack.height * 0.79);
    }
    sockets.show(p.size);
    caps.show(p.size);
    numbers.show(p.size);
    slider.position.set(sizeX(p.size), 0.433, 0.63);
    const inspected = state.middle ?? Math.floor((p.size - 1) / 2);
    const x = rack.x(inspected);
    const y = rack.y(inspected) + rack.height / 2 + (state.probes ? 0.067 : 0.20);
    carriage.position.set(x, 2.485, -0.12);
    head.position.set(x, y, 0.102);
    const top = 2.38, bottom = y + 0.12;
    stem.scale.y = Math.max(0.01, top - bottom);
    stem.position.set(x, (top + bottom) / 2, 0.103);
  };
}
