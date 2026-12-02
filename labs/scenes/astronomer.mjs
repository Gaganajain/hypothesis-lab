import { baseplate, calibratedDial, clamp, group, hoop, paint, radians, segments, snap } from './physical-hardware.mjs';

const minAU = 0.3, maxAU = 32;
const logSpan = Math.log(maxAU / minAU);
const tableRadius = au => 0.40 + 1.04 * Math.log(au / minAU) / logSpan;
const railAU = r => minAU * Math.exp(clamp((r - 0.40) / 1.04, 0, 1) * logSpan);

// Five etched seven-segment digits show up to 256.00 model years on the chronometer.
function buildClock(stage, x, y, z) {
  const clock = group(stage, stage.root, x, y, z);
  clock.add(stage.box(1.56, 0.67, 0.19, paint.forest));
  clock.add(stage.box(1.44, 0.50, 0.04, paint.brass, 0, 0, 0.11));
  clock.add(stage.box(1.37, 0.43, 0.035, '#172d2c', 0, 0, 0.14));
  clock.add(stage.label('ORBIT CLOCK  /  yr', 0, 0.45, 0.06, { size: 0.15, color: paint.ink }));
  const patterns = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const bars = [
    ['a', 0, 0.13, true], ['b', 0.073, 0.065, false], ['c', 0.073, -0.065, false],
    ['d', 0, -0.13, true], ['e', -0.073, -0.065, false], ['f', -0.073, 0.065, false], ['g', 0, 0, true],
  ];
  const cells = [];
  for (let i = 0; i < 5; i++) {
    const offset = (i - 2) * 0.225 + (i > 2 ? 0.055 : -0.025);
    const cell = [];
    for (const [character, dx, dy, horizontal] of bars) {
      const mesh = stage.box(horizontal ? 0.118 : 0.025, horizontal ? 0.025 : 0.107, 0.012, '#ffd184', offset + dx, dy, 0.166);
      mesh.material.emissive.set('#c07831');
      mesh.material.emissiveIntensity = 0.65;
      clock.add(mesh);
      cell.push([character, mesh]);
    }
    cells.push(cell);
  }
  clock.add(stage.sphere(0.021, '#ffcc72', 0.118, -0.13, 0.168));
  let previous;
  return years => {
    const reading = years.toFixed(2).replace('.', '').padStart(5);
    if (reading === previous) return;
    previous = reading;
    cells.forEach((cell, i) => {
      const active = patterns[Number.parseInt(reading[i], 10)] ?? '';
      for (const [character, mesh] of cell) mesh.visible = active.includes(character);
    });
  };
}

