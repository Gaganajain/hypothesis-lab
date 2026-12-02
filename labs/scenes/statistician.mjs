import { deck, dial, frontCylinder, group, label, paint, panel, segments } from './engineering-bench.mjs';
import { printedFaces, specimenRack } from './discrete-hardware.mjs';

const stationX = index => -0.74 + (index % 8) * 0.439;
const stationY = index => 1.935 - Math.floor(index / 8) * 0.362;
const meterLeft = -0.99, meterRight = 2.36;
const meterX = fraction => meterLeft + fraction * (meterRight - meterLeft);

export function build(stage) {
  const { THREE } = stage;
  stage.view([1.72, 3.10, 6.91], [0, 1.04, -0.03]);
  deck(stage, 2.78);
  for (const x of [-2.30, 2.30]) {
    stage.box(0.26, 0.43, 0.66, paint.base, x, 0.43, -0.60);
    stage.rod([x, 0.29, -1.06], [x, 1.64, -0.56], 0.056, paint.steel);
  }
  panel(stage, 5.40, 1.97, 0.33, 0.15, paint.base, 0, 1.38, -0.48);
  panel(stage, 1.32, 1.76, 0.065, 0.085, paint.deck, -1.91, 1.38, -0.278);
  panel(stage, 3.75, 1.76, 0.065, 0.085, '#d7d6bf', 0.74, 1.38, -0.278);
  for (const x of [-2.48, -1.34, -1.04, 2.52]) {
    for (const y of [0.60, 2.15]) frontCylinder(stage, 0.029, 0.016, paint.brass, x, y, -0.233);
  }

  label(stage, 'EVENT PROBABILITY', -1.91, 1.97, -0.215, 0.117);
  const setProbability = dial(stage, { x: -1.91, y: 1.43, z: -0.196, radius: 0.241,
    key: 'probability', min: 0.01, max: 0.3, step: 0.01 });
  label(stage, '1%', -2.23, 1.102, -0.19, 0.10);
  label(stage, '30%', -1.61, 1.102, -0.19, 0.10);
  for (const [i, name] of ['CLEAR', 'EVENT'].entries()) {
    const x = -2.28 + i * 0.557;
    frontCylinder(stage, 0.046, 0.042, i ? '#db954b' : '#678f79', x, 0.785, -0.196);
    label(stage, name, x + 0.179, 0.786, -0.155, 0.082);
  }
  label(stage, 'TRIAL RACK', 0.74, 2.155, -0.196, 0.135);

  const rings = new THREE.CylinderGeometry(1, 1, 1, 30);
  const collars = specimenRack(stage, rings, 32, { metalness: 0.43 });
  const wells = specimenRack(stage, rings, 32);
  const bulbs = specimenRack(stage, new THREE.SphereGeometry(1, 20, 12), 32, { roughness: 0.27 });
  const stationNumbers = Array.from({ length: 32 }, (_, i) => i + 1);
  const indexPrint = printedFaces(stage, stationNumbers, 32);
  for (let index = 0; index < 32; index++) {
    indexPrint.put(index, index + 1, stationX(index), stationY(index) - 0.151, -0.231, 0.172, 0.086);
  }
  indexPrint.show(32);
  stage.grip(collars.object, {
    tap(point) {
      const col = THREE.MathUtils.clamp(Math.round((point.x - stationX(0)) / 0.439), 0, 7);
      const row = THREE.MathUtils.clamp(Math.round((stationY(0) - point.y) / 0.362), 0, 3);
      stage.edit({ batchSize: Math.max(2, row * 8 + col + 1) });
    },
  });

  const leverX = -1.93, leverY = 0.446, leverZ = 0.512;
  for (const dx of [-0.181, 0.181]) stage.box(0.095, 0.306, 0.31, paint.base, leverX + dx, 0.394, leverZ);
  const axle = stage.cylinder(0.101, 0.101, 0.54, paint.brass, leverX, leverY, leverZ);
  axle.rotation.z = Math.PI / 2;
  const arm = group(stage,
    stage.rod([0, 0, 0], [0, 0.61, 0.13], 0.043, paint.steel),
    stage.cylinder(0.071, 0.065, 0.11, paint.brass, 0, 0.563, 0.127),
    stage.sphere(0.148, paint.orange, 0, 0.66, 0.145));
  arm.position.set(leverX, leverY, leverZ);
  const rest = () => { arm.rotation.x = 0.16; };
  const sampleOne = () => { rest(); stage.step(); };
  rest();
  stage.grip(arm, {
    tap: sampleOne,
    drag(point) { arm.rotation.x = THREE.MathUtils.clamp((1.17 - point.y) * 1.8, 0.16, 1.34); },
    end: sampleOne,
    cancel: rest,
  });
  label(stage, 'ONE BATCH', leverX, 0.296, 1.135, 0.105);

  const meter = panel(stage, 3.86, 0.62, 0.076, 0.09, paint.base, 0.68, 0.301, 0.68);
  meter.rotation.x = -Math.PI / 2;
  stage.rod([meterLeft, 0.368, 0.63], [meterRight, 0.368, 0.63], 0.023, paint.steel);
  const marks = [];
  for (let unit = 0; unit <= 20; unit++) {
    const x = meterX(unit / 20);
    marks.push([[x, 0.342, 0.71], [x, 0.342, unit % 5 === 0 ? 0.838 : 0.769]]);
  }
  segments(stage, marks, paint.paper);
  for (const fraction of [0, 0.5, 1]) label(stage, String(fraction), meterX(fraction), 0.39, 0.926, 0.08, paint.paper);
  label(stage, 'ZERO-EVENT FRACTION', 0.68, 0.284, 1.19, 0.105);
  const observed = stage.box(0.061, 0.143, 0.188, paint.orange, 0, 0.415, 0.72);
  const exact = stage.box(0.042, 0.128, 0.171, paint.brass, 0, 0.412, 0.53);

  let previous, previousBatch;
  return (p, _time, sample) => {
    if (previous === p && previousBatch === sample.completed) return;
    previous = p;
    previousBatch = sample.completed;
    setProbability(p.probability);
    for (let index = 0; index < 32; index++) {
      const active = index < p.batchSize;
      const x = stationX(index), y = stationY(index);
      collars.put(index, x, y, -0.207, 0.122, 0.062, 0.122, active ? '#ab8a56' : '#abae99', Math.PI / 2);
      wells.put(index, x, y, -0.169, 0.093, 0.026, 0.093, active ? '#253b32' : '#798575', Math.PI / 2);
      if (index < sample.last.length) {
        bulbs.put(index, x, y, -0.142, 0.079, 0.079, 0.078, sample.last[index] ? '#eb9b45' : '#749880');
      }
    }
    collars.show(32);
    wells.show(32);
    bulbs.show(sample.last.length);
    exact.position.x = meterX(sample.exact);
    observed.visible = sample.fraction !== null;
    if (observed.visible) observed.position.x = meterX(sample.fraction);
  };
}
