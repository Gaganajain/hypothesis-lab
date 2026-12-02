// One draw call can carry every repeated specimen of the same shape.
export function specimenRack(stage, geometry, capacity, materialOptions = {}) {
  const { THREE, root } = stage;
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, metalness: 0.24, roughness: 0.46, ...materialOptions,
  });
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  let mesh;
  function allocate(count) {
    mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
  }
  allocate(capacity);
  return {
    get object() { return mesh; },
    reserve(count) {
      if (count <= capacity) return;
      root.remove(mesh);
      mesh.dispose();
      capacity = Math.max(count, capacity * 2);
      allocate(capacity);
    },
    put(index, x, y, z, sx, sy, sz, color, rx = 0) {
      transform.position.set(x, y, z);
      transform.rotation.set(rx, 0, 0);
      transform.scale.set(sx, sy, sz);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      mesh.setColorAt(index, tint.set(color));
    },
    show(count) {
      mesh.count = count;
      mesh.boundingSphere = null;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

// A single sheet of type supplies the markings on an entire key or coin rack.
// Labels lie on the part, so they follow it when keys retract or coins are lifted.
export function printedFaces(stage, words, capacity, { horizontal = false, color = '#213c32' } = {}) {
  const { THREE } = stage;
  const columns = Math.min(16, words.length);
  const rows = Math.ceil(words.length / columns);
  const cellW = 112, cellH = 68;
  const canvas = document.createElement('canvas');
  canvas.width = columns * cellW;
  canvas.height = rows * cellH;
  const pen = canvas.getContext('2d');
  pen.font = 'bold 47px monospace';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = color;
  const cells = new Map();
  for (const [index, word] of words.entries()) {
    const column = index % columns, row = Math.floor(index / columns);
    pen.fillText(String(word), (column + 0.5) * cellW, (row + 0.53) * cellH);
    cells.set(word, [column / columns, (column + 1) / columns, 1 - row / rows, 1 - (row + 1) / rows]);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array(capacity * 8), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('uv', uv);
  const indices = [];
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  mesh.frustumCulled = false;
  stage.root.add(mesh);
  return {
    put(index, word, x, y, z, width, height) {
      const i = index * 4;
      const left = x - width / 2, right = x + width / 2;
      if (horizontal) {
        pos.setXYZ(i, left, y, z - height / 2);
        pos.setXYZ(i + 1, left, y, z + height / 2);
        pos.setXYZ(i + 2, right, y, z + height / 2);
        pos.setXYZ(i + 3, right, y, z - height / 2);
      } else {
        pos.setXYZ(i, left, y + height / 2, z);
        pos.setXYZ(i + 1, left, y - height / 2, z);
        pos.setXYZ(i + 2, right, y - height / 2, z);
        pos.setXYZ(i + 3, right, y + height / 2, z);
      }
      const [u0, u1, v0, v1] = cells.get(word);
      uv.setXY(i, u0, v0);
      uv.setXY(i + 1, u0, v1);
      uv.setXY(i + 2, u1, v1);
      uv.setXY(i + 3, u1, v0);
    },
    show(count) {
      pos.needsUpdate = uv.needsUpdate = true;
      geometry.setDrawRange(0, count * 6);
    },
  };
}
