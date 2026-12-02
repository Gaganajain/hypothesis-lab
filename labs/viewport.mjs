import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createViewport(container, handlers) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Interactive three-dimensional apparatus');
  canvas.style.touchAction = 'none';
  container.append(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8ecdf);
  scene.fog = new THREE.FogExp2(0xe8ecdf, .045);
  const camera = new THREE.PerspectiveCamera(34, 1, .035, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 2.5;
  controls.maxDistance = 25;
  controls.maxPolarAngle = Math.PI * .485;
  controls.rotateSpeed = .7;
  controls.zoomSpeed = .8;

  scene.add(new THREE.HemisphereLight(0xfff9e6, 0x9bad92, 2.05));
  const light = new THREE.DirectionalLight(0xfff0cd, 3.1);
  light.position.set(-3, 8, 5);
  light.castShadow = true;
  light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera, {left:-6,right:6,top:8,bottom:-5,near:.1,far:24});
  light.shadow.normalBias = .012;
  light.shadow.bias = -.0002;
  scene.add(light);
  const rim = new THREE.DirectionalLight(0xe7f6ff, 1.4);
  rim.position.set(4,4,-4);
  scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160,160), new THREE.MeshStandardMaterial({color:0xd8dece, roughness:.98}));
  ground.rotation.x = -Math.PI/2;
  ground.position.y = -.085;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(50,100,0xa6b4a0,0xb7c3ad);
  grid.material.transparent = true;
  grid.material.opacity = .38;
  grid.position.y = -.08;
  scene.add(grid);

  const root = new THREE.Group();
  scene.add(root);
  const geometries = new Map(), materials = new Map();
  const grips = new Map();
  let drag = null, dead = false, lastView;
  const ray = new THREE.Raycaster(), screen = new THREE.Vector2();
  function draw() { if (!dead && container.clientWidth && container.clientHeight) renderer.render(scene,camera); }
  function mesh(kind, dimensions, geometry, color, x=0,y=0,z=0) {
    const key = kind + dimensions.join(',');
    if (!geometries.has(key)) geometries.set(key,geometry());
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.48,metalness:.21}));
    const object = new THREE.Mesh(geometries.get(key),materials.get(color));
    object.position.set(x,y,z);
    object.castShadow = object.receiveShadow = true;
    root.add(object);
    return object;
  }
  function view(position,target) {
    lastView = [position,target];
    camera.position.fromArray(position);
    controls.target.fromArray(target);
    controls.update();
  }
  function label(text,x,y,z,{size=.15,color='#243b32'}={}) {
    const textureCanvas = document.createElement('canvas');
    const ctx = textureCanvas.getContext('2d');
    ctx.font = '600 54px Arial';
    textureCanvas.width = Math.ceil(ctx.measureText(text).width)+18;
    textureCanvas.height = 72;
    ctx.font = '600 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text,textureCanvas.width/2,37);
    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthWrite:false}));
    sprite.position.set(x,y,z);
    sprite.scale.set(size*textureCanvas.width/72,size,1);
    root.add(sprite);
    return sprite;
  }
  const stage = {
    THREE, root, view, label, edit:handlers.edit, run:handlers.run, step:handlers.step,
    box(w,h,d,c,x,y,z) { return mesh('box',[w,h,d],()=>new THREE.BoxGeometry(w,h,d),c,x,y,z); },
    sphere(r,c,x,y,z) { return mesh('sphere',[r],()=>new THREE.SphereGeometry(r,28,20),c,x,y,z); },
    cylinder(a,b,h,c,x,y,z) { return mesh('cylinder',[a,b,h],()=>new THREE.CylinderGeometry(a,b,h,36),c,x,y,z); },
    rod(a,b,r,c) {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
      const rod = stage.cylinder(r,r,delta.length(),c);
      rod.position.copy(start.add(end).multiplyScalar(.5));
      if (delta.lengthSq()) rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
      return rod;
    },
    line(points,color) {
      const geometry = new THREE.BufferGeometry().setFromPoints(points.map(v=>new THREE.Vector3(...v)));
      const line = new THREE.Line(geometry,new THREE.LineBasicMaterial({color}));
      root.add(line);
      return line;
    },
    grip(object,events) { grips.set(object,events); }
  };
  view([4.8,3.3,7.8],[0,1,0]);
  controls.addEventListener('change',draw);
  const resize = new ResizeObserver(()=>{
    const {width,height} = container.getBoundingClientRect();
    if (dead || !width || !height) return;
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(17)) * Math.max(1,1.55/camera.aspect)));
    camera.updateProjectionMatrix();
    draw();
  });
  resize.observe(container);
  function aim(event) {
    const rect=canvas.getBoundingClientRect();
    screen.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(screen,camera);
  }
  function pick(event) {
    aim(event);
    for (const hit of ray.intersectObjects([...grips.keys()],true)) {
      let node=hit.object, visible=true, owner;
      while(node) { visible &&= node.visible; if (!owner && grips.has(node)) owner=node; node=node.parent; }
      if (owner && visible && owner.parent) return {hit, object:owner, events:grips.get(owner)};
    }
  }
  function down(event) {
    if (event.button!==0 || !event.isPrimary || drag) return;
    const target = pick(event);
    if (!target) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const {events,hit} = target;
    drag = {events,id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,point:hit.point.clone(),
      plane:new THREE.Plane(new THREE.Vector3(0,0,1),-hit.point.z)};
    controls.enabled=false;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor='grabbing';
  }
  function move(event) {
    if (!drag) {
      if (event.buttons===0 && event.pointerType==='mouse') canvas.style.cursor=pick(event)?'grab':'move';
      return;
    }
    if (event.pointerId!==drag.id) return;
    event.stopImmediatePropagation();
    if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3) return;
    drag.moved=true;
    aim(event);
    if (ray.ray.intersectPlane(drag.plane,drag.point)) {
      drag.events.drag?.(drag.point,handlers.params());
      draw();
    }
  }
  function finish(event) {
    if (!drag || drag.id!==event.pointerId) return;
    event.stopImmediatePropagation();
    const active=drag;
    drag=null;
    controls.enabled=true;
    if(canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.style.cursor='grab';
    if(event.type==='pointerup') (active.moved?active.events.end:active.events.tap)?.(active.point,handlers.params());
    else active.events.cancel?.(active.point,handlers.params());
    draw();
  }
  const listeners={pointerdown:down,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish};
  for(const [name,listener] of Object.entries(listeners)) canvas.addEventListener(name,listener,true);
  function contextLost(event) {
    event.preventDefault();
    if (!dead) handlers.lost();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  return {stage,draw,resetView(){if(lastView)view(...lastView);draw();},dispose(){
    dead=true;
    resize.disconnect();
    controls.removeEventListener('change',draw);
    for(const [name,listener] of Object.entries(listeners)) canvas.removeEventListener(name,listener,true);
    if(drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    canvas.removeEventListener('webglcontextlost',contextLost);
    controls.dispose();
    const resources=new Set();
    scene.traverse(obj=>{
      if(obj.geometry) resources.add(obj.geometry);
      for(const mat of [].concat(obj.material??[])) {
        if(mat.map)resources.add(mat.map);
        resources.add(mat);
      }
    });
    for(const resource of resources)resource.dispose();
    light.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }};
}
