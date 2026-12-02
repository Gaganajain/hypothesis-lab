import { arrow, baseplate, calibratedDial, clamp, group, hoop, paint, radians, segments, snap } from './physical-hardware.mjs';

// A low-contrast cartographic print on the model globe. Only its global albedo enters the balance.
function globePrint(THREE) {
  const continents = [
    [[-168,65],[-139,70],[-124,63],[-105,70],[-81,72],[-54,54],[-64,46],[-80,42],[-81,27],[-98,16],[-85,10],[-80,8],[-83,17],[-104,21],[-117,32],[-125,48],[-139,59],[-162,54]],
    [[-81,12],[-72,11],[-59,8],[-50,1],[-35,-6],[-39,-20],[-49,-29],[-58,-40],[-68,-55],[-75,-48],[-72,-34],[-81,-8]],
    [[-54,59],[-46,61],[-27,72],[-18,81],[-42,83],[-61,77]],
    [[-17,16],[-17,26],[-8,35],[11,37],[28,32],[34,28],[43,11],[52,12],[46,0],[40,-12],[33,-26],[21,-35],[15,-29],[10,-12],[8,4],[-5,5]],
    [[-10,36],[-9,44],[2,49],[6,54],[20,59],[7,63],[20,71],[32,70],[35,61],[59,68],[83,72],[111,75],[145,69],[177,62],[163,52],[140,51],[128,41],[122,31],[111,21],[106,8],[98,16],[93,24],[81,8],[72,19],[67,24],[55,25],[48,12],[37,13],[33,30],[24,38],[12,43],[3,40]],
    [[112,-22],[114,-32],[126,-35],[136,-35],[151,-37],[153,-26],[145,-15],[137,-12],[130,-14],[120,-19]],
    [[46,-13],[50,-15],[48,-26],[44,-23]], [[-8,50],[1,51],[-3,59],[-7,57]],
  ];
  function inside(x, y, polygon) {
    let land = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [a, b] = polygon[i], [c, d] = polygon[j];
      if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) land = !land;
    }
    return land;
  }
  const width = 384, height = 192;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const lat = (y + 0.5) * 180 / height - 90;
    for (let x = 0; x < width; x++) {
      const lon = (x + 0.5) * 360 / width - 180;
      const land = lat < -71 + 3 * Math.sin(radians(lon * 3)) || continents.some(shape => inside(lon, lat, shape));
      pixels.set(land ? [192, 205, 157, 255] : [111, 170, 177, 255], 4 * (x + y * width));
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function fluxMeters(stage) {
  const panel = group(stage, stage.root, 1.91, 1.18, -0.15);
  panel.add(stage.box(1.32, 1.66, 0.17, paint.forest));
  panel.add(stage.box(1.22, 1.53, 0.03, paint.brass, 0, 0, 0.095));
  panel.add(stage.box(1.15, 1.46, 0.025, '#274440', 0, 0, 0.12));
  panel.add(stage.label('GLOBAL MEAN', 0, 0.60, 0.155, { size: 0.138, color: paint.paper }));
  panel.add(stage.label('W/m²', 0.04, -0.59, 0.155, { size: 0.116, color: paint.paper }));
  const y0 = -0.32, span = 0.79;
  const marks = [];
  for (let value = 0; value <= 400; value += 50) {
    const y = y0 + span * value / 450;
    marks.push([[-0.45, y, 0.162], [-0.34, y, 0.162]]);
    if (value % 200 === 0) panel.add(stage.label(String(value), -0.445, y + 0.036, 0.175, { size: 0.072, color: paint.paper }));
  }
  segments(stage, panel, marks, paint.steel);
  const gauges = [];
  [['In', '#e5aa46'], ['Refl.', '#82bed0'], ['Abs.', '#ca7450']].forEach(([label, fill], i) => {
    const x = -0.21 + i * 0.31;
    panel.add(stage.box(0.147, span + 0.026, 0.028, paint.brass, x, y0 + span / 2, 0.157));
    panel.add(stage.box(0.115, span, 0.031, '#172f30', x, y0 + span / 2, 0.177));
    const indicator = stage.box(0.092, 1, 0.023, fill, x, 0, 0.201);
    panel.add(indicator);
    panel.add(stage.label(label, x, -0.45, 0.20, { size: 0.104, color: paint.paper }));
    gauges.push(indicator);
  });
  return values => gauges.forEach((bar, i) => {
    bar.scale.y = values[i] * span / 450;
    bar.position.y = y0 + bar.scale.y / 2;
  });
}

export function build(stage) {
  const THREE = stage.THREE;
  stage.view([1.78, 2.91, 6.92], [0, 1.04, 0]);
  baseplate(stage, 5.52, 2.25);
  const cy = 1.44, cx = 0.08, cz = 0.01, radius = 0.636;
  stage.cylinder(0.30, 0.405, 0.12, paint.forest, cx, 0.27, cz);
  stage.cylinder(0.18, 0.29, 0.09, paint.brass, cx, 0.36, cz);
  stage.cylinder(0.075, 0.145, 0.48, paint.forest, cx, 0.62, cz);
  stage.cylinder(0.10, 0.09, 0.10, paint.brass, cx, 0.86, cz);
  const globe = stage.sphere(radius, '#bad4c8', cx, cy, cz);
  globe.material = globe.material.clone();
  globe.material.map = globePrint(THREE);
  globe.material.roughness = 0.73;
  globe.material.metalness = 0.06;
  globe.rotation.y = -1.3;
  const grid = [];
  function spherical(lat, lon) {
    const a = radians(lat), b = radians(lon), r = radius + 0.0025;
    return [cx + r * Math.cos(a) * Math.cos(b), cy + r * Math.sin(a), cz + r * Math.cos(a) * Math.sin(b)];
  }
  for (let lon = 0; lon < 360; lon += 30) {
    for (let lat = -90; lat < 90; lat += 6) grid.push([spherical(lat, lon), spherical(lat + 6, lon)]);
  }
  for (const lat of [-60, -30, 0, 30, 60]) {
    for (let lon = 0; lon < 360; lon += 6) grid.push([spherical(lat, lon), spherical(lat, lon + 6)]);
  }
  const graticule = segments(stage, stage.root, grid, '#557875');
  graticule.material.transparent = true;
  graticule.material.opacity = 0.42;
  stage.cylinder(0.054, 0.038, 0.12, paint.brass, cx, cy + radius + 0.045, cz);

  const ringRadius = 0.754, ringY = cy - 0.115;
  const ring = hoop(stage, stage.root, ringRadius, 0.047, paint.brass, cx, ringY, cz, true);
  hoop(stage, stage.root, ringRadius, 0.022, paint.dark, cx, ringY - 0.05, cz, true);
  const scale = [];
  for (let i = 0; i <= 45; i++) {
    const a = radians(-62 + 124 * i / 45), r = i % 5 === 0 ? 0.844 : 0.805;
    scale.push([[cx + 0.77 * Math.sin(a), ringY + 0.012, cz + 0.77 * Math.cos(a)], [cx + r * Math.sin(a), ringY + 0.012, cz + r * Math.cos(a)]]);
  }
  segments(stage, stage.root, scale, paint.dark);
  for (const [angle, value] of [[-62, '0.20'], [62, '0.65']]) {
    const a = radians(angle);
    stage.label(value, cx + 0.87 * Math.sin(a), ringY - 0.105, cz + 0.87 * Math.cos(a), { size: 0.106, color: paint.ink });
  }
  const thumb = group(stage);
  const lug = stage.cylinder(0.098, 0.078, 0.15, paint.orange, 0, 0.075, 0);
  thumb.add(lug);
  const lid = stage.cylinder(0.053, 0.065, 0.016, paint.brass, 0, 0.155, 0);
  thumb.add(lid);
  function turnRing(world, p, tapped) {
    const angle = Math.asin(clamp((world.x - cx) / ringRadius, -Math.sin(radians(62)), Math.sin(radians(62))));
    let albedo = snap(0.20 + ((angle / radians(62) + 1) / 2) * 0.45, 0.20, 0.65, 0.01);
    if (tapped && albedo === p.albedo) albedo = p.albedo >= 0.65 ? 0.2 : snap(albedo + 0.05, 0.20, 0.65, 0.01);
    if (albedo !== p.albedo) stage.edit({ albedo });
  }
  for (const target of [ring, lug, lid]) stage.grip(target, { drag: (w, p) => turnRing(w, p, false), tap: (w, p) => turnRing(w, p, true) });

  // The collimated lamp illuminates the projected disk. Geometric meters show S/4 after redistribution.
  const lamp = group(stage, stage.root, -1.92, cy, cz);
  function lampSection(x, front, back, depth, color) {
    const section = stage.cylinder(front, back, depth, color, x, 0, 0);
    section.rotation.z = -Math.PI / 2;
    lamp.add(section);
    return section;
  }
  lampSection(-0.17, 0.235, 0.215, 0.49, paint.forest);
  for (let i = 0; i < 6; i++) lampSection(-0.435 + i * 0.075, 0.267, 0.267, 0.036, i % 2 ? paint.dark : paint.forest);
  lampSection(0.175, 0.36, 0.218, 0.29, paint.forest);
  lampSection(0.333, 0.365, 0.365, 0.043, paint.brass);
  const lens = lampSection(0.363, 0.308, 0.312, 0.023, '#efbd70');
  lens.material.emissive.set('#efac47');
  for (const r of [0.085, 0.17, 0.245]) {
    const fresnel = hoop(stage, lamp, r, 0.009, '#e6a34c', 0.378, 0, 0);
    fresnel.rotation.y = Math.PI / 2;
  }
  stage.box(0.68, 0.19, 0.58, paint.forest, -1.93, 0.328, cz);
  stage.rod([-2.105, 0.40, cz], [-1.98, 1.20, cz], 0.057, paint.brass);
  stage.rod([-1.70, 0.40, cz], [-1.82, 1.20, cz], 0.057, paint.brass);
  const light = new THREE.PointLight('#ffe5ae', 2, 2.5, 2);
  light.position.set(-1.46, cy, cz);
  stage.root.add(light);
  const incident = [-0.18, 0, 0.18].map(dy => arrow(stage, stage.root, [-1.48, cy + dy, cz + 0.10], [-0.59, cy + dy, cz + 0.10], '#e4a043', 0.018));
  const reflected = [
    arrow(stage, stage.root, [-0.48, cy + 0.24, cz + 0.11], [-1.06, cy + 0.76, cz + 0.15], '#66acbd', 0.020),
    arrow(stage, stage.root, [-0.25, cy + 0.52, cz + 0.08], [-0.58, cy + 0.98, cz + 0.10], '#66acbd', 0.020),
  ];
  stage.label('REFLECTED', -1.00, cy + 0.91, cz + 0.11, { size: 0.111, color: '#346b72' });
  stage.box(0.83, 0.44, 0.51, paint.dark, -1.90, 0.48, 0.43);
  const readLamp = calibratedDial(stage, { x: -1.90, y: 0.52, z: 0.7, radius: 0.265, key: 'irradiance', min: 1000, max: 1700, step: 1, title: 'IRRADIANCE  /  W/m²' });
  for (const x of [1.52, 2.24]) stage.box(0.09, 0.34, 0.26, paint.brass, x, 0.33, -0.15);
  const readMeters = fluxMeters(stage);
  const darkShade = new THREE.Color('#93aaa9'), brightShade = new THREE.Color('#ffffff');
  return (p, t, s) => {
    const alpha = (p.albedo - 0.2) / 0.45;
    const angle = radians(-62 + 124 * alpha);
    thumb.position.set(cx + ringRadius * Math.sin(angle), ringY, cz + ringRadius * Math.cos(angle));
    globe.material.color.copy(darkShade).lerp(brightShade, alpha);
    light.intensity = 2.5 * p.irradiance / 1000;
    lens.material.emissiveIntensity = 0.6 + 1.1 * (p.irradiance - 1000) / 700;
    for (const ray of incident) ray.scale.x = ray.scale.z = Math.sqrt(p.irradiance / 1000);
    for (const ray of reflected) ray.scale.x = ray.scale.z = Math.sqrt(s.reflected / 65);
    readLamp(p.irradiance);
    readMeters([s.incoming, s.reflected, s.absorbed]);
  };
}
