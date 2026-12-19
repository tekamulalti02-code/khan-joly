import * as THREE from './lib/three.module.js';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from './lib/addons/utils/SkeletonUtils.js';
import { LEVELS, SCENARIOS } from './data.js';
import { makeHorse } from './scenery.js';

const $ = id => document.getElementById(id);
const LANE_X = [-2.6, 0, 2.6];

// ---------- Game state ----------
let score = 0;
let hearts = 3;
let level = 1;
let coinsCollected = 0;
let correctAnswers = 0;
let currentLane = 1;
let isJumping = false;
let isGameOver = false;
let running = false;
let paused = false;
let distance = 0;
let nextSpawn = 30;
let jumpVel = 0;
let playerY = 0;
let playerX = 0;
let hurtTimer = 0;
let yurtSpawned = false;
let stopping = false;
let objects = [];
let dust = [];
let warnTimer = 0;
let activeScenario = null;

// ---------- Renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
$('game-container').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd8c9a0, 40, 160);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
// Everything that scrolls/turns lives in `world`; the player and camera stay put.
const world = new THREE.Group();
scene.add(world);
let heading = 0; // accumulated turn angle (rad), used to rotate sky + mountains

const sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
sun.position.set(10, 25, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 20, bottom: -20 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe0ff, 0x8a6a3a, 1.0));

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = Math.min(90, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(60) / 2) / camera.aspect)));
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- Textures & ground ----------
// On iPhone (Claude app) images that WebGL loads straight from the server can fail,
// so every texture is shipped inside a small .js module and turned into a local blob: URL.
const TEX_FILES = ['assets/gold-coin.webp', 'assets/grass-tile.webp', 'assets/road-tile.webp', 'assets/steppe-sky.webp',
  ...['hero-rider', 'enemy-warrior', 'royal-yurt', 'steppe-rock', 'arystan'].flatMap(n => [`assets/models/${n}-tex0.webp`, `assets/models/${n}-tex1.webp`])];
const blobURLs = new Map();
THREE.DefaultLoadingManager.setURLModifier(u => blobURLs.get(u.replace(/^\.\//, '')) || u);
async function loadTexModule(path) {
  try {
    const mod = await import(`./${path}.js`);
    const bin = Uint8Array.from(atob(mod.default), c => c.charCodeAt(0));
    blobURLs.set(path, URL.createObjectURL(new Blob([bin], { type: 'image/webp' })));
  } catch (e) {
    console.error('texture', path, e);
  }
}
{
  let n = 0;
  const show = () => { $('startBtn').textContent = `ЖҮКТЕЛУДЕ… суреттер ${n}/${TEX_FILES.length}`; window.__loadStage = `Суреттер: ${n}/${TEX_FILES.length}.`; };
  show();
  await Promise.all(TEX_FILES.map(f => loadTexModule(f).finally(() => { n++; show(); })));
}
const texLoader = new THREE.TextureLoader();
function tile(url, rx, ry) {
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
texLoader.loadAsync('assets/steppe-sky.webp').then(t => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  scene.background = t;
  scene.environment = t;
}).catch(() => { scene.background = new THREE.Color(0x9cc4e8); });

const ROAD_T = 400 / 60; // world units per road texture tile
const grassTex = tile('assets/grass-tile.webp', 90, 90);
const roadTex = tile('assets/road-tile.webp', 2, 60);
const grassMat = new THREE.MeshStandardMaterial({ map: grassTex });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), grassMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
const roadMat = new THREE.MeshStandardMaterial({ map: roadTex });
const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 1), roadMat);
road.rotation.x = -Math.PI / 2;
road.receiveShadow = true;
// Main road always starts behind the camera (z = +50) and runs forward `len` units.
function setRoadLength(len) {
  road.scale.y = len;
  road.position.set(0, 0.02, 50 - len / 2);
  roadTex.repeat.y = len / ROAD_T;
}
setRoadLength(400);
world.add(ground, road);
// A separate road strip (own texture copy) pointing along local -z from local z = start.
function roadStrip(len, start = 0) {
  const tex = roadTex.clone();
  tex.repeat.set(2, len / ROAD_T);
  tex.offset.set(0, 0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9, len), new THREE.MeshStandardMaterial({ map: tex }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.025, start - len / 2);
  m.receiveShadow = true;
  return m;
}

// Lane markers (dashed stones)
const markGeo = new THREE.BoxGeometry(0.15, 0.05, 1.5);
const markMat = new THREE.MeshStandardMaterial({ color: 0xe8d8a8 });
const markers = [];
for (let i = 0; i < 60; i++) {
  for (const x of [-1.3, 1.3]) {
    const m = new THREE.Mesh(markGeo, markMat);
    m.position.set(x, 0.04, -i * 6);
    world.add(m);
    markers.push(m);
  }
}

// Distant mountains (tinted per level)
// Mountains form a ring around the player, so they look right after every turn.
const mountainMat = new THREE.MeshStandardMaterial({ color: 0x6a86b0, flatShading: true });
const mountains = new THREE.Group();
scene.add(mountains);
for (let i = 0; i < 26; i++) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(14 + Math.random() * 10, 20 + Math.random() * 20, 5), mountainMat);
  const a = (i / 26) * Math.PI * 2 + Math.random() * 0.15;
  const r = 105 + Math.random() * 35;
  m.position.set(Math.sin(a) * r, 8, Math.cos(a) * r);
  mountains.add(m);
}

