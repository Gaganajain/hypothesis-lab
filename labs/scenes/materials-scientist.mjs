import { baseplate, calibratedDial, faceDisk, group, paint, radians, segments, snap } from './physical-hardware.mjs';

const cx = 0.06, cy = 0.91, cz = -0.02;
const gapScale = 1.03;

function angularRail(stage, parent, inner, outer, depth, color) {
  const THREE = stage.THREE;
  const shape = new THREE.Shape();
  shape.moveTo(inner, 0);
  shape.lineTo(outer, 0);
  shape.absarc(0, 0, outer, 0, Math.PI, false);
  shape.lineTo(-inner, 0);
  shape.absarc(0, 0, inner, Math.PI, 0, true);
  shape.closePath();
  const rail = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.008, bevelSegments: 1, curveSegments: 64 }),
    new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.33 }),
  );
  parent.add(rail);
  return rail;
}

function crystalPlane(stage, holder, atomGeometry, atomMaterial) {
  const THREE = stage.THREE;
  const layer = group(stage, holder);
  const sheet = stage.box(0.89, 0.017, 0.45, '#7daca8');
  sheet.material = sheet.material.clone();
  sheet.material.transparent = true;
  sheet.material.opacity = 0.48;
  sheet.material.depthWrite = false;
  layer.add(sheet);
  const grid = [];
  const atoms = new THREE.InstancedMesh(atomGeometry, atomMaterial, 15);
  const translation = new THREE.Matrix4();
  let i = 0;
  for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) {
    grid.push([[x, 0.014, -0.205], [x, 0.014, 0.205]]);
    for (const z of [-0.205, 0, 0.205]) atoms.setMatrixAt(i++, translation.makeTranslation(x, 0.012, z));
  }
  for (const z of [-0.205, 0, 0.205]) grid.push([[-0.42, 0.014, z], [0.42, 0.014, z]]);
  atoms.castShadow = true;
  layer.add(atoms);
  segments(stage, layer, grid, '#496e6c');
  return { layer, sheet, atoms };
}

