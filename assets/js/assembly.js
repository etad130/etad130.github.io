// Interactive 3D assembly with working joints.
// Rebuilt from the part STLs using the hinge-hole positions measured from
// each mesh (all hinge holes are Ø5.2 mm; arm holes are 76.2 mm apart).
//
// Joint chain (Y up, mm):  base → Swivel (hub) → Lift (lower arm)
//                         → Elbow (upper arm) → Tilt (cradle)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshBVH } from 'three-mesh-bvh';
import { loadGeometry, buildPart, makeScene, makeRenderer, fit } from './viewer.js';

const D = THREE.MathUtils.degToRad;
const ACCENT = 0xd9782f;
const STEEL = 0x6b7480;

// Joint geometry measured from the STLs
const PIVOT_Y = 24.2;   // hub ear hole height above the table
const ARM = 76.2;       // hole-to-hole length of both arms
const TONGUE = 16.5;    // cradle hinge hole behind the cradle's center
const FORK = 7.11;      // half-width of the forks and hub ears

// Poses: swivel (°), lift = lean back from vertical (°),
// elbow = angle between the arms (°), tilt = cradle hinge (°)
const POSES = {
  open: { swivel: 0, lift: 20, elbow: 75, tilt: -5 },
  folded: { swivel: 0, lift: 84, elbow: 38, tilt: -84 }
};
const LIMITS = {
  swivel: [-180, 180], lift: [-60, 90], elbow: [0, 160], tilt: [-90, 90]
};

