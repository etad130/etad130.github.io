// Interactive 3D part viewers.
// Each .viewer[data-model] shows its isometric PNG first, then swaps in a
// live three.js view of the STL when it scrolls near the screen.
// Cards: drag to rotate (sideways swipe on phones, so the page still scrolls).
// Expand button: full-size view with rotate, zoom and pan.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const INK = 0x1b2430;
export const BODY = 0xd9d5cd;
const ISO = new THREE.Vector3(1, 0.82, 1).normalize();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const loader = new STLLoader();
const geoCache = new Map();
export function loadGeometry(url) {
  if (!geoCache.has(url)) geoCache.set(url, loader.loadAsync(url));
  return geoCache.get(url);
}

// Mesh + crisp outline edges. Centered at the origin, Y up, unless
// center is false (the assembly places raw STL coordinates itself).
export function buildPart(source, up, { center = true, color = BODY } = {}) {
  const g = source.clone();
  if (up === 'z') g.rotateX(-Math.PI / 2);
  g.computeBoundingBox();
  if (center) {
    const c = new THREE.Vector3();
    g.boundingBox.getCenter(c);
    g.translate(-c.x, -c.y, -c.z);
    g.computeBoundingBox();
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();

  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color, roughness: 0.6, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  }));
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(g, 28),
    new THREE.LineBasicMaterial({ color: INK })
  );
  const group = new THREE.Group();
  group.add(mesh, edges);
  return { group, radius: g.boundingSphere.radius, box: g.boundingBox.clone() };
}

export function makeScene() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(2, 3, 1.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2cc, 0.6);
  rim.position.set(-2, 1, -2);
  scene.add(rim);
  return scene;
}

// Aim from the isometric direction and pull back until the part fills
// about 80% of the view at every angle it spins through (so long arms
// aren't tiny and nothing clips while it turns).
function frame(camera, controls, part, fill = 0.8) {
  const pos = part.group.children[0].geometry.attributes.position;
  const step = Math.max(1, Math.floor(pos.count / 600));
  const pts = [];
  for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  const yAxis = new THREE.Vector3(0, 1, 0);
  const place = (d, a) => {
    camera.position.copy(ISO).applyAxisAngle(yAxis, a).multiplyScalar(d);
    camera.lookAt(0, 0, 0);
    camera.near = d / 50;
    camera.far = d * 50;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  let dist = (part.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.1;
  for (let i = 0; i < 3; i++) {
    let m = 0;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      place(dist, a);
      for (const v of pts) {
        const q = v.clone().project(camera);
        m = Math.max(m, Math.abs(q.x), Math.abs(q.y));
      }
    }
    dist *= m / fill;
  }
  controls.target.set(0, 0, 0);
  place(dist, 0);
  controls.update();
}

export function makeRenderer(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.appendChild(renderer.domElement);
  return renderer;
}

export function fit(renderer, camera, box) {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ---------- Card viewers ----------
function initCard(box) {
  let renderer;
  try { renderer = makeRenderer(box); } catch (e) { return; } // no WebGL: keep the image

  const scene = makeScene();
  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 1, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 1.2;
  renderer.domElement.style.touchAction = 'pan-y'; // vertical swipes scroll the page
  controls.addEventListener('start', () => { controls.autoRotate = false; box.classList.add('touched'); });

  let part = null;
  loadGeometry(box.dataset.model).then((geo) => {
    part = buildPart(geo, box.dataset.up);
    scene.add(part.group);
    fit(renderer, camera, box);
    frame(camera, controls, part);
    box.classList.add('ready');
  }).catch(() => {});

  new ResizeObserver(() => { fit(renderer, camera, box); if (part && !box.classList.contains('touched')) frame(camera, controls, part); }).observe(box);

  const loop = () => { controls.update(); renderer.render(scene, camera); };
  new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting ? loop : null);
  }).observe(box);

  box.addEventListener('dblclick', () => {
    if (part) frame(camera, controls, part);
    controls.autoRotate = !reduceMotion;
    box.classList.remove('touched');
  });

  const btn = box.querySelector('.vbtn');
  if (btn) btn.addEventListener('click', (ev) => { ev.stopPropagation(); openDialog(box); });
}

// ---------- Full-size dialog ----------
let dlg;
function buildDialog() {
  dlg = document.createElement('dialog');
  dlg.className = 'vdialog';
  dlg.innerHTML =
    '<div class="vd-head"><h3 class="vd-title"></h3>' +
    '<div class="vd-actions"><button type="button" class="vd-reset">Reset view</button>' +
    '<button type="button" class="vd-close" aria-label="Close">✕</button></div></div>' +
    '<div class="vd-stage"></div>' +
    '<p class="vd-hint">Drag to rotate · scroll or pinch to zoom · right-drag or two fingers to pan</p>';
  document.body.appendChild(dlg);

  const stage = dlg.querySelector('.vd-stage');
  const renderer = makeRenderer(stage);
  const scene = makeScene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  dlg.state = { stage, renderer, scene, camera, controls, part: null, info: null };
  new ResizeObserver(() => fit(renderer, camera, stage)).observe(stage);

  dlg.querySelector('.vd-close').addEventListener('click', () => dlg.close());
  dlg.querySelector('.vd-reset').addEventListener('click', () => { if (dlg.state.info) frame(camera, controls, dlg.state.info, 0.7); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => renderer.setAnimationLoop(null));
}

function openDialog(box) {
  if (!dlg) {
    try { buildDialog(); } catch (e) { return; }
  }
  const s = dlg.state;
  dlg.querySelector('.vd-title').textContent = box.dataset.name || '';
  if (s.part) { s.scene.remove(s.part); s.part = null; }
  dlg.showModal();
  fit(s.renderer, s.camera, s.stage);
  loadGeometry(box.dataset.model).then((geo) => {
    const part = buildPart(geo, box.dataset.up);
    s.part = part.group;
    s.info = part;
    s.scene.add(part.group);
    fit(s.renderer, s.camera, s.stage);
    frame(s.camera, s.controls, part, 0.7);
  });
  s.renderer.setAnimationLoop(() => { s.controls.update(); s.renderer.render(s.scene, s.camera); });
}

// Start each card's viewer shortly before it scrolls into view.
const lazy = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) { lazy.unobserve(e.target); initCard(e.target); }
  });
}, { rootMargin: '300px' });
document.querySelectorAll('.viewer[data-model]').forEach((box) => lazy.observe(box));
