// RAPTOR 3D viewer: the CAD from bisg_isaac (assembly "Setup") as one glTF node per part, with an exploded view.
// three.js is vendored under ./vendor so the page works with no CDN. Loaded lazily when the section nears the viewport.
import * as THREE from 'three';
import { OrbitControls } from './vendor/jsm/controls/OrbitControls.js';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { toCreasedNormals } from './vendor/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from './vendor/jsm/environments/RoomEnvironment.js';

// glTF axes: x right, y up, z back (so the ZED Mini at the front sits at -z). Offsets are metres at full explode.
// `radial` multiplies by the sign of the part's own x and z, so each leg moves away from the centre.
const GROUPS = [
  { id: 'top', name: 'Top plate', off: [0, 0.17, 0],
    test: n => n === 'Component2',
    note: 'Flat plate over the four ducts, about 353 × 295 mm and 3 mm thick. It carries the motor mounts.' },
  { id: 'walls', name: 'Side walls', off: [0, 0.09, 0], radial: [0.1, 0, 0],
    test: n => n === 'left' || n === 'right',
    note: 'Two hex-lattice walls, 40 mm tall, that hold the top plate above the bottom frame.' },
  { id: 'frame', name: 'Bottom frame and ducts', off: [0, 0, 0],
    test: n => n.includes('bottomframe'),
    note: 'The bottom plate with the four duct rings. Everything else hangs from or sits on it. Duct inner radius 68.6 mm.' },
  { id: 'legs', name: 'Legs', off: [0, -0.07, 0], radial: [0.07, 0, 0.07],
    test: n => /^tn__Part1_(f5|[234]_h7)$/.test(n) || n === 'tn__Part2_1_h7',
    note: 'Four U-shaped legs and a small tip piece. This CAD export carries the older 9.7 cm legs; the twin draws 14 cm legs over it.' },
  { id: 'mount', name: 'Mounting plate', off: [0, -0.045, 0],
    test: n => n.includes('MountingV3'),
    note: 'Long plate under the bottom frame that the electronics bolt to.' },
  { id: 'boards', name: 'Connectors and small parts', off: [0, -0.1, 0], spread: 3,
    test: n => /MUB04HA0|HHF14A0002SAN|ADMI2E|^FIT_|^DZ$|^LED\d|^DY_|DIANYUAN|^M3X6|^MANIFOLD_SOLID/.test(n),
    note: 'USB and board connectors, a pin header row, LEDs, a power module and M3 screws, from the vendors’ CAD models.' },
  { id: 'compute', name: 'Jetson Orin NX', off: [0, -0.17, 0], spread: 5,
    test: n => /ORIN_NX|P3636|^HXB_|^WAIK_/.test(n),
    note: 'The companion computer, as CAD envelopes: module, heat sink and carrier. It hangs under the frame. Runs the ZED stack, MAVROS and the mission code.' },
  { id: 'zed', name: 'ZED Mini', off: [0, -0.03, -0.14],
    test: n => n.includes('ZEDMSTEP'),
    note: 'Stereo camera on the front, 125 mm wide with a 63 mm baseline. Gives visual-inertial odometry and depth over USB 3.' },
  { id: 'lw20', name: 'LW20/C rangefinder', off: [0, -0.04, 0.14],
    test: n => n.includes('LightwareLW20'),
    note: 'Lightware LW20/C, facing down at the rear. Height above the floor for the EKF.' },
  { id: 'flow', name: 'PMW3901 optical flow', off: [0, -0.1, 0.07],
    test: n => /^tn__Part[2-8]_f5$|^tn__Part1_1_h7$/.test(n) && n !== 'tn__Part2_1_h7',
    note: 'Holybro PMW3901 flow sensor under the frame, looking down. Horizontal velocity over a textured floor.' },
];

const $ = id => document.getElementById(id);
const root = $('model-viewer');
if (!root) throw new Error('no #model-viewer');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('mv-stage'), status = $('mv-status'), tip = $('mv-tip');

function fail(msg) { status.textContent = msg; status.hidden = false; }

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  fail('3D view needs WebGL, which this browser does not offer. The top-view drawing above shows the same layout.');
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', 'Interactive 3D model of the RAPTOR airframe. Drag to rotate. Use the explode slider to pull it apart.');
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xffffff, 1.3);
sun.position.set(0.6, 1.4, 0.9);
scene.add(sun);

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.enableZoom = false;            // wheel zoom would hijack page scroll; turned on after a click
controls.minDistance = 0.3;
controls.maxDistance = 1.8;
controls.autoRotate = !reduced;
controls.autoRotateSpeed = 1.0;
renderer.domElement.style.touchAction = 'pan-y';   // vertical swipes still scroll the page on phones