// ---------- Models ----------
const gltfLoader = new GLTFLoader();
// The .glb models are stored as base64 inside .js modules (the page host cannot serve
// .glb files); their textures sit next to them as .webp files.
const ORIGINAL_CIB = window.createImageBitmap;
const modelStage = {};
async function loadGlb(name) {
  modelStage[name] = 'файл';
  const mod = await import(`./assets/models/${name}.glb.js`);
  modelStage[name] = 'өңдеу';
  const bin = Uint8Array.from(atob(mod.default), c => c.charCodeAt(0));
  // Force plain <img> texture loading: the ImageBitmap path can hang inside
  // phone app web views (they don't report themselves as Safari).
  window.createImageBitmap = undefined;
  try {
    return await gltfLoader.parseAsync(bin.buffer, 'assets/models/');
  } finally {
    window.createImageBitmap = ORIGINAL_CIB;
  }
}
// Never let one slow model block the game: after 20 s it falls back to a simple shape.
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const models = {};
function fit(obj, height) {
  const box = new THREE.Box3().setFromObject(obj);
  const s = height / (box.max.y - box.min.y || 1);
  obj.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b2.min.y;
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  const g = new THREE.Group();
  g.add(obj);
  return g;
}
async function loadModel(name, height) {
  try {
    const g = await withTimeout(loadGlb(name), 60000);
    models[name] = fit(g.scene, height);
    models[name].userData.anims = g.animations || [];
  } catch (e) {
    console.error('model', name, e);
    if (window.__showErr) window.__showErr(`Модель жүктелмеді (${name}, ${modelStage[name] || '?'}): ${e && e.message}`);
    models[name] = null;
  }
}
function fallback(name) {
  const colors = { 'enemy-warrior': 0x8a1a10, 'steppe-rock': 0x777777, 'royal-yurt': 0xf0e8d8, 'hero-rider': 0x1a2a5a };
  const geo = name === 'royal-yurt' ? new THREE.CylinderGeometry(4, 4, 4, 16) : new THREE.BoxGeometry(1.2, 1.6, 1.2);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[name] }));
  m.position.y = name === 'royal-yurt' ? 2 : 0.8;
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}
// Skinned (rigged) models must be cloned with SkeletonUtils, otherwise the copy
// keeps pointing at the original skeleton and renders invisible/broken.
const mixers = [];
function spawnModel(name, anim) {
  const src = models[name];
  if (!src) return fallback(name);
  const obj = SkeletonUtils.clone(src);
  const clip = anim && src.userData.anims.find(a => a.name === anim);
  if (clip) {
    const mixer = new THREE.AnimationMixer(obj);
    const act = mixer.clipAction(clip);
    act.time = Math.random() * clip.duration;
    act.play();
    mixers.push({ mixer, obj });
  }
  return obj;
}
function updateMixers(dt) {
  for (let i = mixers.length - 1; i >= 0; i--) {
    const m = mixers[i];
    if (!m.obj.parent) { mixers.splice(i, 1); continue; }
    m.mixer.update(dt);
  }
}

const player = new THREE.Group();
scene.add(player);
let modelsLoaded = 0;
const showLoad = () => { $('startBtn').textContent = `ЖҮКТЕЛУДЕ… ${modelsLoaded}/4`; window.__loadStage = `Модельдер: ${modelsLoaded}/4.`; };
showLoad();
const loadCount = p => p.finally(() => { modelsLoaded++; showLoad(); });
await Promise.all([loadModel('hero-rider', 2.6), loadModel('enemy-warrior', 2.0), loadModel('royal-yurt', 7), loadModel('steppe-rock', 1.1)].map(loadCount));
// The walking hero is only needed at the yurt, so it loads in the background.
const arystanReady = loadModel('arystan', 1.75);

const heroVisual = spawnModel('hero-rider');
player.add(heroVisual);

// Companion warrior: joins from level 2 (after the 1st stage), rides beside the hero
// and once per level takes a hit in the hero's place.
const COMPANION_FROM = 2;
const companion = new THREE.Group();
const companionVisual = spawnModel('hero-rider');
companionVisual.traverse(o => {
  if (o.isMesh && o.material) {
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.color && m.color.multiply(new THREE.Color(1.0, 0.78, 0.62)));
  }
});
companionVisual.scale.multiplyScalar(0.96);
companion.add(companionVisual);
{ // small blue-gold banner on a spear so the companion stands out
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a1a }));
  pole.position.set(0.45, 2.6, 0.2);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshStandardMaterial({ color: 0x1e8fd0, emissive: 0x0a3050, side: THREE.DoubleSide }));
  flag.position.set(0.8, 3.45, 0.2);
  const sunM = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffd040, side: THREE.DoubleSide }));
  sunM.position.set(0.8, 3.45, 0.21);
  companion.add(pole, flag, sunM);
  companion.userData.flag = flag;
}
companion.visible = false;
scene.add(companion);
let companionX = 0;

