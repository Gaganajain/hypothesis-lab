import { mountDisplacement } from '../../profiles/engineering.mjs';
import { deck, dial, enclosure, grid, group, horizontalCylinder, label, paint, panel,
  segments, snap, trace, tube, writeTrace } from './engineering-bench.mjs';

const unitsPerMm = 0.067;
const tracePoints = 481;

export function build(stage) {
  stage.view([1.8, 3.15, 8.3], [0, 1.13, 0]);
  deck(stage, 2.64);

  const left = -2.06, right = 2.23, zeroY = 1.99, chartZ = -0.925;
  const positionY = mm => zeroY + 0.43 * mm / 20;
  enclosure(stage, 0, 1.99, -1.04, 5.17, 1.5);
  for (const x of [-2.22, 2.22]) {
    stage.box(0.16, 1.17, 0.20, paint.base, x, 0.82, -1.08);
    stage.box(0.41, 0.07, 0.39, paint.brass, x, 0.27, -1.07);
  }
  grid(stage, left, right, positionY(-20), positionY(20), chartZ, 10, 4);
  stage.line([[left, zeroY, chartZ + 0.004], [right, zeroY, chartZ + 0.004]], '#688977');
  label(stage, 'DISPLACEMENT  /  mm', -1.42, 2.58, chartZ + 0.16, 0.146, paint.mint);
  label(stage, '2 Hz NATURAL', 1.59, 2.58, chartZ + 0.12, 0.14, paint.paper);
  for (const mm of [-20, 0, 20]) label(stage, String(mm), left - 0.18, positionY(mm), chartZ, 0.12, paint.paper);
  for (let n = 0; n <= 5; n++) {
    label(stage, n === 5 ? '5 cycles' : String(n), left + (right - left) * n / 5, 1.40, chartZ, 0.13, paint.paper);
  }
  const signal = trace(stage, tracePoints, paint.mint);
  const tip = stage.sphere(0.034, paint.paper, 0, 0, chartZ);
  const peakLights = Array.from({ length: 5 }, () => stage.sphere(0.054, paint.amber, 0, 0, chartZ));

  // Two guide shafts carry the moving mount. The spring and dashpot act in parallel.
  for (const z of [-0.07, 0.45]) {
    horizontalCylinder(stage, 0.043, 4.59, paint.steel, 0, 0.485, z);
    for (const x of [-2.22, 2.22]) {
      stage.box(0.19, 0.30, 0.22, paint.base, x, 0.39, z);
      horizontalCylinder(stage, 0.085, 0.21, paint.brass, x, 0.485, z);
    }
  }
  stage.box(0.18, 0.59, 0.80, paint.base, -2.22, 0.56, 0.19);
  stage.box(0.33, 0.055, 0.90, paint.steel, -2.22, 0.27, 0.19);
  const fixedX = -2.135, springY = 0.80, springZ = -0.025;
  const coils = 11, helix = [];
  for (let i = 0; i <= coils * 14; i++) {
    const u = i / (coils * 14), a = u * coils * 2 * Math.PI;
    helix.push([u, 0.13 * Math.sin(a), 0.13 * Math.cos(a)]);
  }
  const spring = tube(stage, helix, coils * 18, 0.022, paint.steel);
  spring.position.set(fixedX, springY, springZ);
  horizontalCylinder(stage, 0.15, 0.095, paint.brass, fixedX, springY, springZ);
  horizontalCylinder(stage, 0.13, 0.47, '#67877a', -1.95, 0.66, 0.43);
  horizontalCylinder(stage, 0.145, 0.08, paint.brass, -1.71, 0.66, 0.43);
  const piston = horizontalCylinder(stage, 0.045, 1, paint.steel, 0, 0.66, 0.43);

  const collarBack = panel(stage, 0.72, 0.63, 0.16, 0.07, paint.deck, -2.12, 0.64, 0.72);
  stage.box(0.16, 0.29, 0.28, paint.base, collarBack.position.x, 0.40, 0.59);
  const turnCollar = dial(stage, { x: -2.12, y: 0.69, z: 0.823, radius: 0.17, min: 0.01, max: 0.30,
    step: 0.01, key: 'damping' });
  label(stage, 'DAMPER  ζ', -2.12, 0.37, 0.86, 0.12);

  const slide = panel(stage, 0.71, 0.83, 0.20, 0.085, paint.brass, 0, 0.58, 0.21);
  slide.rotation.x = -Math.PI / 2;
  const ballast = panel(stage, 0.60, 0.58, 0.23, 0.07, paint.base, 0, 0.79, 0.17);
  ballast.rotation.x = -Math.PI / 2;
  const carriage = group(stage, slide, ballast,
    horizontalCylinder(stage, 0.15, 0.07, paint.brass, -0.35, springY, springZ),
    stage.box(0.20, 0.18, 0.22, paint.steel, -0.27, 0.69, 0.42),
    stage.rod([0, 0.77, 0.48], [0, 0.36, 0.94], 0.023, paint.orange),
    stage.sphere(0.047, paint.orange, 0, 0.36, 0.94));
  for (const z of [0.015, 0.33]) {
    carriage.add(stage.rod([0, 0.89, z], [0, 1.04, z], 0.047, paint.steel));
  }
  carriage.add(stage.rod([0, 1.04, -0.03], [0, 1.04, 0.38], 0.086, paint.brass));
  stage.grip(carriage, {
    drag(point) { stage.edit({ displacement: snap(point.x / unitsPerMm, 1, 20, 0.5) }); },
    end() { stage.run(); }, tap() { stage.run(); },
  });

  stage.box(3.38, 0.05, 0.24, paint.deck, 0, 0.278, 0.96);
  const ticks = [];
  for (let mm = -20; mm <= 20; mm++) {
    const x = unitsPerMm * mm;
    ticks.push([[x, 0.306, 0.85], [x, 0.306, mm % 5 === 0 ? 1.025 : 0.94]]);
    if (mm % 10 === 0) label(stage, mm > 0 ? '+' + mm : String(mm), x, 0.315, 1.115, 0.14);
  }
  segments(stage, ticks, paint.ink);
  label(stage, 'mm', 1.72, 0.32, 1.05, 0.14);
  let previousPeaks;
  return (p, _t, s) => {
    if (previousPeaks !== s.peaks) {
      previousPeaks = s.peaks;
      writeTrace(signal, tracePoints, i => {
        const u = i / (tracePoints - 1);
        return [left + (right - left) * u, positionY(mountDisplacement(p.displacement, p.damping, u * 5 * s.period)), chartZ + 0.014];
      });
      s.peaks.forEach((peak, i) => peakLights[i].position.set(left + (right - left) * (i + 1) / 5,
        positionY(peak.mm), chartZ + 0.022));
    }
    const u = s.time / (5 * s.period);
    signal.geometry.setDrawRange(0, 1 + Math.floor((tracePoints - 1) * u));
    tip.position.set(left + (right - left) * u, positionY(s.mm), chartZ + 0.019);
    peakLights.forEach((lamp, i) => { lamp.visible = i < s.observed; });
    carriage.position.x = s.mm * unitsPerMm;
    spring.scale.x = carriage.position.x - 0.35 - fixedX;
    const pistonEnd = carriage.position.x - 0.25, pistonStart = -1.73;
    piston.scale.y = pistonEnd - pistonStart;
    piston.position.x = (pistonEnd + pistonStart) / 2;
    turnCollar(p.damping);
  };
}