export function build(stage) {
  const THREE = stage.THREE;
  stage.view([1.39, 2.23, 7.22], [-0.04, 1.30, 0]);
  baseplate(stage, 5.5, 2.08);
  const scale = group(stage, stage.root, cx, cy, cz - 0.32);
  angularRail(stage, scale, 1.49, 1.80, 0.09, paint.forest);
  const trim = angularRail(stage, scale, 1.751, 1.786, 0.026, paint.brass);
  trim.position.z = 0.098;
  const tickMarks = [];
  for (let d = 0; d <= 180; d += 2) {
    const a = radians(d), inner = d % 10 === 0 ? 1.596 : 1.678;
    tickMarks.push([[inner * Math.cos(a), inner * Math.sin(a), 0.109], [1.723 * Math.cos(a), 1.723 * Math.sin(a), 0.109]]);
  }
  segments(stage, scale, tickMarks, paint.paper);
  for (let d = 0; d <= 180; d += 30) {
    const a = radians(d);
    scale.add(stage.label(String(d) + '°', 1.555 * Math.cos(a), 1.555 * Math.sin(a) - (d % 180 === 0 ? 0.10 : 0), 0.133, { size: 0.115, color: paint.paper }));
  }
  stage.label('DETECTOR  2θ', cx, cy + 1.97, cz - 0.23, { size: 0.16, color: paint.ink });
  for (const x of [cx - 1.62, cx + 1.62]) {
    stage.box(0.255, 0.68, 0.22, paint.forest, x, cy - 0.34, cz - 0.31);
    stage.box(0.42, 0.058, 0.41, paint.brass, x, 0.255, cz - 0.31);
  }

  const cradle = group(stage, stage.root, cx, cy, cz);
  stage.cylinder(0.26, 0.40, 0.14, paint.forest, cx, 0.29, cz);
  stage.cylinder(0.17, 0.26, 0.09, paint.brass, cx, 0.40, cz);
  stage.box(0.21, 0.47, 0.25, paint.forest, cx, 0.64, cz - 0.09);
  faceDisk(stage, cradle, 0.32, 0.15, paint.brass, 0, 0, -0.14);
  faceDisk(stage, cradle, 0.27, 0.16, paint.dark, 0, 0, -0.05);
  faceDisk(stage, cradle, 0.105, 0.14, paint.brass, 0, 0, 0.06);

  const innerScale = [];
  const thetaScale = [];
  for (let d = 0; d <= 90; d += 2) {
    const a = radians(d);
    thetaScale.push([0.87 * Math.cos(a), 0.87 * Math.sin(a), 0.056]);
    const r = d % 10 === 0 ? 0.806 : 0.841;
    innerScale.push([[r * Math.cos(a), r * Math.sin(a), 0.058], [0.89 * Math.cos(a), 0.89 * Math.sin(a), 0.058]]);
  }
  cradle.add(stage.line(thetaScale, paint.brass));
  segments(stage, cradle, innerScale, paint.forest);
  cradle.add(stage.label('STAGE  θ', 0.63, 0.76, 0.075, { size: 0.119, color: paint.ink }));

  const crystal = group(stage, cradle);
  const atomGeometry = new THREE.SphereGeometry(0.037, 12, 8);
  const mint = new THREE.MeshStandardMaterial({ color: '#b3dfcf', roughness: 0.38, metalness: 0.2 });
  const teal = new THREE.MeshStandardMaterial({ color: '#4f938f', roughness: 0.38, metalness: 0.2 });
  const lower = crystalPlane(stage, crystal, atomGeometry, mint);
  crystalPlane(stage, crystal, atomGeometry, teal);
  const upper = crystalPlane(stage, crystal, atomGeometry, mint);
  const gripStem = stage.rod([0.23, 0, 0.19], [0.23, 0.035, 0.29], 0.028, paint.brass);
  upper.layer.add(gripStem);
  const tab = stage.box(0.195, 0.074, 0.14, paint.orange, 0.23, 0.036, 0.29);
  upper.layer.add(tab);
  const spacingGrip = offset => ({
    drag(world, p) {
      const theta = radians(p.angle);
      const normal = -(world.x - cx) * Math.sin(theta) + (world.y - cy) * Math.cos(theta);
      const spacing = snap((normal - offset) / gapScale, 0.10, 0.30, 0.001);
      if (spacing !== p.spacing) stage.edit({ spacing });
    },
    tap(world, p) { stage.edit({ spacing: p.spacing >= 0.30 ? 0.10 : snap(p.spacing + 0.01, 0.10, 0.30, 0.001) }); },
  });
  stage.grip(tab, spacingGrip(0.036));
  stage.grip(upper.sheet, spacingGrip(0));
  stage.grip(upper.atoms, spacingGrip(0.012));
  const lever = stage.rod([0.16, 0, 0.27], [0.75, 0, 0.27], 0.020, paint.brass);
  crystal.add(lever);
  const stageHandle = faceDisk(stage, crystal, 0.077, 0.10, paint.orange, 0.76, 0, 0.29);

  const detector = group(stage, cradle);
  detector.add(stage.rod([0.20, 0, -0.12], [1.53, 0, -0.12], 0.04, paint.forest));
  detector.add(stage.rod([0.27, -0.066, -0.10], [1.44, -0.066, -0.10], 0.012, paint.brass));
  detector.add(stage.box(0.25, 0.15, 0.26, paint.brass, 1.52, 0, -0.09));
  const detectorBody = stage.box(0.38, 0.244, 0.31, paint.forest, 1.54, 0, 0.074);
  detector.add(detectorBody);
  const detectorCap = stage.box(0.08, 0.266, 0.34, paint.brass, 1.725, 0, 0.074);
  detector.add(detectorCap);
  const aperture = stage.cylinder(0.106, 0.069, 0.15, paint.dark, 1.293, 0, 0.062);
  aperture.rotation.z = -Math.PI / 2;
  detector.add(aperture);
  const detectorLamp = stage.sphere(0.031, '#759087', 1.52, 0.14, 0.11);
  detector.add(detectorLamp);
  const liveBeam = stage.rod([0.015, 0, 0.048], [1.24, 0, 0.048], 0.016, '#60a980');
  detector.add(liveBeam);
  const peakMark = group(stage, cradle);
  peakMark.add(stage.rod([1.72, 0, -0.126], [1.83, 0, -0.126], 0.022, '#72c792'));
  peakMark.add(stage.sphere(0.040, '#72c792', 1.834, 0, -0.126));
  function turnStage(world, p, coupled, tap) {
    const degrees = Math.atan2(Math.max(0, world.y - cy), world.x - cx) * 180 / Math.PI;
    let angle = snap(degrees / (coupled ? 2 : 1), 0, 90, 0.1);
    if (tap && Math.abs(angle - p.angle) < 0.5) angle = p.angle >= 90 ? 0 : snap(p.angle + 1, 0, 90, 0.1);
    if (angle !== p.angle) stage.edit({ angle });
  }
  for (const [mesh, coupled] of [[stageHandle, false], [lever, false], [detectorBody, true], [detectorCap, true], [aperture, true]]) {
    stage.grip(mesh, { drag: (w, p) => turnStage(w, p, coupled, false), tap: (w, p) => turnStage(w, p, coupled, true) });
  }

  // A fixed source sets the scattering plane. The detector entrance always faces the crystal.
  stage.box(0.73, 0.43, 0.51, paint.forest, -2.10, cy, cz + 0.045);
  stage.box(0.084, 0.46, 0.54, paint.brass, -2.46, cy, cz + 0.045);
  for (let i = 0; i < 4; i++) stage.box(0.032, 0.49, 0.56, paint.dark, -2.34 + i * 0.10, cy, cz + 0.045);
  const sourceNose = stage.cylinder(0.058, 0.145, 0.22, paint.brass, -1.67, cy, cz + 0.048);
  sourceNose.rotation.z = -Math.PI / 2;
  stage.rod([-1.55, cy, cz + 0.048], [cx, cy, cz + 0.048], 0.015, '#d99d4a');
  stage.box(0.29, 0.48, 0.29, paint.forest, -2.09, 0.50, cz);
  stage.label('X-RAY SOURCE', -2.08, cy + 0.39, cz + 0.07, { size: 0.135, color: paint.ink });
  const incomingLower = stage.line([[0, 0, 0], [1, 0, 0]], '#dea54e');
  const outgoingLower = stage.line([[0, 0, 0], [1, 0, 0]], '#67aa85');
  cradle.add(incomingLower, outgoingLower);
  incomingLower.frustumCulled = outgoingLower.frustumCulled = false;
  function endpoints(line, x0, y0, x1, y1) {
    const positions = line.geometry.attributes.position;
    positions.setXYZ(0, x0, y0, 0.097);
    positions.setXYZ(1, x1, y1, 0.097);
    positions.needsUpdate = true;
  }

  stage.box(0.84, 0.43, 0.44, paint.dark, -2.06, 0.45, 0.42);
  const readWavelength = calibratedDial(stage, { x: -2.06, y: 0.48, z: 0.65, radius: 0.24, key: 'wavelength', min: 0.024, max: 0.32, step: 0.001, title: 'WAVELENGTH  /  nm' });
  stage.box(1.38, 0.285, 0.22, paint.dark, 1.62, 0.385, 0.50);
  const status = ['AT PEAK', 'OFF PEAK', 'NO REFLECTION'].map(text => stage.label(text, 1.64, 0.385, 0.635, { size: 0.133, color: paint.paper }));
  const indicator = stage.sphere(0.045, '#369366', 1.04, 0.39, 0.627);
  return (p, t, s) => {
    const theta = radians(p.angle), twoTheta = radians(s.detector), gap = p.spacing * gapScale;
    crystal.rotation.z = theta;
    upper.layer.position.y = gap;
    lower.layer.position.y = -gap;
    detector.rotation.z = twoTheta;
    peakMark.visible = s.peak !== null;
    if (s.peak !== null) peakMark.rotation.z = radians(2 * s.peak);
    const x = gap * Math.sin(theta), y = -gap * Math.cos(theta);
    endpoints(incomingLower, x - 0.65, y, x, y);
    endpoints(outgoingLower, x, y, x + 0.62 * Math.cos(twoTheta), y + 0.62 * Math.sin(twoTheta));
    liveBeam.visible = outgoingLower.visible = s.aligned;
    status.forEach((label, i) => { label.visible = i === (s.peak === null ? 2 : s.aligned ? 0 : 1); });
    indicator.material.color.set(s.aligned ? '#48a77b' : s.peak === null ? paint.orange : paint.brass);
    detectorLamp.material.color.set(s.aligned ? '#6fca93' : '#647a70');
    readWavelength(p.wavelength);
  };
}