// ---------- Arriving at the khan's yurt: stop, dismount, walk in ----------
const restHorse = makeHorse(0);
restHorse.group.scale.multiplyScalar(1.05);
restHorse.group.visible = false;
scene.add(restHorse.group);
const walker = new THREE.Group();
walker.visible = false;
scene.add(walker);
let walkerMixer = { update() {} }, walkAct = null, idleAct = null;
arystanReady.then(() => {
  if (!models['arystan']) return;
  const v = SkeletonUtils.clone(models['arystan']);
  walker.add(v);
  walkerMixer = new THREE.AnimationMixer(v);
  const clip = n => models['arystan'].userData.anims.find(a => a.name === n);
  if (clip('Walk')) walkAct = walkerMixer.clipAction(clip('Walk'));
  if (clip('Idle')) idleAct = walkerMixer.clipAction(clip('Idle'));
});
let arrive = null;
let camLift = 0;
function startArrive(yurt) {
  running = false;
  const yp = new THREE.Vector3();
  yurt.getWorldPosition(yp);
  arrive = { t: 0, total: 0, phase: 'dismount', door: new THREE.Vector3(yp.x, 0, yp.z + 4.2), hx: playerX };
  // Clear rocks/coins still on the road so nothing blocks the view.
  objects = objects.filter(o => { if (o.type === 'yurt') return true; o.mesh.removeFromParent(); return false; });
  heroVisual.visible = false;
  restHorse.group.visible = true;
  restHorse.group.position.set(playerX, 0, 0);
  restHorse.group.rotation.y = Math.PI;
  walker.visible = true;
  walker.scale.setScalar(1);
  walker.position.set(playerX + 0.9, 1.3, 0.2);
  walker.rotation.y = Math.PI;
  if (idleAct) { walkAct && walkAct.stop(); idleAct.reset().play(); }
  showWarn('Аттан түсіп, ханның ордасына жаяу кір!', 2.2);
}
function endArrive() {
  arrive = null;
  heroVisual.visible = true;
  restHorse.group.visible = false;
  walker.visible = false;
}
function updateArrive(dt) {
  if (!arrive) return;
  const a = arrive;
  a.t += dt;
  a.total += dt;
  // The horse sidesteps to the left so the hero can be seen walking to the door.
  const side = Math.min(1, a.total / 1.6);
  restHorse.group.position.x = a.hx - side * side * (3 - 2 * side) * 2.2;
  restHorse.group.rotation.y = Math.PI + Math.sin(side * Math.PI) * 0.35;
  walkerMixer.update(dt);
  restHorse.update(dt);
  if (a.phase === 'dismount') {
    // Swing down from the saddle.
    const k = Math.min(1, a.t / 0.55);
    walker.position.x = playerX + 0.6 + k * 0.5;
    walker.position.y = 1.3 * (1 - k) + Math.sin(k * Math.PI) * 0.35;
    if (a.t > 0.9) {
      a.phase = 'walk'; a.t = 0;
      if (walkAct) { idleAct && idleAct.stop(); walkAct.reset().play(); walkAct.timeScale = 1.1; }
    }
  } else if (a.phase === 'walk') {
    const to = a.door.clone().sub(walker.position);
    to.y = 0;
    const d = to.length();
    if (d < 0.15) { a.phase = 'enter'; a.t = 0; return; }
    to.normalize();
    walker.position.addScaledVector(to, Math.min(d, 1.7 * dt));
    walker.rotation.y = Math.atan2(to.x, to.z);
  } else if (a.phase === 'enter') {
    // Step through the door and vanish inside.
    walker.position.z -= 1.2 * dt;
    walker.scale.setScalar(Math.max(0.01, 1 - a.t * 1.6));
    if (a.t > 0.7) { walker.visible = false; a.phase = 'inside'; a.t = 0; }
  } else if (a.phase === 'inside' && a.t > 0.4) {
    a.phase = 'quiz';
    openQuiz();
  }
}
let companionShield = false;
let companionFlash = 0;

// Decorative yurts along roadside
const decoYurts = [];
for (let i = 0; i < 6; i++) {
  const y = spawnModel('royal-yurt');
  y.scale.multiplyScalar(0.6);
  y.position.set((i % 2 ? 1 : -1) * (14 + Math.random() * 10), 0, -i * 30);
  world.add(y);
  decoYurts.push(y);
}

// Coin shared resources
const coinTex = texLoader.load('assets/gold-coin.webp');
coinTex.colorSpace = THREE.SRGBColorSpace;
const coinMat = new THREE.MeshStandardMaterial({ map: coinTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x664400, metalness: 0.3 });
const coinGeo = new THREE.PlaneGeometry(0.9, 0.9);
const logGeo = new THREE.CylinderGeometry(0.35, 0.35, 2.2, 10);
const logMat = new THREE.MeshStandardMaterial({ color: 0x6a4424 });
const gapMat = new THREE.MeshBasicMaterial({ color: 0x1a0e06 });

// ---------- Audio ----------
const music = new Audio('assets/audio/steppe-music.mp3');
music.loop = true;
music.volume = 0.45;
const sfxCoin = new Audio('assets/audio/coin.mp3');
const sfxHit = new Audio('assets/audio/hit.mp3');
let actx = null;
function play(a) {
  a.currentTime = 0;
  a.play().catch(() => {});
}
function musicOn(on) {
  if (on) music.play().catch(() => {});
  else music.pause();
}
const BEST_KEY = 'khan-joly-best';
function getBest() { try { return +localStorage.getItem(BEST_KEY) || 0; } catch (e) { return 0; } }
function saveBest() {
  const best = getBest();
  if (score > best) { try { localStorage.setItem(BEST_KEY, String(score)); } catch (e) {} return true; }
  return false;
}
function showBestOnTitle() {
  const b = getBest();
  $('bestTitle').textContent = b ? `Рекорд: ${b} ұпай` : '';
}
function tone(freqs, dur = 0.15) {
  if (!actx) return;
  freqs.forEach((f, i) => {
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.15, actx.currentTime + i * dur);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + (i + 1) * dur);
    o.connect(g).connect(actx.destination);
    o.start(actx.currentTime + i * dur);
    o.stop(actx.currentTime + (i + 1) * dur);
  });
}

// ---------- HUD ----------
function updateScore() {
  const L = LEVELS[level - 1];
  $('score').textContent = score;
  $('coins').textContent = coinsCollected;
  $('hearts').textContent = '❤'.repeat(Math.max(0, hearts)) + '♡'.repeat(Math.max(0, 3 - hearts));
  $('lvlName').textContent = L.era;
  $('khanName').textContent = L.khan;
}
function showWarn(text, time = 2.2) {
  $('warn').textContent = text;
  $('warn').style.display = 'block';
  warnTimer = time;
}
function showScreen(id) {
  for (const s of ['title', 'quiz', 'pause', 'end']) {
    $(s).style.display = s === id ? 'flex' : 'none';
  }
  $('hud').style.display = id === 'title' ? 'none' : 'flex';
  $('prog').style.display = id === null ? 'block' : 'none';
}

