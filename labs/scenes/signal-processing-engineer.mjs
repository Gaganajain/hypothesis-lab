import { deck, dial, enclosure, frontCylinder, grid, group, label, paint, panel,
  snap, trace, tube, writeTrace } from './engineering-bench.mjs';

const tracePoints = 1201;

export function build(stage) {
  const { THREE } = stage;
  stage.view([1.22, 2.48, 8.5], [0, 1.34, 0]);
  deck(stage, 2.40);
  const screenZ = -0.40;
  panel(stage, 5.37, 2.23, 0.52, 0.16, paint.base, 0, 1.78, -0.78);
  enclosure(stage, 0, 1.78, -0.51, 5.34, 2.21);
  for (const x of [-2.1, 2.1]) {
    stage.box(0.28, 0.58, 0.47, paint.base, x, 0.50, -0.70);
    stage.box(0.47, 0.07, 0.71, paint.brass, x, 0.28, -0.62);
  }
  const left = -1.77, right = 2.29, width = right - left;
  const toneY = 2.35, sampleY = 1.83, amplitude = 0.181;
  const spectrumBase = 0.95, spectrumHeight = 0.43;
  grid(stage, left, right, toneY - amplitude, toneY + amplitude, screenZ, 8, 2);
  grid(stage, left, right, sampleY - amplitude, sampleY + amplitude, screenZ, 8, 2);
  grid(stage, left, right, spectrumBase, spectrumBase + spectrumHeight, screenZ, 8, 2);
  label(stage, 'TONE', -2.18, toneY + 0.055, screenZ, 0.15, paint.mint);
  label(stage, '±1 V', -2.18, toneY - 0.11, screenZ, 0.125, paint.paper);
  label(stage, 'SAMPLES', -2.18, sampleY + 0.055, screenZ, 0.142, paint.amber);
  label(stage, '±1 V', -2.18, sampleY - 0.11, screenZ, 0.125, paint.paper);
  label(stage, 'DFT', -2.18, 1.23, screenZ, 0.15, paint.mint);
  label(stage, '0–1 V', -2.18, 1.055, screenZ, 0.12, paint.paper);
  label(stage, '0 s', left + 0.02, 2.68, screenZ, 0.13, paint.paper);
  label(stage, '0.5 s', (left + right) / 2, 2.68, screenZ, 0.13, paint.paper);
  label(stage, '1 s', right, 2.68, screenZ, 0.13, paint.paper);
  label(stage, '0 Hz', left + 0.09, 0.82, screenZ, 0.115, paint.paper);
  const limits = [32, 64].map(hz => label(stage, hz + ' Hz', right - 0.06, 0.82, screenZ, 0.129, paint.paper));

  const wave = trace(stage, tracePoints, paint.mint);
  const sampleMaterial = new THREE.MeshStandardMaterial({ color: paint.amber, roughness: 0.48, emissive: '#593b17' });
  const dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 1), sampleMaterial, 128);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.025),
    new THREE.MeshStandardMaterial({ color: paint.mint, emissive: '#254937' }), 65);
  const matrix = new THREE.Matrix4();
  dots.frustumCulled = bars.frustumCulled = false;
  stage.root.add(dots, bars);
  const stemGeometry = new THREE.BufferGeometry();
  const stems = new THREE.BufferAttribute(new Float32Array(128 * 6), 3);
  stemGeometry.setAttribute('position', stems);
  const stemLines = new THREE.LineSegments(stemGeometry, new THREE.LineBasicMaterial({ color: '#a98c53' }));
  stemLines.frustumCulled = false;
  stage.root.add(stemLines);

  const cursor = group(stage,
    stage.box(0.018, spectrumHeight + 0.11, 0.018, paint.amber, 0, spectrumBase + spectrumHeight / 2, screenZ + 0.044),
    stage.box(0.129, 0.061, 0.049, paint.brass, 0, spectrumBase - 0.017, screenZ + 0.059),
    frontCylinder(stage, 0.049, 0.045, paint.orange, 0, spectrumBase - 0.025, screenZ + 0.10));
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.07, spectrumHeight + 0.20),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  hit.position.set((left + right) / 2, spectrumBase + spectrumHeight / 2, screenZ + 0.025);
  stage.root.add(hit);
  function inspect(point, p) {
    const hz = snap((point.x - left) / width * p.clock / 2, 0, p.clock / 2, 1);
    if (hz !== p.cursor) stage.edit({ cursor: hz });
  }
  stage.grip(cursor, { drag: inspect, tap: inspect });
  stage.grip(hit, { drag: inspect, tap: inspect });

  // The lower, ivory control chassis is physically separate from the display.
  panel(stage, 5.19, 0.63, 0.66, 0.095, paint.deck, 0, 0.57, 0.28);
  panel(stage, 5.09, 0.55, 0.052, 0.060, '#dbdbca', 0, 0.575, 0.636);
  for (const x of [-0.70, 0.93]) stage.box(0.014, 0.35, 0.012, paint.steel, x, 0.57, 0.672);
  const turnGenerator = dial(stage, { x: -1.38, y: 0.60, z: 0.686, radius: 0.155,
    min: 4, max: 60, step: 1, tapStep: 1, key: 'tone' });
  label(stage, 'GENERATOR', -2.09, 0.62, 0.68, 0.142);
  label(stage, 'Hz', -2.09, 0.46, 0.68, 0.13);
  const clockX = 0.17;
  frontCylinder(stage, 0.125, 0.065, paint.brass, clockX, 0.55, 0.70);
  const toggle = group(stage, stage.rod([0, 0, 0], [0, 0.196, 0.14], 0.032, paint.steel),
    stage.sphere(0.087, paint.dark, 0, 0.196, 0.14));
  toggle.position.set(clockX, 0.55, 0.735);
  stage.grip(toggle, {
    tap(_point, p) { stage.edit({ clock: p.clock === 64 ? 128 : 64 }); },
    drag(point) { stage.edit({ clock: point.x < clockX ? 64 : 128 }); },
  });
  label(stage, '64', clockX - 0.30, 0.63, 0.695, 0.13);
  label(stage, '128', clockX + 0.34, 0.63, 0.695, 0.13);
  label(stage, 'CLOCK  /  samples/s', clockX, 0.36, 0.69, 0.126);
  const trigger = group(stage,
    frontCylinder(stage, 0.151, 0.064, paint.brass, 1.34, 0.57, 0.72),
    frontCylinder(stage, 0.119, 0.079, paint.orange, 1.34, 0.57, 0.778));
  stage.grip(trigger, { tap() { stage.run(); } });
  label(stage, 'CAPTURE', 1.98, 0.59, 0.685, 0.153);
  for (const x of [-2.32, -0.88]) frontCylinder(stage, 0.060, 0.091, paint.brass, x, 0.391, 0.70);
  tube(stage, [[-2.32, 0.39, 0.76], [-2.30, 0.32, 0.96], [-1.83, 0.275, 1.04],
    [-1.13, 0.28, 1.01], [-0.89, 0.34, 0.90], [-0.88, 0.39, 0.76]], 36, 0.027, paint.dark);

  const sweep = stage.line([[0, sampleY - 0.21, screenZ + 0.019], [0, toneY + 0.21, screenZ + 0.019]], '#bcc8a4');
  let previousTone, previousClock;
  return (p, _t, s) => {
    if (p.tone !== previousTone || p.clock !== previousClock) {
      previousTone = p.tone;
      previousClock = p.clock;
      writeTrace(wave, tracePoints, i => {
        const time = i / (tracePoints - 1);
        return [left + time * width, toneY + amplitude * Math.cos(2 * Math.PI * p.tone * time), screenZ + 0.016];
      });
      s.samples.forEach((voltage, i) => {
        const x = left + width * i / p.clock, y = sampleY + amplitude * voltage;
        dots.setMatrixAt(i, matrix.makeTranslation(x, y, screenZ + 0.032));
        stems.setXYZ(i * 2, x, sampleY, screenZ + 0.013);
        stems.setXYZ(i * 2 + 1, x, y, screenZ + 0.013);
      });
      s.spectrum.bins.forEach(({ hz, amplitude: amplitudeV }, i) => {
        const height = Math.max(0.006, amplitudeV * spectrumHeight);
        matrix.makeScale(width / (p.clock / 2) * 0.58, height, 1);
        matrix.setPosition(left + width * hz / (p.clock / 2), spectrumBase + height / 2, screenZ + 0.033);
        bars.setMatrixAt(i, matrix);
      });
      stems.needsUpdate = dots.instanceMatrix.needsUpdate = bars.instanceMatrix.needsUpdate = true;
    }
    dots.count = s.count;
    stemGeometry.setDrawRange(0, 2 * s.count);
    bars.count = s.complete ? s.spectrum.bins.length : 0;
    cursor.position.x = left + width * p.cursor / (p.clock / 2);
    toggle.rotation.z = p.clock === 64 ? 0.74 : -0.74;
    limits[0].visible = p.clock === 64;
    limits[1].visible = p.clock === 128;
    sweep.visible = s.count > 0 && !s.complete;
    sweep.position.x = left + s.recordTime * width;
    turnGenerator(p.tone);
  };
}