export function build(stage) {
  const cx = -0.80;
  stage.view([2.05, 4.35, 6.60], [-0.03, 0.65, 0]);
  baseplate(stage, 5.42, 3.40);
  stage.cylinder(1.59, 1.64, 0.08, paint.brass, cx, 0.25, 0);
  stage.cylinder(1.57, 1.58, 0.065, '#315c53', cx, 0.32, 0);
  hoop(stage, stage.root, 1.535, 0.015, paint.brass, cx, 0.357, 0, true);
  const ticks = [];
  for (let d = 0; d < 360; d += 5) {
    const a = radians(d), inner = d % 30 === 0 ? 1.435 : 1.495;
    ticks.push([[cx + inner * Math.cos(a), 0.365, inner * Math.sin(a)], [cx + 1.526 * Math.cos(a), 0.365, 1.526 * Math.sin(a)]]);
  }
  for (const au of [0.3, 0.5, 1, 2, 4, 8, 16, 32]) {
    const r = tableRadius(au);
    const path = Array.from({ length: 97 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 48), 0.359, r * Math.sin(i * Math.PI / 48)]);
    stage.line(path, '#759283');
    ticks.push([[cx + r, 0.402, -0.05], [cx + r, 0.402, 0.075]]);
  }
  segments(stage, stage.root, ticks, paint.bright);
  stage.rod([cx + 0.17, 0.385, 0], [cx + 1.48, 0.385, 0], 0.027, paint.brass);
  for (const [au, z] of [[0.3, 0.21], [1, -0.15], [4, 0.21], [16, -0.15], [32, 0.21]]) {
    stage.label(String(au), cx + tableRadius(au), 0.402, z, { size: 0.096, color: paint.paper });
  }
  stage.label('LOG AU', cx + 0.93, 0.383, 0.46, { size: 0.115, color: paint.paper });
  stage.label('0°', cx + 1.66, 0.355, -0.01, { size: 0.14, color: paint.ink });

  const unitCircle = Array.from({ length: 129 }, (_, i) => [Math.cos(i * Math.PI / 64), 0, Math.sin(i * Math.PI / 64)]);
  const orbitPath = stage.line(unitCircle, '#d9e7b0');
  orbitPath.position.set(cx, 0.395, 0);
  stage.cylinder(0.23, 0.28, 0.08, paint.dark, cx, 0.425, 0);
  stage.cylinder(0.14, 0.21, 0.07, paint.brass, cx, 0.49, 0);
  const star = stage.sphere(0.214, '#e6ad52', cx, 0.712, 0);
  star.material.emissive.set('#c67f2f');
  star.material.emissiveIntensity = 0.34;
  const sunBelt = hoop(stage, stage.root, 0.214, 0.008, '#f9ca75', cx, 0.712, 0, true);

  const rotor = group(stage, stage.root, cx, 0, 0);
  const shaft = stage.box(1, 0.035, 0.073, paint.brass, 0, 0.451, 0);
  rotor.add(shaft);
  const carriage = group(stage, rotor);
  carriage.add(stage.cylinder(0.064, 0.094, 0.07, paint.dark, 0, 0.464, 0));
  carriage.add(stage.cylinder(0.026, 0.038, 0.155, paint.brass, 0, 0.563, 0));
  const planet = stage.sphere(0.125, '#69aabd', 0, 0.711, 0);
  carriage.add(planet);
  hoop(stage, carriage, 0.126, 0.007, '#c2dfd1', 0, 0.711, 0, true);
  const north = stage.rod([0, 0.60, 0], [0, 0.853, 0], 0.009, '#dce9d1');
  carriage.add(north);
  const gate = group(stage, stage.root);
  for (const z of [-0.18, 0.18]) {
    gate.add(stage.box(0.075, 0.035, 0.10, paint.brass, 0, 0.385, z));
    gate.add(stage.box(0.041, 0.185, 0.049, paint.dark, 0, 0.482, z));
  }
  const signal = stage.sphere(0.036, paint.orange, 0, 0.589, 0.18);
  signal.material = signal.material.clone();
  gate.add(signal);
  function movePlanet(world, p) {
    const radius = snap(railAU(world.x - cx), minAU, maxAU, 0.01);
    if (radius !== p.radius) stage.edit({ radius });
  }
  const planetControl = { drag: movePlanet, end: () => stage.run(), tap: () => stage.run() };
  stage.grip(planet, planetControl);
  stage.grip(north, planetControl);

  for (const x of [1.31, 2.12]) {
    stage.cylinder(0.095, 0.155, 0.095, paint.dark, x, 0.26, -0.28);
    stage.rod([x, 0.3, -0.28], [x, 1.39, -0.28], 0.045, paint.brass);
  }
  const readClock = buildClock(stage, 1.72, 1.28, -0.22);
  stage.box(1.26, 0.49, 0.53, paint.forest, 1.72, 0.475, 0.47);
  const readMass = calibratedDial(stage, { x: 1.72, y: 0.60, z: 0.74, radius: 0.295, key: 'mass', min: 0.5, max: 2, step: 0.05, title: 'STELLAR MASS  /  M☉' });
  return (p, t, s) => {
    const r = tableRadius(p.radius);
    rotor.rotation.y = s.phase;
    shaft.scale.x = r;
    shaft.position.x = r / 2;
    carriage.position.x = r;
    gate.position.x = cx + r;
    orbitPath.scale.set(r, 1, r);
    star.scale.setScalar(Math.cbrt(p.mass));
    sunBelt.scale.setScalar(Math.cbrt(p.mass));
    signal.material.color.set(s.laps ? '#88cc86' : paint.orange);
    readClock(s.elapsedYears);
    readMass(p.mass);
  };
}