// ---------- Level setup ----------
function clearObjects() {
  objects.forEach(o => o.mesh.removeFromParent());
  objects = [];
  clearJunction();
}
function applyLevelLook() {
  const L = LEVELS[level - 1];
  scene.fog.color.setHex(L.fog);
  grassMat.color.setHex(L.grass);
  mountainMat.color.setHex(L.mountain);
  sun.intensity = level === 4 ? 1.5 : 2.2;
}
function beginLevel() {
  endFinale();
  clearObjects();
  distance = 0;
  nextSpawn = 30;
  yurtSpawned = false;
  stopping = false;
  activeScenario = null;
  turnsDone = 0;
  endArrive();
  companion.visible = level >= COMPANION_FROM;
  companionShield = companion.visible;
  companionX = playerX + 2;
  applyLevelLook();
  updateScore();
  showScreen(null);
  const touch = matchMedia('(pointer: coarse)').matches;
  $('hint').textContent = touch
    ? 'Солға/оңға сырғыт — жолақ, жоғары — секіру. Бұрылыста оңға сырғыт!'
    : '← → / A D — жолақ, ↑ / W / Space — секіру. Бұрылыста → басып оңға бұрыл!';
  $('hint').style.display = level === 1 ? 'block' : 'none';
  clearTimeout(beginLevel.hintT);
  beginLevel.hintT = setTimeout(() => { $('hint').style.display = 'none'; }, 9000);
  musicOn(true);
  if (level === COMPANION_FROM) showWarn('Саған серік батыр қосылды! Ол бір соққыны өзіне алады.', 3.2);
  else if (level === ALLY_FROM) showWarn('Киіз үйден шыққанда саған қосымша әскер қосылды!', 3.2);
  else if (level === ALLY_FROM + 1) showWarn('Әскерің көбейді! Енді жоңғарға қарсы аттанамыз!', 3.2);
  else showWarn(`${LEVELS[level - 1].era}: ${LEVELS[level - 1].khan}`, 2);
  running = true;
}
function startGame() {
  score = 0;
  hearts = 3;
  level = 1;
  coinsCollected = 0;
  correctAnswers = 0;
  currentLane = 1;
  playerX = 0;
  isGameOver = false;
  paused = false;
  if (!actx) actx = new AudioContext();
  beginLevel();
}
function restartGame() {
  startGame();
}

// ---------- Controls ----------
function moveLeft() {
  if (running && currentLane > 0) { currentLane--; tone([300], 0.06); }
}
function moveRight() {
  if (!running) return;
  // Near a crossroads, "right" means turning onto the side road, not changing lane.
  if (junction && !junction.turning && junction.z > -TURN_WINDOW) {
    if (!junction.queued) { junction.queued = true; tone([440, 660], 0.07); }
    return;
  }
  if (currentLane < 2) { currentLane++; tone([300], 0.06); }
}
function jump() {
  if (running && !isJumping) {
    isJumping = true;
    jumpVel = 9;
    tone([220, 330], 0.08);
  }
}
function togglePause() {
  if (!running && !paused) return;
  paused = !paused;
  running = !paused;
  musicOn(!paused);
  showScreen(paused ? 'pause' : null);
}
addEventListener('keydown', e => {
  if (['ArrowLeft', 'KeyA'].includes(e.code)) moveLeft();
  if (['ArrowRight', 'KeyD'].includes(e.code)) moveRight();
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) jump();
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
let touchStart = null;
renderer.domElement.addEventListener('pointerdown', e => { touchStart = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!touchStart) return;
  const dx = e.clientX - touchStart.x;
  const dy = e.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) {
    // Tap: side of screen changes lane
    if (e.clientX < innerWidth / 3) moveLeft();
    else if (e.clientX > innerWidth * 2 / 3) moveRight();
    else jump();
  } else if (Math.abs(dx) > Math.abs(dy)) {
    dx < 0 ? moveLeft() : moveRight();
  } else if (dy < 0) {
    jump();
  }
});
$('startBtn').onclick = startGame;
$('startBtn').disabled = false;
$('startBtn').textContent = 'ОЙЫНДЫ БАСТАУ';
window.__gameReady = true;
$('againBtn').onclick = restartGame;
$('pauseBtn').onclick = togglePause;
$('resumeBtn').onclick = togglePause;
$('menuBtn').onclick = $('menuBtn2').onclick = () => {
  running = false;
  paused = false;
  stopping = false;
  musicOn(false);
  clearObjects();
  showBestOnTitle();
  showScreen('title');
};
// Pause automatically when the tab/app goes to the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running && !paused) togglePause();
});
showBestOnTitle();

// ---------- Spawning ----------
function addObject(mesh, lane, z, type, extra = {}) {
  mesh.position.x = LANE_X[lane];
  mesh.position.z = z;
  world.add(mesh);
  objects.push({ mesh, lane, type, hit: false, ...extra });
}
function spawnObstacle(lane, z, kind) {
  if (kind === 'rock') {
    const r = spawnModel('steppe-rock');
    addObject(r, lane, z, 'jumpable');
  } else if (kind === 'log') {
    const g = new THREE.Group();
    const l = new THREE.Mesh(logGeo, logMat);
    l.rotation.z = Math.PI / 2;
    l.position.y = 0.35;
    l.castShadow = true;
    g.add(l);
    addObject(g, lane, z, 'jumpable');
  } else if (kind === 'gap') {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), gapMat);
    g.rotation.x = -Math.PI / 2;
    g.position.y = 0.05;
    addObject(g, lane, z, 'solid');
  }
}
function spawnEnemy(lane, z) {
  const e = spawnModel('enemy-warrior', 'Sword_Idle');
  e.rotation.y = 0;
  addObject(e, lane, z, 'solid', { enemy: true });
}
function spawnCoins(lane, z, count) {
  for (let i = 0; i < count; i++) {
    const c = new THREE.Mesh(coinGeo, coinMat);
    c.position.y = 1.2;
    addObject(c, lane, z - i * 2.5, 'coin');
  }
}
function spawnSection() {
  const L = LEVELS[level - 1];
  const z = -120;
  const scenarioChance = 0.18 + level * 0.07;
  if (Math.random() < scenarioChance) {
    const sc = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
    sc.blocks.forEach(([lane, kind]) => kind === 'enemy' ? spawnEnemy(lane, z) : spawnObstacle(lane, z, kind === 'rock' ? 'rock' : 'gap'));
    // Rocks in scenario are tall walls (not jumpable)
    objects.filter(o => o.mesh.position.z === z && o.type === 'jumpable').forEach(o => { o.type = 'solid'; o.mesh.scale.multiplyScalar(1.8); });
    const safe = [0, 1, 2].filter(l => !sc.blocks.some(b => b[0] === l));
    spawnCoins(safe[0], z + 10, 3);
    objects.push({ mesh: new THREE.Object3D(), lane: -1, type: 'scenario', sc, warned: false, hit: false });
    objects[objects.length - 1].mesh.position.z = z;
  } else {
    const lane = Math.floor(Math.random() * 3);
    const r = Math.random();
    if (r < 0.4) spawnObstacle(lane, z, Math.random() < 0.5 ? 'rock' : 'log');
    else if (r < 0.65) spawnEnemy(lane, z);
    else spawnObstacle(lane, z, 'log');
    if (level >= 3 && Math.random() < 0.5) spawnObstacle((lane + 1) % 3, z, 'log');
    spawnCoins((lane + 1 + Math.floor(Math.random() * 2)) % 3, z + 4, 4);
  }
  nextSpawn = distance + L.gap * (0.8 + Math.random() * 0.5);
}
function spawnYurt() {
  const y = spawnModel('royal-yurt');
  y.position.set(0, 0, -130);
  world.add(y);
  objects.push({ mesh: y, lane: -1, type: 'yurt', hit: false });
  yurtSpawned = true;
}


