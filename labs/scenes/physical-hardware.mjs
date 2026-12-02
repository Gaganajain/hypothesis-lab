export const paint = {
  ivory: '#e8e5d4', paper: '#fff3cf', forest: '#28534b', dark: '#203e3a',
  ink: '#233d3a', brass: '#c69d60', bright: '#e8bc75', steel: '#8aa49c',
  orange: '#c45d36', copper: '#a56647', mint: '#99cfad', blue: '#70a9bc',
};

export const radians = degrees => degrees * Math.PI / 180;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function snap(value, min, max, step) {
  const ticks = Math.round((clamp(value, min, max) - min) / step);
  return Number(clamp(min + ticks * step, min, max).toFixed(6));
}

export function group(stage, parent = stage.root, x = 0, y = 0, z = 0) {
  const object = new stage.THREE.Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function hoop(stage, parent, radius, tube, color, x, y, z, horizontal = false) {
  const THREE = stage.THREE;
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 72),
    new THREE.MeshStandardMaterial({ color, metalness: 0.28, roughness: 0.5 }),
  );
  mesh.position.set(x, y, z);
  if (horizontal) mesh.rotation.x = -Math.PI / 2;
  parent.add(mesh);
  return mesh;
}

export function segments(stage, parent, pairs, color) {
  const THREE = stage.THREE;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pairs.flat(2), 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }));
  parent.add(lines);
  return lines;
}

function roundedPlate(stage, width, depth, height, color, bottom) {
  const THREE = stage.THREE;
  const a = width / 2, b = depth / 2, r = 0.16;
  const outline = new THREE.Shape();
  outline.moveTo(-a + r, -b);
  outline.lineTo(a - r, -b);
  outline.quadraticCurveTo(a, -b, a, -b + r);
  outline.lineTo(a, b - r);
  outline.quadraticCurveTo(a, b, a - r, b);
  outline.lineTo(-a + r, b);
  outline.quadraticCurveTo(-a, b, -a, b - r);
  outline.lineTo(-a, -b + r);
  outline.quadraticCurveTo(-a, -b, -a + r, -b);
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 5 }),
    new THREE.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0.15 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = bottom;
  mesh.receiveShadow = mesh.castShadow = true;
  stage.root.add(mesh);
}

export function baseplate(stage, width, depth, topColor = paint.ivory) {
  roundedPlate(stage, width - 0.08, depth - 0.08, 0.065, paint.ink, 0.015);
  roundedPlate(stage, width, depth, 0.075, paint.forest, 0.085);
  roundedPlate(stage, width - 0.045, depth - 0.045, 0.035, topColor, 0.166);
  const slots = [];
  for (const x of [-width / 2 + 0.17, width / 2 - 0.17]) {
    for (const z of [-depth / 2 + 0.17, depth / 2 - 0.17]) {
      stage.cylinder(0.045, 0.045, 0.012, paint.brass, x, 0.216, z);
      slots.push([[x - 0.022, 0.224, z - 0.012], [x + 0.022, 0.224, z + 0.012]]);
    }
  }
  segments(stage, stage.root, slots, paint.ink);
}

export function faceDisk(stage, parent, radius, depth, color, x, y, z) {
  const disk = stage.cylinder(radius, radius, depth, color, x, y, z);
  disk.rotation.x = Math.PI / 2;
  parent.add(disk);
  return disk;
}

// A vertical instrument dial. Both its tick marks and its picker use the same 270° sweep.
export function calibratedDial(stage, { x, y, z, radius: r, key, min, max, step, title, labelHeight = r + 0.22 }) {
  const dial = group(stage, stage.root, x, y, z);
  faceDisk(stage, dial, r * 1.13, 0.13, paint.dark, 0, 0, -0.045);
  const face = faceDisk(stage, dial, r, 0.06, paint.ivory, 0, 0, 0.045);
  hoop(stage, dial, r * 1.03, 0.025, paint.brass, 0, 0, 0.074);
  const zero = 5 * Math.PI / 4, sweep = 3 * Math.PI / 2;
  const marks = [];
  for (let i = 0; i <= 20; i++) {
    const a = zero - sweep * i / 20;
    const outer = r * 0.93, inner = r * (i % 5 ? 0.79 : 0.67);
    marks.push([[Math.cos(a) * inner, Math.sin(a) * inner, 0.081], [Math.cos(a) * outer, Math.sin(a) * outer, 0.081]]);
  }
  segments(stage, dial, marks, paint.ink);
  const pointer = group(stage, dial, 0, 0, 0.093);
  const stem = stage.rod([0, 0, 0], [r * 0.71, 0, 0], 0.023, paint.orange);
  pointer.add(stem);
  const knob = faceDisk(stage, dial, r * 0.40, 0.10, paint.forest, 0, 0, 0.13);
  hoop(stage, dial, r * 0.34, 0.015, paint.brass, 0, 0, 0.184);
  const cap = faceDisk(stage, dial, r * 0.15, 0.018, paint.brass, 0, 0, 0.193);
  dial.add(stage.label(title, 0, labelHeight, 0.17, { size: 0.14, color: paint.ink }));
  function adjust(world, p, tapped) {
    const dx = world.x - x, dy = world.y - y;
    let angle = Math.atan2(dy, dx);
    if (angle < -Math.PI / 4) angle += 2 * Math.PI;
    const fraction = angle > zero ? (dx < 0 ? 0 : 1) : (zero - angle) / sweep;
    let next = snap(min + fraction * (max - min), min, max, step);
    if (tapped && (Math.hypot(dx, dy) < r * 0.35 || next === p[key])) {
      next = p[key] >= max ? min : snap(p[key] + (max - min) / 10, min, max, step);
    }
    if (next !== p[key]) stage.edit({ [key]: next });
  }
  const controls = {
    drag: (world, p) => adjust(world, p, false),
    tap: (world, p) => adjust(world, p, true),
  };
  for (const mesh of [face, knob, cap, stem]) stage.grip(mesh, controls);
  return value => { pointer.rotation.z = zero - sweep * (value - min) / (max - min); };
}

export function arrow(stage, parent, start, end, color, radius = 0.023) {
  const THREE = stage.THREE;
  const delta = new THREE.Vector3(...end).sub(new THREE.Vector3(...start));
  const length = delta.length();
  const tip = Math.min(0.14, length * 0.28);
  const body = group(stage, parent, ...start);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  body.add(stage.cylinder(radius, radius, length - tip, color, 0, (length - tip) / 2, 0));
  body.add(stage.cylinder(0, radius * 2.8, tip, color, 0, length - tip / 2, 0));
  return body;
}