function init(box) {
  let renderer;
  try { renderer = makeRenderer(box); } catch (e) { return; } // no WebGL: keep the image

  const scene = makeScene();
  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 1, 5000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  renderer.domElement.style.touchAction = 'pan-y';
  controls.addEventListener('start', () => box.classList.add('touched'));

  // ----- Joint hierarchy -----
  const root = new THREE.Group();
  const swivel = new THREE.Group();
  const lift = new THREE.Group();
  const elbow = new THREE.Group();
  const tilt = new THREE.Group();
  lift.position.set(0, PIVOT_Y, 0);
  elbow.position.set(0, ARM, 0);       // top hole of the lower arm (lift frame)
  tilt.position.set(0, 0, ARM);        // far hole of the upper arm (elbow frame)
  root.add(swivel);
  swivel.add(lift);
  lift.add(elbow);
  elbow.add(tilt);
  scene.add(root);

  // Which parts light up when a joint is being adjusted
  const moving = { swivel: [], lift: [], elbow: [], tilt: [] };

  const M = (cols, pos) => new THREE.Matrix4().makeBasis(...cols).setPosition(pos);
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const NY = new THREE.Vector3(0, -1, 0);
  // Pin (already turned Y-up): lay its axis along the hinge (X), head outside the fork.
  const pinMatrix = () => new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(-FORK - 2.54, 0, 0);

  // m maps each part's STL coordinates into its joint's frame.
  // turn: 'z' turns a Z-up STL (from Bambu) upright first; null keeps raw axes.
  const parts = [
    { file: 'base', turn: null, parent: root, m: new THREE.Matrix4() },
    { file: 'hub', turn: 'z', parent: swivel, m: new THREE.Matrix4().setPosition(0, 15.88, 0.2), joint: 'swivel' },
    { file: 'pin', turn: 'z', parent: lift, m: pinMatrix(), color: STEEL },
    // Lower arm raw: long on X, hinge holes on Z → X runs up the arm, Z is the hinge axis
    { file: 'lower-arm', turn: null, parent: lift, m: M([Y, Z, X], new THREE.Vector3(0, ARM / 2, 0)), joint: 'lift' },
    { file: 'pin', turn: 'z', parent: elbow, m: pinMatrix(), color: STEEL },
    // Upper arm raw: long on X, hinge holes on Z → X runs forward, Z is the hinge axis
    { file: 'upper-arm', turn: null, parent: elbow, m: M([Z, NY, X], new THREE.Vector3(0, 0, ARM / 2)), joint: 'elbow' },
    { file: 'pin', turn: 'z', parent: tilt, m: pinMatrix(), color: STEEL },
    // Cradle raw: hinge hole on X, 16.5 mm behind its center
    { file: 'cradle', turn: null, parent: tilt, m: new THREE.Matrix4().setPosition(0, 0, TONGUE), joint: 'tilt' }
  ];

  const loads = parts.map((p) =>
    loadGeometry(`../assets/models/phone-stand/${p.file}.stl`).then((geo) => {
      const part = buildPart(geo, p.turn, { center: false, color: p.color });
      part.group.matrixAutoUpdate = false;
      part.group.matrix.copy(p.m);
      p.parent.add(part.group);
      if (p.joint) moving[p.joint].push(part.group);
      p.mesh = part.group.children[0];
      return part;
    })
  );

  // ----- Pose state + controls -----
  const state = { ...POSES.open };
  const inputs = {};
  const outputs = {};
  document.querySelectorAll('[data-joint]').forEach((row) => {
    const j = row.dataset.joint;
    const input = row.querySelector('input');
    const out = row.querySelector('output');
    inputs[j] = input;
    outputs[j] = out;
    input.min = LIMITS[j][0];
    input.max = LIMITS[j][1];
    input.value = state[j];
    input.addEventListener('input', () => { stopAnim(); tryApply({ [j]: +input.value }); });
    const on = () => highlight(j, true), off = () => highlight(j, false);
    row.addEventListener('pointerenter', on);
    row.addEventListener('pointerleave', off);
    input.addEventListener('focus', on);
    input.addEventListener('blur', off);
  });

  function pose() {
    swivel.rotation.y = D(state.swivel);
    lift.rotation.x = -D(state.lift);
    elbow.rotation.x = D(90 - state.elbow);
    tilt.rotation.x = D(state.tilt);
  }

  // ----- Collision detection -----
  // Each solid part (not the pins) gets a bounding-volume tree. A pose is
  // only accepted if no checked pair of parts overlaps, so nothing can clip.
  let pairs = [];
  const rel = new THREE.Matrix4();
  function hitPair() {
    if (!pairs.length) return null;
    root.updateMatrixWorld(true);
    for (const [a, b] of pairs) {
      rel.copy(a.mesh.matrixWorld).invert().multiply(b.mesh.matrixWorld);
      if (a.mesh.geometry.boundsTree.intersectsGeometry(b.mesh.geometry, rel)) return [a, b];
    }
    return null;
  }
  let flashT = 0;
  function flash(hit) {
    const hint = box.querySelector('.hint');
    hit.forEach((p) => p.mesh.material.color.setHex(0xc62828));
    if (hint) { hint.textContent = `Blocked: ${hit[0].label} would hit ${hit[1].label}`; box.classList.remove('touched'); }
    clearTimeout(flashT);
    flashT = setTimeout(() => {
      hit.forEach((p) => p.mesh.material.color.setHex(p.mesh.userData.base ?? p.color0));
      if (hint) hint.textContent = 'Drag to rotate · double-click to reset';
    }, 700);
  }
  // Move to a new pose; if it would make two parts overlap, stay put.
  function tryApply(next) {
    const prev = { ...state };
    Object.assign(state, next);
    pose();
    const hit = hitPair();
    if (hit) { Object.assign(state, prev); pose(); flash(hit); apply(); return false; }
    apply();
    return true;
  }

  function apply() {
    pose();
    for (const j in inputs) {
      inputs[j].value = Math.round(state[j]);
      outputs[j].textContent = `${Math.round(state[j])}°`;
    }
  }

  function highlight(j, on) {
    moving[j].forEach((g) => {
      const mesh = g.children[0];
      if (!mesh.userData.base) mesh.userData.base = mesh.material.color.getHex();
      mesh.material.color.setHex(on ? ACCENT : mesh.userData.base);
    });
  }

  // ----- Animations -----
  let anim = null;
  function stopAnim() { anim = null; box.classList.remove('playing'); setPlayLabel(); }

  function tweenTo(target, ms = 1400) {
    const from = { ...state };
    const t0 = performance.now();
    anim = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const next = {};
      for (const j in target) next[j] = from[j] + (target[j] - from[j]) * e;
      if (!tryApply(next) || k === 1) stopAnim();
    };
  }

  // Like the Inventor drive: swivel turns a full circle and the other
  // joints follow it, so every joint moves through its range.
  function drive() {
    const start = { ...state };
    const t0 = performance.now();
    const ms = 9000;
    box.classList.add('playing');
    anim = (now) => {
      const k = ((now - t0) % ms) / ms;
      const w = Math.sin(k * Math.PI * 2);
      const ok = tryApply({
        swivel: ((start.swivel + 360 * k + 180) % 360) - 180,
        lift: POSES.open.lift + 18 * w,
        elbow: POSES.open.elbow - 22 * w,
        tilt: POSES.open.tilt + 12 * Math.sin(k * Math.PI * 4)
      });
      if (!ok) stopAnim();
    };
  }

  const playBtn = document.querySelector('[data-asm="play"]');
  function setPlayLabel() { if (playBtn) playBtn.textContent = box.classList.contains('playing') ? 'Pause drive' : 'Play drive'; }
  playBtn?.addEventListener('click', () => {
    if (box.classList.contains('playing')) stopAnim();
    else { drive(); setPlayLabel(); }
  });
  document.querySelector('[data-asm="fold"]')?.addEventListener('click', () => { stopAnim(); tweenTo(POSES.folded); });
  document.querySelector('[data-asm="open"]')?.addEventListener('click', () => { stopAnim(); tweenTo(POSES.open); });

  // ----- Framing -----
  let center = new THREE.Vector3(), dist = 300;
  const VIEW = new THREE.Vector3(1, 0.62, 1.15).normalize();
  function frame() {
    apply();
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(root);
    const s = b.getBoundingSphere(new THREE.Sphere());
    center.copy(s.center);
    dist = (s.radius / Math.sin(D(camera.fov / 2))) * 0.8;
    camera.near = dist / 50;
    camera.far = dist * 50;
    camera.position.copy(VIEW).multiplyScalar(dist).add(center);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
  }

  Promise.all(loads).then(() => {
    fit(renderer, camera, box);
    frame();
    // Build collision trees, then check every pair of solid parts. A pair that
    // already touches in the starting pose is a designed contact (the hub
    // sitting in its pocket, a hinge fit), so it is left out of the checks.
    const names = { base: 'the base', hub: 'the swivel hub', 'lower-arm': 'the lower arm', 'upper-arm': 'the upper arm', cradle: 'the cradle' };
    const solids = parts.filter((p) => p.file !== 'pin');
    solids.forEach((p) => {
      p.label = names[p.file] || p.file;
      p.color0 = p.mesh.material.color.getHex();
      p.mesh.geometry.boundsTree = new MeshBVH(p.mesh.geometry);
    });
    const all = [];
    for (let i = 0; i < solids.length; i++) for (let k = i + 1; k < solids.length; k++) all.push([solids[i], solids[k]]);
    pose();
    root.updateMatrixWorld(true);
    pairs = all.filter(([a, b]) => {
      rel.copy(a.mesh.matrixWorld).invert().multiply(b.mesh.matrixWorld);
      return !a.mesh.geometry.boundsTree.intersectsGeometry(b.mesh.geometry, rel);
    });
    box.classList.add('ready');
    document.querySelectorAll('.asm-actions, .slider').forEach((el) => el.classList.add('live'));
  }).catch(() => {});

  new ResizeObserver(() => fit(renderer, camera, box)).observe(box);
  box.addEventListener('dblclick', () => { frame(); box.classList.remove('touched'); });

  const loop = (now) => {
    if (anim) anim(now);
    controls.update();
    renderer.render(scene, camera);
  };
  new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting ? loop : null);
  }, { rootMargin: '200px' }).observe(box);
}

const asmBox = document.querySelector('.assembly-viewer');
if (asmBox) init(asmBox);