// ---------- Allied army (from level 3) and the final battle ----------
const ALLY_FROM = 3;
const ALLY_SLOTS = [[-5, 0.6], [5, 0.6], [-6.8, 2.8], [6.8, 2.8], [-5.2, 4.6], [5.2, 4.6],
  [-8.6, -0.8], [8.6, -0.8], [-7.6, 5.6], [7.6, 5.6], [-10, 2.6], [10, 2.6]];
const allies = ALLY_SLOTS.map(([ox, oz], i) => {
  const g = new THREE.Group();
  g.add(spawnModel('hero-rider'));
  if (i % 3 === 0) { // every third warrior carries the blue banner
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a1a }));
    pole.position.set(0.45, 2.6, 0.2);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshStandardMaterial({ color: 0x1e8fd0, emissive: 0x0a3050, side: THREE.DoubleSide }));
    flag.position.set(0.8, 3.45, 0.2);
    g.add(pole, flag);
  }
  g.visible = false;
  scene.add(g);
  return { g, ox, oz, ph: Math.random() * 6 };
});
function allyCount() {
  if (finale) return allies.length;
  return level >= 4 ? 12 : level >= ALLY_FROM ? 6 : 0;
}
function updateAllies(moving, turnLean) {
  const n = allyCount();
  allies.forEach((a, i) => {
    a.g.visible = i < n;
    if (!a.g.visible) return;
    const gallop = moving ? Math.abs(Math.sin(t * 9 + a.ph)) * 0.12 : 0;
    a.g.position.set(playerX * 0.3 + a.ox, gallop, a.oz - (finale ? finale.charge : 0));
    a.g.rotation.y = Math.PI + turnLean;
  });
}

let finale = null;
function startFinale() {
  clearObjects();
  endArrive();
  showScreen(null);
  const g = new THREE.Group();
  g.position.z = -110;
  world.add(g);
  // Three ranks of the enemy army across the whole steppe (kept small for phones).
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 11; i++) {
      const e = spawnModel('enemy-warrior', row % 2 ? 'Idle_Shield_Loop' : 'Sword_Idle');
      e.position.set(-12.5 + i * 2.5 + (row % 2) * 1.25, 0, -row * 2.6);
      g.add(e);
    }
  }
  for (const x of [-14, -7, 0, 7, 14]) {
    const pole = new THREE.Mesh(bannerPoleGeo, bannerPoleMat);
    pole.position.set(x, 1.7, 1.2);
    const flag = new THREE.Mesh(bannerFlagGeo, bannerFlagMat);
    flag.position.set(x + 0.62, 3.0, 1.2);
    g.add(pole, flag);
  }
  currentLane = 1;
  finale = { t: 0, phase: 'ride', army: g, charge: 0 };
  companion.visible = true;
  musicOn(true);
  showWarn('Соңғы шайқас! Жоңғар әскеріне қарсы аттан!', 3);
}
function endFinale() {
  if (!finale) return;
  finale.army.removeFromParent();
  finale = null;
  $('flash').style.opacity = 0;
}
function updateFinale(dt, move) {
  if (!finale) return;
  const f = finale;
  f.t += dt;
  f.army.position.z += move;
  if (f.phase === 'ride' && f.army.position.z > -19) {
    f.phase = 'stand'; f.t = 0;
    showWarn('Алдымызда — жоңғар әскері! Ел үшін, жер үшін — АЛҒА!', 3.4);
    tone([392, 523, 659], 0.25);
  } else if (f.phase === 'stand' && f.t > 3.6) {
    f.phase = 'charge'; f.t = 0;
    tone([523, 659, 784, 1046], 0.15);
  } else if (f.phase === 'charge') {
    f.charge += dt * 7;
    f.army.position.z += dt * 3;
    $('flash').style.opacity = Math.max(0, (f.t - 1.0) / 0.8);
    if (f.t > 1.9) {
      f.phase = 'done';
      showVictoryScreen();
    }
  }
}

// ---------- Crossroads: the road really turns right ----------
// Twice per level an enemy army blocks the road ahead and a side road opens to the right.
// The rider must press → / D (or swipe right) to turn; the whole world rotates 90°.
const TURNS_PER_LEVEL = 2;
const TURN_WINDOW = 22;      // how far before the crossroads "right" counts as a turn
const TURN_TIME = 0.55;      // seconds the turn animation takes
let turnsDone = 0;
let junction = null;
let leftovers = [];          // old crossroads pieces that scroll away behind the rider
const bannerPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6);
const bannerPoleMat = new THREE.MeshStandardMaterial({ color: 0x3a2412 });
const bannerFlagGeo = new THREE.BoxGeometry(1.2, 0.8, 0.04);
const bannerFlagMat = new THREE.MeshStandardMaterial({ color: 0x8a1010, side: THREE.DoubleSide });

