import { rcVoltage } from '../../profiles/engineering.mjs';
import { deck, enclosure, frontCylinder, grid, group, horizontalCylinder, label, paint, panel,
  segments, trace, tube, writeTrace } from './engineering-bench.mjs';

const sizes = [0.5, 1, 2];
const nextSize = value => sizes[(sizes.indexOf(value) + 1) % sizes.length];

function socket(stage, x, z, color) {
  stage.cylinder(0.091, 0.115, 0.079, color, x, 0.282, z);
  stage.cylinder(0.053, 0.065, 0.070, paint.brass, x, 0.352, z);
}

export function build(stage) {
  stage.view([1.55, 3.20, 8.05], [0, 1.02, 0]);
  deck(stage, 2.67);
  const screenZ = -0.95;
  enclosure(stage, -0.77, 1.70, -1.06, 3.62, 1.54);
  for (const x of [-2.19, 0.68, 1.87]) {
    stage.box(0.15, 0.82, 0.24, paint.base, x, 0.64, -1.075);
    stage.box(0.38, 0.075, 0.36, paint.brass, x, 0.28, -1.075);
  }
  const left = -2.14, right = 0.79, bottom = 1.27, top = 2.06;
  const chartX = relative => left + relative / 3 * (right - left);
  const chartY = v => bottom + v * (top - bottom);
  grid(stage, left, right, bottom, top, screenZ, 6, 4);
  label(stage, '1 V', left - 0.19, top, screenZ, 0.12, paint.paper);
  label(stage, '0', left - 0.17, bottom, screenZ, 0.12, paint.paper);
  for (let i = 0; i <= 3; i++) label(stage, i === 0 ? '0' : i + 'τ', chartX(i), 1.115, screenZ, 0.13, paint.paper);
  label(stage, 'IDEAL', -1.86, 2.26, screenZ, 0.155, paint.mint);
  label(stage, 'EULER', -0.71, 2.26, screenZ, 0.155, '#f6a47c');
  label(stage, 'HEUN', 0.34, 2.26, screenZ, 0.155, paint.amber);
  const ideal = trace(stage, 181, paint.mint);
  const euler = trace(stage, 31, '#ff9969');
  const heun = trace(stage, 31, paint.amber);
  const checkpointCursor = stage.line([[0, bottom, screenZ + 0.008], [0, top, screenZ + 0.008]], '#708878');
  const idealTip = stage.sphere(0.040, paint.mint, 0, 0, screenZ);
  const eulerTip = stage.sphere(0.039, paint.orange, 0, 0, screenZ);
  const heunTip = stage.sphere(0.035, paint.amber, 0, 0, screenZ);

  // Moving-coil meter is connected directly across the capacitor by two probe leads.
  const meterX = 1.86, pivotY = 1.18, meterZ = -0.80, arcRadius = 0.54;
  panel(stage, 1.47, 1.18, 0.29, 0.10, paint.base, meterX, 1.53, -1.00);
  panel(stage, 1.36, 1.06, 0.045, 0.07, paint.deck, meterX, 1.54, -0.83);
  label(stage, 'V   DC', meterX, 1.92, meterZ + 0.08, 0.16);
  const marks = [], arc = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40 - 0.5) * 2.04, sx = Math.sin(a), sy = Math.cos(a);
    arc.push([meterX + arcRadius * sx, pivotY + arcRadius * sy, meterZ]);
    if (i % 2 === 0) {
      const inner = arcRadius - (i % 10 === 0 ? 0.08 : 0.042);
      marks.push([[meterX + arcRadius * sx, pivotY + arcRadius * sy, meterZ],
        [meterX + inner * sx, pivotY + inner * sy, meterZ]]);
    }
  }
  stage.line(arc, paint.ink);
  segments(stage, marks, paint.ink);
  label(stage, '0', meterX - 0.48, 1.37, meterZ, 0.13);
  label(stage, '1', meterX + 0.48, 1.37, meterZ, 0.13);
  const needle = group(stage, stage.rod([0, 0, 0], [0, 0.51, 0], 0.013, paint.orange));
  needle.position.set(meterX, pivotY, meterZ + 0.024);
  frontCylinder(stage, 0.07, 0.04, paint.brass, meterX, pivotY, meterZ + 0.04);
  for (const [x, color] of [[1.62, paint.orange], [2.10, paint.dark]]) {
    frontCylinder(stage, 0.066, 0.065, color, x, 1.055, meterZ);
  }

  const lead = (points, color, r = 0.027) => tube(stage, points, Math.max(20, points.length * 6), r, color);
  const positive = '#b85c3e', common = '#384a41';
  panel(stage, 0.75, 0.59, 0.47, 0.06, paint.base, -2.11, 0.55, -0.08);
  panel(stage, 0.59, 0.245, 0.025, 0.025, paint.screen, -2.11, 0.62, 0.17);
  label(stage, '1.00 V', -2.11, 0.63, 0.205, 0.17, paint.mint);
  frontCylinder(stage, 0.062, 0.06, positive, -2.30, 0.39, 0.18);
  frontCylinder(stage, 0.062, 0.06, common, -1.93, 0.39, 0.18);
  lead([[-2.30, 0.39, 0.215], [-2.32, 0.31, 0.48], [-2.18, 0.27, 0.78], [-1.75, 0.31, 0.78]], positive);
  lead([[-1.93, 0.39, 0.215], [-1.72, 0.28, 0.19], [-1.59, 0.27, -0.32],
    [0.98, 0.27, -0.36], [1.35, 0.32, -0.08]], common);

  // Knife switch, axial resistor and radial electrolytic capacitor plug into binding posts.
  const switchZ = 0.78;
  stage.box(0.87, 0.09, 0.37, paint.base, -1.47, 0.29, switchZ);
  for (const x of [-1.75, -1.20]) {
    stage.box(0.13, 0.16, 0.16, paint.brass, x, 0.40, switchZ);
    frontCylinder(stage, 0.053, 0.18, paint.steel, x, 0.45, switchZ);
  }
  const blade = group(stage,
    stage.box(0.63, 0.059, 0.095, paint.copper, 0.29, 0, 0),
    stage.box(0.23, 0.105, 0.16, paint.orange, 0.52, 0.038, 0));
  blade.position.set(-1.75, 0.46, switchZ);
  label(stage, 'SWITCH', -1.47, 0.292, 1.08, 0.13);
  let closed = false;
  stage.grip(blade, { tap() { if (closed) stage.edit({}); else stage.run(); } });
  lead([[-1.20, 0.36, switchZ], [-1.00, 0.29, switchZ], [-0.73, 0.34, switchZ]], positive);

  const resX = -0.12, resY = 0.60, resZ = 0.75;
  const resistor = group(stage, horizontalCylinder(stage, 0.16, 0.59, '#d4b68c', resX, resY, resZ));
  for (const sign of [-1, 1]) {
    const shoulder = stage.cylinder(0.16, 0.085, 0.10, '#d4b68c', resX + sign * 0.33, resY, resZ);
    shoulder.rotation.z = sign * Math.PI / 2;
    resistor.add(shoulder);
    const terminal = resX + sign * 0.61;
    socket(stage, terminal, resZ, paint.base);
    resistor.add(lead([[resX + sign * 0.36, resY, resZ], [resX + sign * 0.52, resY, resZ],
      [terminal, 0.52, resZ], [terminal, 0.38, resZ]], paint.steel, 0.023));
  }
  const stripeColors = [['#467449', '#292b27', '#7b4b30'], ['#78452e', '#292b27', '#be4e38'],
    ['#b74932', '#292b27', '#be4e38']];
  const stripes = stripeColors.map(colors => {
    const set = group(stage, ...[...colors, paint.brass].map((color, i) =>
      horizontalCylinder(stage, 0.165, 0.052, color, resX + [-0.224, -0.129, -0.034, 0.20][i], resY, resZ)));
    resistor.add(set);
    return set;
  });
  stage.grip(resistor, { tap(_point, p) { stage.edit({ resistance: nextSize(p.resistance) }); } });
  const resistorLabels = sizes.map(value => label(stage, 'R   ' + value + ' kΩ', resX, 0.29, 1.13, 0.15));

  const capX = 1.11, capZ = 0.34;
  socket(stage, 0.88, 0.76, positive);
  socket(stage, 1.35, -0.08, common);
  lead([[0.49, 0.34, resZ], [0.68, 0.28, resZ], [0.88, 0.34, 0.76]], positive);
  stage.rod([0.88, 0.37, 0.76], [capX - 0.095, 0.43, capZ], 0.024, paint.steel);
  stage.rod([1.35, 0.37, -0.08], [capX + 0.095, 0.43, capZ], 0.024, paint.steel);
  const capacitor = group(stage,
    stage.cylinder(0.196, 0.196, 0.48, '#486957', 0, 0.25, 0),
    stage.cylinder(0.185, 0.188, 0.038, paint.steel, 0, 0.50, 0),
    stage.cylinder(0.20, 0.187, 0.032, paint.dark, 0, 0.025, 0),
    stage.box(0.065, 0.42, 0.014, paint.deck, 0.035, 0.25, 0.193),
    stage.box(0.22, 0.005, 0.014, paint.ink, 0, 0.522, 0),
    stage.box(0.014, 0.005, 0.22, paint.ink, 0, 0.522, 0));
  capacitor.position.set(capX, 0.425, capZ);
  stage.grip(capacitor, { tap(_point, p) { stage.edit({ capacitance: nextSize(p.capacitance) }); } });
  const capLabels = sizes.map(value => label(stage, 'C   ' + value + ' µF', capX, 0.29, 1.13, 0.15));

  lead([[1.62, 1.055, -0.75], [1.57, 0.71, -0.64], [1.46, 0.31, 0.42], [0.88, 0.385, 0.76]], positive, 0.022);
  lead([[2.10, 1.055, -0.75], [2.18, 0.73, -0.62], [1.86, 0.32, -0.21], [1.35, 0.385, -0.08]], common, 0.022);
  const reset = group(stage, stage.cylinder(0.18, 0.20, 0.09, paint.brass, 2.16, 0.30, 0.60),
    stage.cylinder(0.137, 0.15, 0.082, paint.orange, 2.16, 0.37, 0.60));
  stage.grip(reset, { tap() { stage.edit({}); } });
  label(stage, 'DISCHARGE', 2.16, 0.29, 0.97, 0.128);

  let lastTrace;
  return (p, _t, s, mode) => {
    if (lastTrace !== s.trace) {
      lastTrace = s.trace;
      writeTrace(ideal, 181, i => [chartX(i / 60), chartY(rcVoltage(i * s.tau / 60, s.tau)), screenZ + 0.015]);
      writeTrace(euler, s.trace.length, i => [chartX(s.trace[i].time / s.tau), chartY(s.trace[i].euler), screenZ + 0.026]);
      writeTrace(heun, s.trace.length, i => [chartX(s.trace[i].time / s.tau), chartY(s.trace[i].heun), screenZ + 0.035]);
    }
    closed = s.elapsedMs > 0 || mode === 'running';
    blade.rotation.z = closed ? 0 : 0.78;
    const relative = s.elapsedMs / s.tau;
    ideal.geometry.setDrawRange(0, 1 + Math.floor(relative * 60 + 1e-8));
    const steps = Math.floor(s.elapsedMs / s.stepMs + 1e-8);
    euler.geometry.setDrawRange(0, steps + 1);
    heun.geometry.setDrawRange(0, steps + 1);
    idealTip.position.set(chartX(relative), chartY(s.voltage), screenZ + 0.033);
    const checkX = chartX(s.checkpointMs / s.tau);
    eulerTip.position.set(checkX, chartY(s.euler), screenZ + 0.04);
    heunTip.position.set(checkX, chartY(s.heun), screenZ + 0.051);
    checkpointCursor.position.x = chartX(p.checkpoint);
    needle.rotation.z = -(s.voltage - 0.5) * 2.04;
    const rIndex = sizes.indexOf(p.resistance), cIndex = sizes.indexOf(p.capacitance);
    for (let i = 0; i < sizes.length; i++) {
      stripes[i].visible = resistorLabels[i].visible = i === rIndex;
      capLabels[i].visible = i === cIndex;
    }
    capacitor.scale.y = [0.78, 1, 1.23][cIndex];
  };
}