const TARGET = new THREE.Vector3(0, 0, 0);
const fit = t => 1 + 0.75 * t;                       // camera distance factor so the exploded drone still fits
let explode = 0, anim = null, visible = false, raf = 0, hoverGroup = null, selGroup = null;
const BASE_DIR = new THREE.Vector3(0.62, 0.42, 0.66).normalize();
camera.position.copy(TARGET).addScaledVector(BASE_DIR, 0.78);
controls.target.copy(TARGET);

const groups = GROUPS.map(g => ({ ...g, parts: [], meshes: [] }));
const meshes = [];

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 42 : 30;                  // a little wider on portrait screens
  camera.updateProjectionMatrix();
  invalidate();
}
new ResizeObserver(resize).observe(stage);

function applyExplode() {
  for (const g of groups) {
    const mean = g.parts.length ? g.parts.reduce((s, p) => s + p.cy, 0) / g.parts.length : 0;
    for (const p of g.parts) {
      const o = g.off, r = g.radial || [0, 0, 0];
      const sx = Math.sign(p.cx) || 1, sz = Math.sign(p.cz) || 1;
      p.node.position.set(
        (o[0] + r[0] * sx) * explode,
        (o[1] + (g.spread ? (p.cy - mean) * g.spread : 0)) * explode,
        (o[2] + r[2] * sz) * explode,
      );
    }
  }
}

function setExplode(v, { keepView = false } = {}) {
  const prev = explode;
  explode = Math.min(1, Math.max(0, v));
  applyExplode();
  if (!keepView && prev !== explode) {               // keep the user's zoom, only rescale for the new extent
    const off = camera.position.clone().sub(controls.target).multiplyScalar(fit(explode) / fit(prev));
    controls.target.set(TARGET.x, TARGET.y + 0.01 * explode, TARGET.z);
    camera.position.copy(controls.target).add(off);
  }
  slider.value = String(Math.round(explode * 100));
  slider.setAttribute('aria-valuetext', `Exploded ${Math.round(explode * 100)} percent`);
  $('mv-pct').textContent = Math.round(explode * 100) + '%';
  toggle.textContent = explode > 0.5 ? 'Assemble' : 'Explode';
  invalidate();
}

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function tweenExplode(to) {
  if (reduced) return setExplode(to);
  anim = { from: explode, to, t0: performance.now(), dur: 950 };
  invalidate();
}

// ---- appearance of hover and selection --------------------------------------------------------
const accent = new THREE.Color();
function paint() {
  accent.set(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f766e');
  for (const g of groups) {
    const on = g === hoverGroup || g === selGroup;
    const dim = selGroup && g !== selGroup;
    for (const m of g.meshes) {
      const mat = m.material;
      mat.emissive.copy(accent);
      mat.emissiveIntensity = on ? 0.55 : 0;
      mat.transparent = !!dim;
      mat.opacity = dim ? 0.16 : 1;
      mat.depthWrite = !dim;
    }
  }
  document.querySelectorAll('#mv-list button').forEach(b => {
    const g = groups.find(x => x.id === b.dataset.id);
    b.classList.toggle('hover', g === hoverGroup);
    b.setAttribute('aria-pressed', String(g === selGroup));
  });
  invalidate();
}
new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);

function select(g) {
  selGroup = g === selGroup ? null : g;
  const info = $('mv-info');
  if (selGroup) {
    info.innerHTML = '';
    const h = document.createElement('b'); h.textContent = selGroup.name;
    const p = document.createElement('span'); p.textContent = selGroup.note;
    const n = document.createElement('em'); n.textContent = `${selGroup.parts.length} CAD part${selGroup.parts.length === 1 ? '' : 's'}`;
    info.append(h, p, n);
  } else {
    info.textContent = 'Pick a part from the list or click it in the model.';
  }
  paint();
}

// ---- picking ----------------------------------------------------------------------------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(ev) {
  scene.updateMatrixWorld();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(selGroup ? selGroup.meshes : meshes, false)[0];
  return hit ? hit.object.userData.group : null;
}
let down = null, pending = null;
renderer.domElement.addEventListener('pointerdown', e => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  controls.enableZoom = true;
});
renderer.domElement.addEventListener('pointerup', e => {
  if (!down) return;
  const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && performance.now() - down.t < 400;
  down = null;
  if (click) { const g = pick(e); if (g) select(g); else if (selGroup) select(selGroup); }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || e.buttons) return;
  pending = e;
  if (!raf) invalidate();
  tip.style.transform = `translate(${e.clientX - stage.getBoundingClientRect().left + 14}px, ${e.clientY - stage.getBoundingClientRect().top + 14}px)`;
});
renderer.domElement.addEventListener('pointerleave', () => {
  pending = null;
  controls.enableZoom = false;
  if (hoverGroup) { hoverGroup = null; tip.hidden = true; paint(); }
});
controls.addEventListener('start', () => { controls.autoRotate = false; });