function spawnJunction() {
  const g = new THREE.Group();
  g.position.z = -120;
  world.add(g);
  // Side road to the right: a strip pointing along local -z, rotated to point at +x.
  const branch = new THREE.Group();
  branch.rotation.y = -Math.PI / 2;
  branch.add(roadStrip(200, 4.5));
  g.add(branch);
  // The army stands beyond the crossroads, across the whole old road, not in a lane.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 5; i++) {
      const e = spawnModel('enemy-warrior', row ? 'Idle_Shield_Loop' : 'Sword_Idle');
      e.position.set(-4 + i * 2 + (row ? 1 : 0), 0, -9 - row * 2.6);
      e.userData.bob = Math.random() * 6;
      g.add(e);
    }
  }
  for (const x of [-5.5, 5.5]) {
    const pole = new THREE.Mesh(bannerPoleGeo, bannerPoleMat);
    pole.position.set(x, 1.7, -8);
    const flag = new THREE.Mesh(bannerFlagGeo, bannerFlagMat);
    flag.position.set(x + 0.62, 3.0, -8);
    g.add(pole, flag);
  }
  junction = { group: g, branch, z: g.position.z, warned: false, near: false, queued: false, turning: false, p: 0, cz: 0, failed: false };
}

function clearJunction() {
  if (junction) junction.group.removeFromParent();
  junction = null;
  leftovers.forEach(o => o.removeFromParent());
  leftovers = [];
  world.rotation.y = 0;
  world.position.set(0, 0, 0);
  setRoadLength(400);
  markers.forEach(m => { m.userData.hide = false; });
  decoYurts.forEach(y => { y.visible = true; });
}

function startTurn() {
  junction.turning = true;
  junction.p = 0;
  junction.cz = junction.z;
  $('warn').style.display = 'none';
}

function armyName() {
  return level >= 3 ? 'ЖОҢҒАР ӘСКЕРІ' : 'ЖАУ ӘСКЕРІ';
}

function finishTurn() {
  const j = junction;
  world.updateMatrixWorld(true);
  j.group.remove(j.branch);
  j.group.add(roadStrip(55.5, 60)); // the road we came along, now off to the side
  const keep = [j.group, ...decoYurts];
  keep.forEach(o => scene.attach(o));
  world.rotation.y = 0;
  world.position.set(0, 0, 0);
  world.updateMatrixWorld(true);
  keep.forEach(o => world.attach(o));
  leftovers.push(j.group);
  heading += Math.PI / 2;
  // The side road becomes the main road; line its texture up so nothing jumps.
  setRoadLength(400);
  roadTex.offset.y = (4.5 + j.cz - 50) / ROAD_T;
  markers.forEach(m => { m.userData.hide = m.position.z > -45; });
  objects.forEach(o => o.mesh.removeFromParent());
  objects = [];
  junction = null;
  turnsDone++;
  nextSpawn = distance + 4;
  if (!j.failed) {
    score += 40;
    updateScore();
    showWarn('Жарайсың! Жаудан құтылдың! +40', 1.4);
  }
}

function updateJunction(dt, move) {
  leftovers = leftovers.filter(o => {
    o.position.z += move;
    if (o.position.z > 45) { o.removeFromParent(); return false; }
    return true;
  });
  if (!junction) return;
  const j = junction;
  j.group.children.forEach(c => { if (c.userData.bob !== undefined) c.position.y = Math.abs(Math.sin(t * 3 + c.userData.bob)) * 0.08; });
  if (!j.turning) {
    j.group.position.z += move;
    j.z = j.group.position.z;
    setRoadLength(54.5 - j.z);
    decoYurts.forEach(y => { if (y.position.x > 0 && Math.abs(y.position.z - j.z) < 16) y.visible = false; });
    if (!j.warned && j.z > -75) {
      j.warned = true;
      showWarn(`${armyName()} ЖОЛДЫ БӨГЕДІ! ОҢҒА БҰРЫЛ! →`, 2.5);
      tone([660, 520, 660], 0.12);
    }
    if (!j.near && j.z > -TURN_WINDOW && !j.queued) {
      j.near = true;
      showWarn('ҚАЗІР ОҢҒА! →  (→ / D)', 2);
    }
    if (j.queued && j.z >= -0.5) startTurn();
    else if (!j.queued && j.z > 2.5) {
      j.failed = true;
      showWarn(`${armyName()}НЕ ТАП БОЛДЫҢ!`, 1.6);
      loseHeart();
      if (hearts > 0) startTurn();
    }
    return;
  }
  j.p = Math.min(1, j.p + dt / TURN_TIME);
  const e = j.p * j.p * (3 - 2 * j.p);
  const a = e * Math.PI / 2;
  world.rotation.y = a;
  world.position.set(-j.cz * Math.sin(a), 0, j.cz - j.cz * Math.cos(a));
  mountains.rotation.y = heading + a;
  scene.backgroundRotation.y = heading + a;
  scene.environmentRotation.y = heading + a;
  if (j.p >= 1) finishTurn();
}

// ---------- Progress to the khan's yurt ----------
function updateProgress() {
  const L = LEVELS[level - 1];
  $('progFill').style.width = `${Math.min(100, distance / L.length * 100)}%`;
}

