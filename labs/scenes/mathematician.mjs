import { deck, frontCylinder, group, label, paint, panel, segments } from './engineering-bench.mjs';
import { printedFaces, specimenRack } from './discrete-hardware.mjs';

const centers = [-1.68, 0, 1.68];
const metals = ['#ba7857', '#b9c9bc', '#d5a755'];
const edges = ['#92563b', '#859c92', '#b0833c'];
const values = Array.from({ length: 20 }, (_, index) => index + 1);

function horizontalPanel(stage, w, d, thickness, radius, color, x, y, z) {
  const part = panel(stage, w, d, thickness, radius, color, x, y, z);
  part.rotation.x = -Math.PI / 2;
  return part;
}

export function build(stage) {
  const { THREE } = stage;
  stage.view([1.45, 3.95, 6.65], [0, 0.75, 0]);
  deck(stage, 2.98);
  panel(stage, 5.31, 0.82, 0.34, 0.12, paint.base, 0, 0.72, -0.95);
  panel(stage, 5.19, 0.73, 0.045, 0.09, '#406151', 0, 0.73, -0.762);
  horizontalPanel(stage, 5.33, 0.70, 0.085, 0.09, paint.brass, 0, 1.16, -0.96);

  const blank = new THREE.CylinderGeometry(1, 1, 1, 44);
  const magazine = specimenRack(stage, blank, 30, { metalness: 0.48, roughness: 0.36 });
  const heads = printedFaces(stage, values, 3);
  const handles = [];
  let loaded = [1, 5, 10];
  function printDenominations() {
    for (const [i, handle] of handles.entries()) {
      const { x, y, z } = handle.position;
      heads.put(i, loaded[i], x, y, z + 0.082, 0.47, 0.28);
    }
    heads.show(3);
  }
  for (let i = 0; i < centers.length; i++) {
    const x = centers[i], back = -0.99;
    stage.cylinder(0.35, 0.38, 0.12, paint.dark, x, 1.23, back);
    for (let level = 0; level < 10; level++) {
      magazine.put(i * 10 + level, x, 1.315 + level * 0.054, back, 0.277, 0.046, 0.277, metals[i]);
    }
    for (const [dx, dz] of [[-0.312, 0.06], [0.312, 0.06], [0, -0.31]]) {
      stage.rod([x + dx, 1.24, back + dz], [x + dx, 1.90, back + dz], 0.025, paint.steel);
    }
    stage.cylinder(0.349, 0.349, 0.085, paint.brass, x, 1.88, back);
    stage.cylinder(0.289, 0.289, 0.023, paint.dark, x, 1.933, back);
    stage.cylinder(0.251, 0.251, 0.024, metals[i], x, 1.947, back);
    frontCylinder(stage, 0.368, 0.065, paint.dark, x, 0.76, -0.708);
    frontCylinder(stage, 0.326, 0.035, paint.brass, x, 0.76, -0.66);
    const rim = frontCylinder(stage, 0.302, 0.095, edges[i], 0, 0, 0);
    const disc = frontCylinder(stage, 0.276, 0.028, metals[i], 0, 0, 0.054);
    const inset = frontCylinder(stage, 0.218, 0.012, metals[i], 0, 0, 0.073);
    const milling = [];
    for (let tick = 0; tick < 32; tick++) {
      const angle = tick * Math.PI / 16;
      milling.push([0.244, 0.263].map(r => [Math.cos(angle) * r, Math.sin(angle) * r, 0.070]));
    }
    const handle = group(stage, rim, disc, inset, segments(stage, milling, edges[i]));
    handle.position.set(x, 0.76, -0.587);
    handles.push(handle);
    function resetGrip() {
      handle.position.set(x, 0.76, -0.587);
      printDenominations();
    }
    function dispense(_point, p) {
      resetGrip();
      stage.edit({ tray: [...p.tray, [1, p.middle, p.largest][i]] });
    }
    stage.grip(handle, {
      tap: dispense,
      drag(point) {
        const travel = THREE.MathUtils.clamp((0.76 - point.y) / 0.72, 0, 1);
        handle.position.set(THREE.MathUtils.clamp(point.x, -2.47, 2.47),
          THREE.MathUtils.clamp(point.y + 0.14, 0.54, 1.64), -0.587 + travel * 0.99);
        printDenominations();
      },
      end: dispense,
      cancel: resetGrip,
    });
  }
  magazine.show(30);
  for (const [i, name] of ['YOUR TRAY', 'LARGEST FIRST', 'EXACT MINIMUM'].entries()) {
    const x = centers[i];
    horizontalPanel(stage, 1.59, 1.50, 0.07, 0.10, paint.brass, x, 0.291, 0.45);
    horizontalPanel(stage, 1.48, 1.39, 0.042, 0.075, i === 0 ? '#3e6554' : '#526959', x, 0.336, 0.45);
    for (const side of [-1, 1]) stage.box(0.052, 0.095, 1.35, paint.base, x + side * 0.761, 0.365, 0.45);
    stage.box(1.44, 0.097, 0.055, paint.base, x, 0.365, -0.272);
    panel(stage, 1.52, 0.188, 0.095, 0.035, i === 0 ? paint.copper : paint.base, x, 0.37, 1.205);
    label(stage, name, x, 0.399, 1.268, 0.13, paint.paper);
  }

  const coinBodies = specimenRack(stage, blank, 144, { metalness: 0.48, roughness: 0.38 });
  const coinFaces = specimenRack(stage, blank, 144, { metalness: 0.42 });
  const denominationPrint = printedFaces(stage, values, 18, { horizontal: true });
  let previous, previousIssued;
  return (p, _time, reading) => {
    if (previous === p && previousIssued === reading.greedy.length) return;
    previous = p;
    previousIssued = reading.greedy.length;
    loaded = [1, p.middle, p.largest];
    printDenominations();
    const trays = [reading.tray, reading.greedy, reading.exact];
    const count = trays.reduce((n, tray) => n + tray.length, 0);
    coinBodies.reserve(count);
    coinFaces.reserve(count);
    let coinIndex = 0, printIndex = 0;
    for (const [trayIndex, coins] of trays.entries()) {
      const layerHeight = Math.min(0.062, 0.67 / Math.max(1, Math.ceil(coins.length / 6)));
      for (const [index, coin] of coins.entries()) {
        const mint = loaded.indexOf(coin);
        const r = 0.173 + 0.011 * mint;
        const x = centers[trayIndex] + ((index % 3) - 1) * 0.438;
        const z = index % 6 < 3 ? 0.21 : 0.70;
        const y = 0.359 + (Math.floor(index / 6) + 0.5) * layerHeight;
        coinBodies.put(coinIndex, x, y, z, r, layerHeight * 0.92, r, edges[mint]);
        coinFaces.put(coinIndex++, x, y + layerHeight * 0.41, z, r * 0.88, layerHeight * 0.18, r * 0.88, metals[mint]);
        if (index + 6 >= coins.length) {
          denominationPrint.put(printIndex++, coin, x, y + layerHeight * 0.53 + 0.001, z, 0.28, 0.19);
        }
      }
    }
    coinBodies.show(coinIndex);
    coinFaces.show(coinIndex);
    denominationPrint.show(printIndex);
  };
}