// ---- loop -------------------------------------------------------------------------------------
function invalidate() { if (!raf && visible) raf = requestAnimationFrame(frame); }
function frame(now) {
  raf = 0;
  let again = false;
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.dur);
    setExplode(anim.from + (anim.to - anim.from) * ease(k));
    if (k < 1) again = true; else anim = null;
  }
  if (pending) {
    const g = pick(pending); pending = null;
    if (g !== hoverGroup) {
      hoverGroup = g;
      tip.hidden = !g;
      if (g) tip.textContent = g.name;
      renderer.domElement.style.cursor = g ? 'pointer' : '';
      paint();
    }
  }
  if (controls.update() || controls.autoRotate) again = true;
  renderer.render(scene, camera);
  if (again) invalidate();
}
new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) invalidate(); }, { rootMargin: '100px' }).observe(stage);

// ---- controls ---------------------------------------------------------------------------------
const slider = $('mv-explode'), toggle = $('mv-toggle');
slider.addEventListener('input', () => { anim = null; setExplode(slider.value / 100); });
toggle.addEventListener('click', () => tweenExplode(explode > 0.5 ? 0 : 1));
const VIEWS = { iso: [0.62, 0.42, 0.66], top: [0, 1, 0.001], front: [0, 0.12, -1], side: [1, 0.12, 0], under: [0.25, -1, 0.35] };
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
  controls.autoRotate = false;
  const d = camera.position.distanceTo(controls.target);
  camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(...VIEWS[b.dataset.view]).normalize(), d);
  controls.update(); invalidate();
}));
$('mv-spin').addEventListener('click', e => {
  controls.autoRotate = !controls.autoRotate;
  e.currentTarget.setAttribute('aria-pressed', String(controls.autoRotate));
  invalidate();
});
$('mv-spin').setAttribute('aria-pressed', String(controls.autoRotate));

const list = $('mv-list');
for (const g of groups) {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.dataset.id = g.id; b.textContent = g.name; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => select(g));
  b.addEventListener('pointerenter', () => { hoverGroup = g; paint(); });
  b.addEventListener('pointerleave', () => { hoverGroup = null; paint(); });
  b.addEventListener('focus', () => { hoverGroup = g; paint(); });
  b.addEventListener('blur', () => { hoverGroup = null; paint(); });
  li.appendChild(b); list.appendChild(li);
}

// ---- load -------------------------------------------------------------------------------------
new GLTFLoader().load('model/raptor.glb', gltf => {
  const unmatched = [];
  let top = gltf.scene;                                   // trimesh wraps the parts in one 'world' node
  while (top.children.length === 1 && top.children[0].children.length) top = top.children[0];
  for (const node of [...top.children]) {
    const g = groups.find(x => x.test(node.name));
    if (!g) { unmatched.push(node.name); node.visible = false; continue; }
    const box = new THREE.Box3().setFromObject(node), c = box.getCenter(new THREE.Vector3());
    g.parts.push({ node, cx: c.x, cy: c.y, cz: c.z });
    node.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.deleteAttribute('normal');
      o.geometry = toCreasedNormals(o.geometry, Math.PI / 6);   // crisp CAD edges, smooth curves
      o.material = o.material.clone();
      o.material.side = THREE.DoubleSide;
      o.userData.group = g;
      g.meshes.push(o); meshes.push(o);
    });
  }
  if (unmatched.length) console.warn('RAPTOR viewer: parts with no group', unmatched);
  scene.add(gltf.scene);
  status.hidden = true;
  document.querySelectorAll('.mv-ui').forEach(e => { e.hidden = false; });
  select(null);
  const q = new URLSearchParams(location.search);
  setExplode(0, { keepView: true });
  if (q.has('explode')) setExplode(Number(q.get('explode')) / 100);   // deep link: ?explode=100#model
  if (q.get('spin') === '0') { controls.autoRotate = false; $('mv-spin').setAttribute('aria-pressed', 'false'); }   // for screenshots and tests
  if (q.get('select')) select(groups.find(x => x.id === q.get('select')) || null);
  resize();
  paint();
}, ev => {
  if (ev.total) status.textContent = `Loading the 3D model… ${Math.round(100 * ev.loaded / ev.total)}%`;
}, err => { console.error(err); fail('The 3D model did not load. The top-view drawing above shows the same layout.'); });