// ---------- Collision & rules ----------
function loseHeart() {
  if (companionShield) {
    companionShield = false;
    companionFlash = 1.2;
    hurtTimer = 1.2;
    play(sfxHit);
    showWarn('Серігің сені қорғап қалды!', 1.6);
    return;
  }
  hearts--;
  hurtTimer = 1.2;
  play(sfxHit);
  updateScore();
  if (hearts <= 0) gameOver();
}
function collectCoin(o) {
  o.hit = true;
  o.mesh.removeFromParent();
  coinsCollected++;
  score += 10;
  play(sfxCoin);
  updateScore();
}
function checkCollision(o) {
  // Use the z range swept this frame, so fast levels / low FPS can't skip past an obstacle.
  const z = o.mesh.position.z;
  const pz = o.pz ?? z;
  if (o.hit || z < -1.0 || pz > 1.0) return;
  const inLane = Math.abs(playerX - LANE_X[o.lane]) < 1.3;
  if (!inLane) return;
  if (o.type === 'coin') collectCoin(o);
  else if (o.type === 'jumpable' && playerY < 0.9 && hurtTimer <= 0) { o.hit = true; loseHeart(); }
  else if (o.type === 'solid' && hurtTimer <= 0) { o.hit = true; o.mesh.rotation.z = 0.6; loseHeart(); if (activeScenario) activeScenario.failed = true; }
}
function handleScenario(o) {
  const z = o.mesh.position.z;
  if (!o.warned && z > -70) {
    o.warned = true;
    activeScenario = o;
    showWarn(o.sc.warn);
    tone([660, 520, 660], 0.12);
  }
  if (!o.hit && z > 1.5) {
    o.hit = true;
    if (!o.failed) {
      score += o.sc.bonus;
      showWarn(`Жарайсың! +${o.sc.bonus}`, 1.2);
      updateScore();
    }
    activeScenario = null;
  }
}
function unlockNextLevel() {
  if (level >= LEVELS.length) {
    startFinale();
  } else {
    level++;
    beginLevel();
  }
}

// ---------- Quiz ----------
function openQuiz() {
  running = false;
  const L = LEVELS[level - 1];
  musicOn(false);
  // Pick one question from the khan's pool and shuffle its answers.
  const pool = [{ question: L.question, answers: L.answers, correct: L.correct }, ...(L.extra || [])];
  const q = pool[Math.floor(Math.random() * pool.length)];
  const order = q.answers.map((_, i) => i).sort(() => Math.random() - 0.5);
  currentQ = { answers: order.map(i => q.answers[i]), correct: order.indexOf(q.correct) };
  $('khanImg').src = L.portrait;
  $('quizText').innerHTML = `<b>${L.khan}:</b> ${L.greet}<br><br><b>${q.question}</b>`;
  $('nextBtn').style.display = 'none';
  const box = $('answers');
  box.innerHTML = '';
  currentQ.answers.forEach((a, i) => {
    const b = document.createElement('button');
    b.className = 'ans';
    b.textContent = `${'ABC'[i]}. ${a}`;
    b.onclick = () => checkAnswer(i, box);
    box.appendChild(b);
  });
  showScreen('quiz');
}
let currentQ = null;
function checkAnswer(i, box) {
  const L = LEVELS[level - 1];
  const buttons = [...box.children];
  if (buttons.some(b => b.disabled)) return;
  buttons.forEach(b => { b.disabled = true; });
  buttons[currentQ.correct].classList.add('ok');
  if (i === currentQ.correct) {
    score += L.reward;
    correctAnswers++;
    tone([523, 659, 784]);
    let extraHeart = '';
    if (hearts < 3) { hearts++; extraHeart = ' Сыйлық: +❤'; }
    $('quizText').innerHTML = `<b>${L.khan}:</b> ${L.good} <b>+${L.reward}</b>${extraHeart}`;
  } else {
    buttons[i].classList.add('bad');
    tone([300, 200], 0.25);
    $('quizText').innerHTML = `<b>${L.khan}:</b> Тарихты білу — әр азаматтың парызы! Дұрыс жауап — <b>${currentQ.answers[currentQ.correct]}</b>.`;
    hearts--;
    hurtTimer = 0;
  }
  updateScore();
  if (hearts <= 0) {
    setTimeout(gameOver, 1500);
    return;
  }
  $('nextBtn').textContent = level >= LEVELS.length ? 'ЖЕҢІСКЕ!' : 'КЕЛЕСІ КЕЗЕҢГЕ ӨТУ';
  $('nextBtn').style.display = 'block';
}
$('nextBtn').onclick = unlockNextLevel;

// ---------- End screens ----------
function statsHtml(levelsDone) {
  const record = saveBest() ? '<br><b>🏆 Жаңа рекорд!</b>' : `<br>Рекорд: <b>${getBest()}</b>`;
  return `Жалпы ұпай: <b>${score}</b><br>Жиналған алтын: <b>${coinsCollected}</b><br>Дұрыс жауаптар: <b>${correctAnswers}/4</b><br>Аяқталған деңгей: <b>${levelsDone}</b><br>Қалған жүрек: <b>${'❤'.repeat(Math.max(0, hearts)) || '—'}</b>${record}`;
}
function gameOver() {
  isGameOver = true;
  running = false;
  musicOn(false);
  $('endTitle').textContent = 'ОЙЫН АЯҚТАЛДЫ';
  $('endText').textContent = 'ӨКІНІШКЕ ҚАРАЙ, САПАРЫҢ ОСЫ ЖЕРДЕ АЯҚТАЛДЫ!';
  $('endStats').innerHTML = statsHtml(level - 1);
  showScreen('end');
}
function showVictoryScreen() {
  running = false;
  musicOn(false);
  $('flash').style.opacity = 0;
  $('endTitle').textContent = 'СОҒЫСҚА АТТАНДЫҚ!';
  $('endText').textContent = 'Сен Қазақ хандығының төрт дәуірінен өтіп, батырларыңмен бірге жоңғар әскеріне қарсы ел қорғауға аттандың! Нағыз батыр — сен!';
  $('endStats').innerHTML = statsHtml(4);
  tone([523, 659, 784, 1046], 0.2);
  showScreen('end');
}

// ---------- Dust particles ----------
const dustGeo = new THREE.SphereGeometry(0.15, 5, 4);
const dustMat = new THREE.MeshBasicMaterial({ color: 0xc8a878, transparent: true, opacity: 0.6 });
function updateDust(dt) {
  if (running && playerY < 0.05 && dust.length < 30 && Math.random() < 0.6) {
    const d = new THREE.Mesh(dustGeo, dustMat.clone());
    d.position.set(playerX + (Math.random() - 0.5) * 0.8, 0.2, 1);
    d.userData.life = 0.8;
    scene.add(d);
    dust.push(d);
  }
  dust = dust.filter(d => {
    d.userData.life -= dt;
    d.position.z += dt * 6;
    d.position.y += dt * 0.8;
    d.scale.multiplyScalar(1 + dt * 1.5);
    d.material.opacity = Math.max(0, d.userData.life * 0.7);
    if (d.userData.life <= 0) { scene.remove(d); return false; }
    return true;
  });
}

