export const paint = {
  base: '#264d40', dark: '#243931', deck: '#e9e7d5', paper: '#fff4d8',
  steel: '#9daea6', brass: '#be9457', copper: '#b77349', orange: '#cb663e',
  screen: '#152e28', grid: '#3b5b4e', ink: '#253d32', mint: '#a1e0bc', amber: '#f2cb76',
};

export function group(stage, ...parts) {
  const assembly = new stage.THREE.Group();
  stage.root.add(assembly);
  assembly.add(...parts);
  return assembly;
}

const materials = new WeakMap();
function material(stage, color) {
  if (!materials.has(stage)) materials.set(stage, new Map());
  const cache = materials.get(stage);
  if (!cache.has(color)) {
    cache.set(color, new stage.THREE.MeshStandardMaterial({ color, roughness: 0.46, metalness: 0.22 }));
  }
  return cache.get(color);
}

function mesh(stage, geometry, color) {
  const object = new stage.THREE.Mesh(geometry, material(stage, color));
  object.castShadow = object.receiveShadow = true;
  stage.root.add(object);
  return object;
}

// Rounded enclosure stamped in the XY plane, with its front facing +Z.
export function panel(stage, w, h, d, radius, color, x, y, z) {
  const shape = new stage.THREE.Shape();
  const a = w / 2, b = h / 2, r = Math.min(radius, a, b);
  shape.moveTo(-a + r, -b);
  shape.lineTo(a - r, -b);
  shape.quadraticCurveTo(a, -b, a, -b + r);
  shape.lineTo(a, b - r);
  shape.quadraticCurveTo(a, b, a - r, b);
  shape.lineTo(-a + r, b);
  shape.quadraticCurveTo(-a, b, -a, b - r);
  shape.lineTo(-a, -b + r);
  shape.quadraticCurveTo(-a, -b, -a + r, -b);
  const geometry = new stage.THREE.ExtrudeGeometry(shape, {
    depth: d, bevelEnabled: false, curveSegments: 5,
  });
  geometry.translate(0, 0, -d / 2);
  const part = mesh(stage, geometry, color);
  part.position.set(x, y, z);
  return part;
}

export function horizontalCylinder(stage, radius, length, color, x, y, z) {
  const part = stage.cylinder(radius, radius, length, color, x, y, z);
  part.rotation.z = Math.PI / 2;
  return part;
}

export function frontCylinder(stage, radius, depth, color, x, y, z) {
  const part = stage.cylinder(radius, radius, depth, color, x, y, z);
  part.rotation.x = Math.PI / 2;
  return part;
}

export function label(stage, text, x, y, z, size = 0.15, color = paint.ink) {
  return stage.label(text, x, y, z, { size, color });
}

export function deck(stage, depth = 2.55) {
  const shoe = panel(stage, 5.65, depth - 0.035, 0.17, 0.16, paint.base, 0, 0.045, 0);
  const top = panel(stage, 5.72, depth, 0.12, 0.17, paint.deck, 0, 0.18, 0);
  shoe.rotation.x = top.rotation.x = -Math.PI / 2;
  for (const x of [-2.62, 2.62]) {
    for (const z of [-depth / 2 + 0.19, depth / 2 - 0.18]) {
      stage.cylinder(0.055, 0.055, 0.018, paint.brass, x, 0.248, z);
      const slot = stage.box(0.063, 0.004, 0.012, paint.dark, x, 0.259, z);
      slot.rotation.y = x * z;
    }
  }
}

export function enclosure(stage, x, y, z, w, h) {
  panel(stage, w, h, 0.25, 0.13, paint.base, x, y, z - 0.12);
  panel(stage, w - 0.11, h - 0.11, 0.055, 0.09, paint.steel, x, y, z + 0.015);
  panel(stage, w - 0.18, h - 0.18, 0.04, 0.07, paint.screen, x, y, z + 0.05);
}

export function segments(stage, pairs, color) {
  const geometry = new stage.THREE.BufferGeometry();
  geometry.setAttribute('position', new stage.THREE.Float32BufferAttribute(pairs.flat(2), 3));
  const lines = new stage.THREE.LineSegments(geometry, new stage.THREE.LineBasicMaterial({ color }));
  stage.root.add(lines);
  return lines;
}

export function grid(stage, left, right, bottom, top, z, columns, rows) {
  const marks = [];
  for (let i = 0; i <= columns; i++) {
    const x = left + (right - left) * i / columns;
    marks.push([[x, bottom, z], [x, top, z]]);
  }
  for (let i = 0; i <= rows; i++) {
    const y = bottom + (top - bottom) * i / rows;
    marks.push([[left, y, z], [right, y, z]]);
  }
  return segments(stage, marks, paint.grid);
}

export function trace(stage, capacity, color) {
  const geometry = new stage.THREE.BufferGeometry();
  geometry.setAttribute('position', new stage.THREE.BufferAttribute(new Float32Array(3 * capacity), 3));
  const line = new stage.THREE.Line(geometry, new stage.THREE.LineBasicMaterial({ color }));
  line.frustumCulled = false;
  stage.root.add(line);
  return line;
}

export function writeTrace(line, count, point) {
  const positions = line.geometry.attributes.position;
  for (let i = 0; i < count; i++) positions.setXYZ(i, ...point(i));
  positions.needsUpdate = true;
  line.geometry.setDrawRange(0, count);
}

export function tube(stage, points, segmentsCount, radius, color) {
  const curve = new stage.THREE.CatmullRomCurve3(points.map(p => new stage.THREE.Vector3(...p)));
  return mesh(stage, new stage.THREE.TubeGeometry(curve, segmentsCount, radius, 8, false), color);
}

export function snap(value, min, max, step) {
  const rounded = min + step * Math.round((value - min) / step);
  return Number(Math.max(min, Math.min(max, rounded)).toFixed(6));
}

export function dial(stage, { x, y, z, radius, min, max, step, key, tapStep = step }) {
  const sweep = Math.PI * 1.5;
  frontCylinder(stage, radius * 1.22, 0.045, paint.brass, x, y, z);
  const shell = frontCylinder(stage, radius, 0.12, paint.dark, 0, 0, 0.07);
  const cap = frontCylinder(stage, radius * 0.88, 0.055, paint.orange, 0, 0, 0.14);
  const indicator = stage.box(0.036, radius * 0.58, 0.016, paint.paper, 0, radius * 0.47, 0.175);
  const knob = group(stage, shell, cap, indicator);
  knob.position.set(x, y, z);
  const ticks = [];
  for (let i = 0; i <= 8; i++) {
    const a = sweep * (i / 8 - 0.5);
    const inner = radius * 1.35, outer = inner + (i % 2 ? 0.034 : 0.06);
    ticks.push([[x + inner * Math.sin(a), y + inner * Math.cos(a), z],
      [x + outer * Math.sin(a), y + outer * Math.cos(a), z]]);
  }
  segments(stage, ticks, paint.ink);
  stage.grip(knob, {
    drag(point) {
      const angle = Math.atan2(point.x - x, point.y - y);
      stage.edit({ [key]: snap(min + (angle / sweep + 0.5) * (max - min), min, max, step) });
    },
    tap(_point, p) {
      stage.edit({ [key]: p[key] >= max ? min : snap(p[key] + tapStep, min, max, step) });
    },
  });
  return value => { knob.rotation.z = -sweep * ((value - min) / (max - min) - 0.5); };
}