// ---------- Main loop ----------
const timer = new THREE.Timer();
let t = 0;
renderer.setAnimationLoop(time => {
  timer.update(time);
  const dt = Math.min(0.05, timer.getDelta());
  t += dt;
  const L = LEVELS[level - 1];
  let speed = running ? (stopping ? L.speed * 0.3 : L.speed) : 0;
  if (junction && junction.turning) speed = 0;
  if (finale) speed = finale.phase === 'ride' ? THREE.MathUtils.clamp((-finale.army.position.z - 19) * 0.5, 3, L.speed) : 0;

  if (running) {
    distance += speed * dt;
    const turnAt = L.length * (turnsDone + 1) / (TURNS_PER_LEVEL + 1);
    if (!junction && turnsDone < TURNS_PER_LEVEL && distance >= turnAt) spawnJunction();
    else if (!junction && !yurtSpawned && distance >= nextSpawn && distance < L.length
      && !(turnsDone < TURNS_PER_LEVEL && distance > turnAt - 15)) spawnSection();
    updateProgress();
    if (!yurtSpawned && !junction && distance >= L.length) spawnYurt();
    if (hurtTimer > 0) hurtTimer -= dt;
  }

  // Scroll world toward the player
  const move = speed * dt;
  roadTex.offset.y += move / 400 * 60;
  grassTex.offset.y += move / 400 * 60;
  markers.forEach(m => {
    m.position.z += move;
    if (m.position.z > 6) { m.position.z -= 360; m.userData.hide = false; }
    m.visible = !m.userData.hide && (!junction || m.position.z > junction.z + 4.5);
  });
  decoYurts.forEach(y => {
    y.position.z += move;
    if (y.position.z > 10) {
      y.position.z -= 180;
      y.position.x = (Math.random() < 0.5 ? 1 : -1) * (14 + Math.random() * 10);
      y.visible = true;
    }
  });
  updateJunction(dt, move);
  updateFinale(dt, move);

  for (const o of objects) {
    o.pz = o.mesh.position.z;
    o.mesh.position.z += move;
    if (o.type === 'coin') o.mesh.rotation.y += dt * 4;
    if (o.enemy && !o.hit) o.mesh.position.y = Math.abs(Math.sin(t * 6 + o.lane)) * 0.15;
    if (o.type === 'scenario') handleScenario(o);
    else if (o.type === 'yurt') {
      if (o.mesh.position.z > -25) stopping = true;
      if (o.mesh.position.z > -9 && running && !arrive) startArrive(o.mesh);
    } else if (running) checkCollision(o);
  }
  objects = objects.filter(o => {
    if (o.mesh.position.z > 15) { o.mesh.removeFromParent(); return false; }
    return true;
  });

  // Player motion: smooth lane change with lean, jump arc
  const targetX = LANE_X[currentLane];
  const prevX = playerX;
  playerX = THREE.MathUtils.damp(playerX, targetX, 10, dt);
  if (isJumping) {
    jumpVel -= 25 * dt;
    playerY += jumpVel * dt;
    if (playerY <= 0) { playerY = 0; isJumping = false; }
  }
  const riding = running || (finale && finale.phase !== 'stand' && finale.phase !== 'done');
  const gallop = riding && !isJumping ? Math.abs(Math.sin(t * 9)) * 0.12 : 0;
  player.position.set(playerX, playerY + gallop, finale ? -finale.charge : 0);
  const turnLean = junction && junction.turning ? -Math.sin(junction.p * Math.PI) * 0.6 : 0;
  updateAllies(riding, turnLean);
  player.rotation.y = Math.PI + turnLean + THREE.MathUtils.clamp((prevX - playerX) / Math.max(dt, 0.001) * 0.04, -0.4, 0.4);
  player.rotation.z = (playerX - targetX) * 0.08;
  player.rotation.x = isJumping ? -jumpVel * 0.02 : 0;
  heroVisual.visible = !arrive && (hurtTimer <= 0 || companionFlash > 0 || Math.floor(t * 12) % 2 === 0);
  updateArrive(dt);
  if (companion.visible) {
    // Ride on the free side of the hero, a little behind.
    const side = playerX > 1 ? -1 : 1;
    companionX = THREE.MathUtils.damp(companionX, playerX + side * 1.9, 4, dt);
    const g2 = riding && !isJumping ? Math.abs(Math.sin(t * 9 + 1.3)) * 0.12 : 0;
    companion.position.set(companionX, g2, 1.6 - (finale ? finale.charge : 0));
    companion.rotation.y = player.rotation.y;
    companion.rotation.z = player.rotation.z * 0.6;
    companion.userData.flag.rotation.y = Math.sin(t * 7) * 0.25;
    if (companionFlash > 0) companionFlash -= dt;
    companionVisual.visible = companionFlash <= 0 || Math.floor(t * 12) % 2 === 0;
  }
  updateDust(dt);
  updateMixers(dt);

  // Camera behind horse
  // While arriving at the yurt the camera rises and looks at the door.
  camLift = THREE.MathUtils.damp(camLift, arrive || (finale && finale.phase !== 'ride') ? 1 : 0, 2.5, dt);
  camera.position.x = THREE.MathUtils.damp(camera.position.x, playerX * 0.6 * (1 - camLift) + camLift * 1.2, 5, dt);
  camera.position.y = 4.2 + playerY * 0.3 + camLift * 2.6;
  camera.position.z = 7.5 + camLift * 1.5;
  camera.lookAt(playerX * 0.4 * (1 - camLift), 1.4 - camLift * 0.4, -8);
  sun.position.set(playerX + 10, 25, 10);
  sun.target.position.set(playerX, 0, -5);

  if (warnTimer > 0) {
    warnTimer -= dt;
    if (warnTimer <= 0) $('warn').style.display = 'none';
  }
  renderer.render(scene, camera);
});
