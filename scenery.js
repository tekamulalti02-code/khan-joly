// Detailed yurts, characters and horses for QAZAQ: Хан көлеңкесі.
// Everything is built from Three.js primitives plus small canvas textures
// (felt, ornament bands, fur, scale armour), so no extra files are needed.
import * as THREE from './lib/three.module.js';

// ---------- Canvas textures ----------
const texCache = new Map();
function canvasTex(key, w, h, draw, repeat = [1, 1]) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function noise(g, w, h, amount, seed = 3, alpha = 0.06) {
  const r = rng(seed);
  for (let i = 0; i < amount; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
}

// «Қошқар мүйіз» (ram's horn) motif band — the classic Kazakh ornament.
function ornamentBand(g, x, y, w, h, bg, fg) {
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.strokeStyle = fg;
  g.fillStyle = fg;
  g.lineWidth = Math.max(1.5, h * 0.09);
  g.lineCap = 'round';
  const cell = h * 1.2;
  for (let cx = x + cell / 2; cx < x + w + cell; cx += cell) {
    const cy = y + h / 2;
    const r = h * 0.2;
    g.beginPath();
    g.moveTo(cx, y + h * 0.85);
    g.lineTo(cx, cy);
    g.stroke();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(cx + s * r, cy - r * 0.2, r, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI * 1.6 : Math.PI * -0.6, s > 0);
      g.stroke();
      g.beginPath();
      g.arc(cx + s * r * 1.35, cy - r * 0.6, r * 0.32, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillRect(x, y + 1, w, Math.max(1, h * 0.06));
  g.fillRect(x, y + h - Math.max(1, h * 0.06) - 1, w, Math.max(1, h * 0.06));
}

// Same motif running down a vertical strip.
function ornamentBandV(g, x, y, w, h, bg, fg) {
  g.save();
  g.translate(x + w, y);
  g.rotate(Math.PI / 2);
  ornamentBand(g, 0, 0, h, w, bg, fg);
  g.restore();
}

function feltTex(base, band, bandFg, key) {
  return canvasTex('felt' + key, 512, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 9000, 11, 0.08);
    // felt seams
    g.strokeStyle = 'rgba(80,60,40,0.18)';
    g.lineWidth = 2;
    for (let x = 0; x < w; x += 128) {
      g.beginPath();
      g.moveTo(x + 10, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    // ornament band under the roof and a darker skirt at the ground
    ornamentBand(g, 0, h * 0.06, w, h * 0.16, band, bandFg);
    const grd = g.createLinearGradient(0, h * 0.82, 0, h);
    grd.addColorStop(0, 'rgba(60,40,25,0)');
    grd.addColorStop(1, 'rgba(60,40,25,0.55)');
    g.fillStyle = grd;
    g.fillRect(0, h * 0.82, w, h * 0.18);
  }, [3, 1]);
}

function roofTex(base, key) {
  return canvasTex('roof' + key, 512, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 9000, 5, 0.09);
    g.strokeStyle = 'rgba(90,70,50,0.22)';
    g.lineWidth = 2;
    for (let x = 0; x < w; x += 32) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
  }, [4, 1]);
}

function doorTex() {
  return canvasTex('door', 128, 192, (g, w, h) => {
    g.fillStyle = '#8a2c1c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9a83a';
    g.lineWidth = 5;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.lineWidth = 3;
    g.strokeRect(20, 20, w - 40, h / 2 - 26);
    g.strokeRect(20, h / 2 + 6, w - 40, h / 2 - 26);
    ornamentBand(g, 22, h / 2 - 14, w - 44, 20, '#8a2c1c', '#e3b84a');
    for (const [cx, cy] of [[w / 2, h / 4 + 2], [w / 2, h * 0.75 - 4]]) {
      g.beginPath();
      g.arc(cx, cy, 14, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 5, 0, Math.PI * 2);
      g.fillStyle = '#e3b84a';
      g.fill();
    }
  });
}

function robeTex(base, trim, trimBg, key, opts = {}) {
  // u = 0 is the front of a cylinder/lathe in Three.js, so the gold front
  // trim sits at both texture edges and meets in the middle of the chest.
  return canvasTex('robe' + key, 512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 14000, 7, 0.1);
    if (opts.pattern) {
      g.globalAlpha = 0.18;
      for (let y = 40; y < h - 60; y += 64) ornamentBand(g, 0, y, w, 26, base, trim);
      g.globalAlpha = 1;
    }
    if (opts.scales) {
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.fillStyle = opts.scales;
      for (let y = 0, row = 0; y < h * 0.62; y += 16, row++) {
        for (let x = (row % 2) * 10; x < w; x += 20) {
          g.beginPath();
          g.arc(x, y, 10, 0, Math.PI);
          g.fill();
          g.stroke();
        }
      }
    }
    const tw = opts.trimWidth ?? 34;
    if (tw > 0) {
      ornamentBandV(g, 0, 0, tw, h, trimBg, trim);
      ornamentBandV(g, w - tw, 0, tw, h, trimBg, trim);
    }
    ornamentBand(g, 0, h - 46, w, 46, trimBg, trim);
  });
}

function furTex(base, key) {
  return canvasTex('fur' + key, 256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const r = rng(17);
    for (let i = 0; i < 5000; i++) {
      const x = r() * w;
      const y = r() * h;
      const l = 4 + r() * 8;
      const v = r();
      g.strokeStyle = v < 0.5 ? `rgba(20,15,10,${0.35 * r()})` : `rgba(235,225,210,${0.35 * r()})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y + l);
      g.stroke();
    }
  }, [2, 2]);
}

function hatTex() {
  return canvasTex('khanhat', 256, 128, (g, w, h) => {
    g.fillStyle = '#16244a';
    g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 40) ornamentBand(g, 0, y, w, 28, '#16244a', '#e0b04a');
  }, [2, 1]);
}

// ---------- Materials ----------
const matCache = new Map();
function M(color, opts = {}) {
  const key = color + JSON.stringify(opts, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts }));
  }
  return matCache.get(key);
}
const GOLD = () => M('#d4a64a', { metalness: 0.75, roughness: 0.35 });
const STEEL = () => M('#8a8f96', { metalness: 0.8, roughness: 0.35 });

function add(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- Yurt (киіз үй) ----------
const YURT_STYLES = {
  white: { felt: '#efe6d2', roof: '#e9dfc8', band: '#9c2a20', bandFg: '#e4b84c', rope: '#6b3d22' },
  camp: { felt: '#6a3a30', roof: '#5a3028', band: '#231512', bandFg: '#b5873a', rope: '#2a1a12' },
  khan: { felt: '#f6efe0', roof: '#f1e7d2', band: '#1c2c5a', bandFg: '#e9c25a', rope: '#9c2a20' },
};

/**
 * A Kazakh yurt: lattice-wall drum (kerege) covered in felt, a curved dome
 * (uyk poles under felt), the crown ring (shanyrak) with its cross ribs,
 * binding bands (baskur), an ornamented wooden door and a rolled felt flap.
 * Returns { group, radius }. The door faces local +z.
 */
export function makeYurt(style = 'white', radius = 3) {
  const S = YURT_STYLES[style] || YURT_STYLES.white;
  const g = new THREE.Group();
  const wallH = radius * 0.72;
  const felt = M('#ffffff', { map: feltTex(S.felt, S.band, S.bandFg, style), side: THREE.DoubleSide });
  add(g, new THREE.CylinderGeometry(radius, radius * 1.02, wallH, 48, 1, true), felt, 0, wallH / 2, 0);

  // Dome: a lathe profile that rises from the wall top to the crown ring.
  const crownR = radius * 0.2;
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const r = radius * 1.04 - (radius * 1.04 - crownR) * t;
    const y = wallH - 0.08 + radius * 0.62 * Math.sin(t * Math.PI / 2) ** 0.9;
    pts.push(new THREE.Vector2(r, y));
  }
  add(g, new THREE.LatheGeometry(pts, 48), M('#ffffff', { map: roofTex(S.roof, style), side: THREE.DoubleSide }));
  const crownY = pts[pts.length - 1].y;

  // Shanyrak: wooden ring with crossed ribs, open to the sky.
  const wood = M('#6b4223', { roughness: 0.7 });
  const ring = add(g, new THREE.TorusGeometry(crownR, 0.07 * radius / 3, 8, 24), wood, 0, crownY + 0.02, 0);
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 2; i++) {
    for (const off of [-0.25, 0.25]) {
      const rib = add(g, new THREE.CylinderGeometry(0.03, 0.03, crownR * 2.1, 6), wood, 0, crownY + 0.12, 0);
      rib.rotation.z = Math.PI / 2;
      rib.rotation.y = i * Math.PI / 2;
      rib.position.x = i ? off * crownR : 0;
      rib.position.z = i ? 0 : off * crownR;
      rib.position.y = crownY + 0.1 - Math.abs(off) * 0.05;
    }
  }

  // Binding bands (baskur) round the wall and a gold eave trim.
  const rope = M(S.rope, { roughness: 0.9 });
  for (const y of [wallH * 0.32, wallH * 0.58]) {
    const b = add(g, new THREE.TorusGeometry(radius * 1.012, 0.035, 6, 48), rope, 0, y, 0, false);
    b.rotation.x = Math.PI / 2;
  }
  const eave = add(g, new THREE.TorusGeometry(radius * 1.04, 0.05, 6, 48), M(S.band), 0, wallH - 0.06, 0, false);
  eave.rotation.x = Math.PI / 2;
  // Ropes running down the dome from crown to eave.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const curve = new THREE.CatmullRomCurve3(pts.filter((_, k) => k % 3 === 0 || k === pts.length - 1).map(p =>
      new THREE.Vector3(Math.sin(a) * (p.x + 0.03), p.y + 0.02, Math.cos(a) * (p.x + 0.03))));
    add(g, new THREE.TubeGeometry(curve, 12, 0.025, 4), rope, 0, 0, 0, false);
  }

  // Door with frame, threshold and a rolled-up felt flap above it.
  const doorW = radius * 0.36;
  const doorH = wallH * 0.78;
  const frame = M('#5a341b', { roughness: 0.7 });
  add(g, new THREE.BoxGeometry(doorW + 0.16, doorH + 0.12, 0.12), frame, 0, doorH / 2 + 0.02, radius + 0.02);
  add(g, new THREE.BoxGeometry(doorW, doorH, 0.06), M('#ffffff', { map: doorTex() }), 0, doorH / 2 + 0.04, radius + 0.09);
  const flap = add(g, new THREE.CylinderGeometry(0.11, 0.11, doorW + 0.3, 10), M(S.felt, { roughness: 0.95 }), 0, doorH + 0.2, radius + 0.1);
  flap.rotation.z = Math.PI / 2;
  add(g, new THREE.BoxGeometry(doorW + 0.3, 0.06, 0.4), frame, 0, 0.03, radius + 0.15);
  return { group: g, radius };
}

/** Invisible collision cylinder matching a yurt (for physics + line of sight). */
export function yurtCollider(radius) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, radius * 1.1, 16), M('#000000'));
  m.visible = false;
  m.position.y = radius * 0.55;
  return m;
}

// ---------- Characters ----------
export const LOOKS = {
  elder: {
    robe: '#1b2440', trim: '#d9ab4a', trimBg: '#141b33', pattern: true, skin: '#b9825c',
    hat: 'tymak', fur: '#8a7a68', beard: '#b8b2a8', mustache: '#b8b2a8', brows: '#9a948a', staff: true, collar: '#8a7a68',
  },
  smith: {
    robe: '#8a7c68', trim: '#5a4430', trimBg: '#6e5f4c', trimWidth: 10, skin: '#b07850', sleeves: '#8a7c68',
    hat: 'bandana', hatColor: '#6a4426', beard: '#2a1d14', mustache: '#2a1d14', brows: '#20160f', apron: true, hammer: true, bracer: true,
  },
  guard: {
    robe: '#2a2622', trim: '#a8823c', trimBg: '#1d1a17', scales: '#4b463f', trimWidth: 18, skin: '#a87650',
    hat: 'helmet', plume: '#141414', mask: true, brows: '#1a120c', lantern: true, sword: true, collar: '#1d1b1a', pauldrons: true,
  },
  adviser: {
    robe: '#18244a', trim: '#e0b04a', trimBg: '#101a38', pattern: true, trimWidth: 44, skin: '#b9845c',
    hat: 'khan', beard: '#1e1610', mustache: '#1e1610', brows: '#1a120c', medallion: true, inner: '#d9cdb0',
  },
  guardian: {
    robe: '#1c2433', trim: '#d4a64a', trimBg: '#151b28', scales: '#3c4048', trimWidth: 18, skin: '#a87650',
    hat: 'helmet', plume: '#7a1410', brows: '#1a120c', spear: true, collar: '#5a3f2a', pauldrons: true,
  },
};

/**
 * Builds a character about 1.8 m tall standing at the origin, facing +z.
 * Returns { group, update(dt, moving, time) } — update() animates walking or
 * idle breathing.
 */
export function makeCharacter(lookName) {
  const o = LOOKS[lookName] || LOOKS.elder;
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(0.8);
  root.add(g);
  const skin = M(o.skin, { roughness: 0.6 });
  const robe = M('#ffffff', { map: robeTex(o.robe, o.trim, o.trimBg, lookName, o) });
  const robePlain = M(o.sleeves || o.robe, { roughness: 0.85 });
  const gold = GOLD();
  const boot = M('#2a1a10', { roughness: 0.6 });

  // Legs (mostly hidden by the robe) and boots.
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.14, 0.95, 0);
    g.add(hip);
    add(hip, new THREE.CylinderGeometry(0.1, 0.09, 0.55, 10), M('#2b2520'), 0, -0.3, 0);
    add(hip, new THREE.CylinderGeometry(0.1, 0.11, 0.45, 10), boot, 0, -0.72, 0.01);
    const toe = add(hip, new THREE.SphereGeometry(0.1, 10, 8), boot, 0, -0.9, 0.08);
    toe.scale.set(0.9, 0.5, 1.5);
    legs.push(hip);
  }

  // Robe (chapan): A-line from the shoulders to the shins, ornament at the hem and front.
  const body = new THREE.Group();
  g.add(body);
  const pts = [];
  const prof = [[0.17, 1.93], [0.31, 1.85], [0.32, 1.62], [0.26, 1.3], [0.29, 1.12], [0.38, 0.62], [0.42, 0.3]];
  for (const [r, y] of prof.reverse()) pts.push(new THREE.Vector2(r, y));
  add(body, new THREE.LatheGeometry(pts, 32), robe);
  if (o.inner) add(body, new THREE.BoxGeometry(0.1, 0.5, 0.05), M(o.inner), 0, 1.62, 0.28);
  // Belt with a gold buckle.
  const belt = add(body, new THREE.TorusGeometry(0.29, 0.04, 6, 24), M(lookName === 'smith' ? '#3a2616' : '#5a3a1c'), 0, 1.18, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1, 1.05, 1);
  add(body, new THREE.BoxGeometry(0.11, 0.09, 0.04), gold, 0, 1.18, 0.3);
  if (o.collar) {
    const c = add(body, new THREE.TorusGeometry(0.2, 0.08, 8, 20), M(o.collar, { map: o.collar === '#1d1b1a' ? null : furTex(o.collar, lookName) }), 0, 1.9, 0);
    c.rotation.x = Math.PI / 2;
  }
  if (o.apron) {
    const apron = add(body, new THREE.CylinderGeometry(0.36, 0.46, 1.05, 16, 1, true, -0.9, 1.8), M('#4e3020', { roughness: 0.55, side: THREE.DoubleSide }), 0, 1.05, 0.01);
    apron.scale.set(1.04, 1, 1.04);
    add(body, new THREE.BoxGeometry(0.03, 0.5, 0.02), M('#3a2416'), -0.13, 1.72, 0.27);
    add(body, new THREE.BoxGeometry(0.03, 0.5, 0.02), M('#3a2416'), 0.13, 1.72, 0.27);
  }
  if (o.medallion) {
    const chain = add(body, new THREE.TorusGeometry(0.17, 0.012, 4, 24, Math.PI), gold, 0, 1.82, 0.12);
    chain.rotation.set(-1.1, 0, Math.PI);
    const med = add(body, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), gold, 0, 1.62, 0.29);
    med.rotation.x = Math.PI / 2;
  }
  if (o.sword) {
    const sc = add(body, new THREE.BoxGeometry(0.05, 0.85, 0.09), M('#1e140c'), -0.36, 0.85, 0.08);
    sc.rotation.z = 0.25;
    add(body, new THREE.BoxGeometry(0.17, 0.04, 0.06), gold, -0.46, 1.27, 0.08);
    add(body, new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), M('#2a1a10'), -0.49, 1.37, 0.08);
  }

  // Arms with ornamented cuffs and hands.
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.33, 1.8, 0);
    g.add(sh);
    add(sh, new THREE.CylinderGeometry(0.095, 0.085, 0.45, 10), robePlain, 0, -0.22, 0);
    add(sh, new THREE.CylinderGeometry(0.085, 0.1, 0.42, 10), robePlain, 0, -0.6, 0.02);
    add(sh, new THREE.CylinderGeometry(0.102, 0.102, 0.08, 10), o.bracer ? M('#4e3020') : gold, 0, -0.78, 0.02);
    add(sh, new THREE.SphereGeometry(0.075, 10, 8), skin, 0, -0.88, 0.03);
    if (o.pauldrons) {
      const pad = add(sh, new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(o.scales || '#3a3d43', { metalness: 0.5, roughness: 0.5 }), 0, 0.02, 0);
      pad.scale.set(1.1, 0.75, 1.1);
      const rim = add(sh, new THREE.TorusGeometry(0.17, 0.015, 4, 16), gold, 0, 0.02, 0, false);
      rim.rotation.x = Math.PI / 2;
    }
    arms.push(sh);
  }

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 2.06, 0);
  g.add(head);
  add(g, new THREE.CylinderGeometry(0.075, 0.085, 0.14, 10), skin, 0, 1.93, 0);
  const skull = add(head, new THREE.SphereGeometry(0.17, 20, 16), skin);
  skull.scale.set(0.92, 1.1, 0.98);
  const dark = M('#120c08', { roughness: 0.4 });
  const eyeWhite = M('#efe8dc', { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const ew = add(head, new THREE.SphereGeometry(0.028, 8, 6), eyeWhite, s * 0.058, 0.02, 0.14, false);
    ew.scale.set(1.2, 0.7, 0.6);
    add(head, new THREE.SphereGeometry(0.016, 8, 6), dark, s * 0.058, 0.02, 0.157, false);
    const brow = add(head, new THREE.BoxGeometry(0.075, 0.018, 0.02), M(o.brows || '#1a120c'), s * 0.06, 0.065, 0.15, false);
    brow.rotation.z = s * -0.18;
    const ear = add(head, new THREE.SphereGeometry(0.04, 8, 6), skin, s * 0.16, 0, 0, false);
    ear.scale.set(0.5, 1, 0.8);
  }
  const nose = add(head, new THREE.ConeGeometry(0.03, 0.08, 6), skin, 0, -0.01, 0.17, false);
  nose.rotation.x = Math.PI / 2 - 0.3;
  add(head, new THREE.BoxGeometry(0.07, 0.012, 0.01), M('#6a3a2a'), 0, -0.085, 0.155, false);
  if (o.mustache) {
    for (const s of [-1, 1]) {
      const m = add(head, new THREE.CapsuleGeometry(0.014, 0.08, 4, 6), M(o.mustache), s * 0.04, -0.06, 0.158, false);
      m.rotation.z = Math.PI / 2 + s * 0.5;
    }
  }
  if (o.beard) {
    const b = add(head, new THREE.SphereGeometry(0.11, 12, 10), M(o.beard, { roughness: 1 }), 0, -0.14, 0.08, false);
    b.scale.set(0.95, 1.05, 0.75);
    const tip = add(head, new THREE.ConeGeometry(0.07, 0.14, 8), M(o.beard, { roughness: 1 }), 0, -0.25, 0.1, false);
    tip.rotation.x = Math.PI;
  }
  if (o.mask) {
    const mk = add(head, new THREE.SphereGeometry(0.175, 16, 10, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.52, Math.PI * 0.4), M('#161412', { roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 0.005, false);
    mk.scale.set(0.95, 1.12, 1.02);
  }

  // Head-wear, matching the portraits.
  if (o.hat === 'tymak') {
    const fur = M('#ffffff', { map: furTex(o.fur, 'tymak'), roughness: 1 });
    const crown = add(head, new THREE.SphereGeometry(0.235, 16, 12), fur, 0, 0.12, -0.01);
    crown.scale.set(1.05, 0.8, 1.05);
    const brim = add(head, new THREE.TorusGeometry(0.2, 0.075, 10, 24), fur, 0, 0.08, 0);
    brim.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const flap = add(head, new THREE.BoxGeometry(0.07, 0.24, 0.17), fur, s * 0.2, -0.06, -0.02);
      flap.rotation.z = s * 0.12;
    }
    add(head, new THREE.OctahedronGeometry(0.03), M('#a3201a', { metalness: 0.4, roughness: 0.3 }), 0, 0.15, 0.22);
  } else if (o.hat === 'bandana') {
    const cap = add(head, new THREE.SphereGeometry(0.182, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M(o.hatColor, { roughness: 0.9 }), 0, 0.03, -0.01);
    cap.scale.set(1, 0.95, 1.02);
    const band = add(head, new THREE.TorusGeometry(0.175, 0.025, 6, 20), M(o.hatColor), 0, 0.04, -0.005);
    band.rotation.x = Math.PI / 2 - 0.1;
    add(head, new THREE.SphereGeometry(0.04, 8, 6), M(o.hatColor), 0, 0.05, -0.19);
  } else if (o.hat === 'helmet') {
    const steel = M('#5a5e64', { metalness: 0.85, roughness: 0.35 });
    const dome = add(head, new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, 0.04, 0);
    dome.scale.set(1, 1.25, 1);
    add(head, new THREE.ConeGeometry(0.09, 0.2, 12), steel, 0, 0.33, 0);
    add(head, new THREE.CylinderGeometry(0.205, 0.205, 0.06, 18), gold, 0, 0.06, 0);
    add(head, new THREE.SphereGeometry(0.03, 8, 6), gold, 0, 0.44, 0);
    const nasal = add(head, new THREE.BoxGeometry(0.025, 0.12, 0.02), steel, 0, 0.0, 0.2);
    nasal.rotation.x = -0.1;
    // Aventail (mail curtain) round the neck and the plume.
    const av = add(head, new THREE.CylinderGeometry(0.2, 0.25, 0.24, 18, 1, true, Math.PI * 0.62, Math.PI * 1.76), M('#3e4146', { metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide }), 0, -0.08, 0);
    av.castShadow = true;
    for (let i = 0; i < 5; i++) {
      const pl = add(head, new THREE.ConeGeometry(0.03, 0.55, 5), M(o.plume, { roughness: 1 }), (i - 2) * 0.015, 0.36, -0.1);
      pl.rotation.x = -2.35 - i * 0.08;
    }
  } else if (o.hat === 'khan') {
    add(head, new THREE.CylinderGeometry(0.17, 0.18, 0.32, 20), M('#ffffff', { map: hatTex() }), 0, 0.22, -0.01);
    add(head, new THREE.CylinderGeometry(0.185, 0.185, 0.05, 20), gold, 0, 0.07, -0.01);
    add(head, new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#16244a'), 0, 0.37, -0.01).scale.y = 0.4;
    add(head, new THREE.SphereGeometry(0.035, 8, 6), gold, 0, 0.45, -0.01);
  }

  // Hand-held items.
  if (o.staff) {
    const st = add(arms[1], new THREE.CylinderGeometry(0.025, 0.03, 1.75, 8), M('#5a3a1e'), 0, -0.55, 0.1);
    st.rotation.x = 0.05;
    add(arms[1], new THREE.SphereGeometry(0.05, 8, 6), gold, 0, 0.32, 0.12);
  }
  if (o.hammer) {
    const hand = arms[1];
    hand.rotation.z = -0.1;
    const h = add(hand, new THREE.CylinderGeometry(0.03, 0.035, 0.75, 8), M('#6a4426'), 0, -0.6, 0.25);
    h.rotation.x = -1.1;
    add(hand, new THREE.BoxGeometry(0.14, 0.14, 0.26), M('#3c3f44', { metalness: 0.8, roughness: 0.4 }), 0, -0.45, 0.58);
  }
  let lanternLight = null;
  if (o.lantern) {
    const hand = arms[0];
    const L = new THREE.Group();
    L.position.set(0, -1.0, 0.1);
    hand.add(L);
    add(L, new THREE.CylinderGeometry(0.075, 0.09, 0.2, 6), M('#ffcf6a', { emissive: '#ffa531', emissiveIntensity: 2.5, transparent: true, opacity: 0.9 }), 0, 0, 0, false);
    add(L, new THREE.ConeGeometry(0.11, 0.1, 6), M('#3a2a1a', { metalness: 0.6 }), 0, 0.15, 0);
    add(L, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 6), M('#3a2a1a', { metalness: 0.6 }), 0, -0.11, 0);
    const handle = add(L, new THREE.TorusGeometry(0.05, 0.008, 4, 12, Math.PI), M('#3a2a1a'), 0, 0.2, 0, false);
    handle.rotation.z = 0;
    lanternLight = new THREE.PointLight(0xffa040, 6, 6, 2);
    lanternLight.position.y = 0.05;
    L.add(lanternLight);
  }
  if (o.spear) {
    add(arms[1], new THREE.CylinderGeometry(0.022, 0.022, 2.6, 6), M('#4a2e18'), 0, -0.6, 0.14);
    add(arms[1], new THREE.ConeGeometry(0.05, 0.3, 6), STEEL(), 0, 0.85, 0.14);
    add(arms[1], new THREE.BoxGeometry(0.02, 0.22, 0.12), M(o.plume), 0, 0.6, 0.14);
  }

  root.traverse(m => {
    if (m.isMesh && m.castShadow === undefined) m.castShadow = true;
  });

  let phase = Math.random() * 6;
  let flicker = Math.random() * 10;
  function update(dt, moving, time) {
    phase += dt * (moving ? 7 : 1.4);
    const k = Math.min(1, dt * 10);
    const sw = moving ? Math.sin(phase) * 0.55 : 0;
    legs[0].rotation.x += (sw - legs[0].rotation.x) * k;
    legs[1].rotation.x += (-sw - legs[1].rotation.x) * k;
    if (!o.lantern) arms[0].rotation.x += (-sw * 0.7 - arms[0].rotation.x) * k;
    else arms[0].rotation.x += (-0.5 - arms[0].rotation.x) * k;
    if (!o.hammer && !o.staff && !o.spear) arms[1].rotation.x += (sw * 0.7 - arms[1].rotation.x) * k;
    body.scale.y = 1 + (moving ? 0 : Math.sin(phase) * 0.008);
    body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.03 : 0;
    head.rotation.y = moving ? 0 : Math.sin(time * 0.4 + phase * 0.1) * 0.25;
    if (lanternLight) {
      flicker += dt * 12;
      lanternLight.intensity = 5 + Math.sin(flicker) * 0.6 + Math.sin(flicker * 2.7) * 0.4;
    }
  }
  return { group: root, update, lanternLight };
}

// ---------- Horse ----------
const HORSE_COATS = ['#5a3418', '#7a4a24', '#2a1c14', '#9a8a78'];

/** A saddled steppe horse facing +z. Returns { group, update(dt, time) }. */
export function makeHorse(coatIndex = 0) {
  const coat = M(HORSE_COATS[coatIndex % HORSE_COATS.length], { roughness: 0.55 });
  const hair = M('#17100b', { roughness: 0.9 });
  const g = new THREE.Group();
  const body = add(g, new THREE.CapsuleGeometry(0.42, 1.2, 8, 16), coat, 0, 1.35, 0);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.9, 1, 1);
  const chest = add(g, new THREE.SphereGeometry(0.45, 14, 10), coat, 0, 1.35, 0.6);
  chest.scale.set(0.9, 1, 0.9);
  const rump = add(g, new THREE.SphereGeometry(0.46, 14, 10), coat, 0, 1.4, -0.65);
  rump.scale.set(0.95, 1, 1);

  const neck = new THREE.Group();
  neck.position.set(0, 1.55, 0.75);
  g.add(neck);
  const n = add(neck, new THREE.CylinderGeometry(0.17, 0.3, 0.9, 12), coat, 0, 0.32, 0.22);
  n.rotation.x = 0.75;
  const headG = new THREE.Group();
  headG.position.set(0, 0.68, 0.52);
  neck.add(headG);
  const head = add(headG, new THREE.CylinderGeometry(0.1, 0.17, 0.62, 12), coat, 0, -0.12, 0.2);
  head.rotation.x = 1.95;
  add(headG, new THREE.SphereGeometry(0.11, 10, 8), M('#1a120c'), 0, -0.26, 0.46).scale.set(1, 0.8, 1);
  for (const s of [-1, 1]) {
    const ear = add(headG, new THREE.ConeGeometry(0.045, 0.16, 6), coat, s * 0.08, 0.12, -0.02);
    ear.rotation.z = s * -0.2;
    add(headG, new THREE.SphereGeometry(0.025, 6, 4), M('#080605', { roughness: 0.2 }), s * 0.12, -0.02, 0.08, false);
  }
  // Mane and forelock.
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const m = add(neck, new THREE.BoxGeometry(0.07, 0.24, 0.16), hair, 0, 0.16 + t * 0.62, -0.14 + t * 0.48);
    m.rotation.x = 0.75;
  }
  // Bridle.
  const bridle = add(headG, new THREE.TorusGeometry(0.14, 0.012, 4, 16), M('#3a2010'), 0, -0.1, 0.25, false);
  bridle.rotation.y = Math.PI / 2;

  // Legs with knees and hooves.
  const legs = [];
  for (const [x, z] of [[-0.22, 0.6], [0.22, 0.6], [-0.22, -0.65], [0.22, -0.65]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 1.15, z);
    g.add(hip);
    add(hip, new THREE.CylinderGeometry(0.1, 0.07, 0.6, 8), coat, 0, -0.28, 0);
    add(hip, new THREE.CylinderGeometry(0.055, 0.055, 0.5, 8), coat, 0, -0.78, 0);
    add(hip, new THREE.CylinderGeometry(0.07, 0.085, 0.1, 8), M('#1a120c'), 0, -1.08, 0.01);
    legs.push(hip);
  }
  // Tail.
  const tail = new THREE.Group();
  tail.position.set(0, 1.6, -1.05);
  g.add(tail);
  const t = add(tail, new THREE.ConeGeometry(0.16, 1.05, 8), hair, 0, -0.5, -0.1);
  t.rotation.x = Math.PI + 0.25;

  // Saddle: red felt blanket with gold ornament, leather saddle, stirrups.
  const blanket = M('#ffffff', { map: robeTex('#8a1f1a', '#e0b04a', '#5a1410', 'horseblanket', { trimWidth: 0 }) });
  const bl = add(g, new THREE.CylinderGeometry(0.47, 0.47, 0.75, 16, 1, true, Math.PI - 1.15, 2.3), blanket, 0, 1.38, -0.05);
  bl.rotation.x = Math.PI / 2;
  bl.material.side = THREE.DoubleSide;
  const seat = add(g, new THREE.CylinderGeometry(0.455, 0.455, 0.5, 16, 1, false, Math.PI - 0.7, 1.4), M('#4a2a14', { roughness: 0.5 }), 0, 1.42, -0.05);
  seat.rotation.x = Math.PI / 2;
  add(g, new THREE.BoxGeometry(0.16, 0.08, 0.08), M('#4a2a14'), 0, 1.86, 0.18);
  for (const s of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.01, 0.5, 0.03), M('#2a1a10'), s * 0.47, 1.2, -0.05, false);
    const st = add(g, new THREE.TorusGeometry(0.06, 0.012, 4, 10), GOLD(), s * 0.48, 0.92, -0.05, false);
    st.rotation.y = Math.PI / 2;
  }

  g.scale.setScalar(1.12);
  let ph = Math.random() * 10;
  function update(dt, time) {
    ph += dt;
    neck.rotation.x = Math.sin(ph * 0.5) * 0.06 + (Math.sin(ph * 0.13) > 0.7 ? 0.35 : 0);
    tail.rotation.z = Math.sin(ph * 1.6) * 0.15;
    headG.rotation.y = Math.sin(ph * 0.31) * 0.15;
  }
  return { group: g, update };
}

// ---------- Small set dressing ----------
export function makeCampfire() {
  const g = new THREE.Group();
  const stone = M('#5a524a', { roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = add(g, new THREE.DodecahedronGeometry(0.17, 0), stone, Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62);
    s.rotation.set(i, i * 2, 0);
  }
  const wood = M('#4a2c16');
  for (let i = 0; i < 4; i++) {
    const log = add(g, new THREE.CylinderGeometry(0.06, 0.07, 1, 6), wood, 0, 0.22, 0);
    log.rotation.z = 1.2;
    log.rotation.y = (i * Math.PI) / 2;
  }
  const flameA = add(g, new THREE.ConeGeometry(0.34, 0.95, 8), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.9 }), 0, 0.65, 0, false);
  const flameB = add(g, new THREE.ConeGeometry(0.18, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 0, 0.5, 0, false);
  const light = new THREE.PointLight(0xff8a3a, 14, 14, 2);
  light.position.y = 1.2;
  g.add(light);
  // Tripod with a kazan (cauldron).
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = add(g, new THREE.CylinderGeometry(0.025, 0.025, 1.9, 5), wood, Math.cos(a) * 0.45, 0.9, Math.sin(a) * 0.45);
    leg.rotation.z = Math.cos(a) * 0.25;
    leg.rotation.x = -Math.sin(a) * 0.25;
  }
  const kazan = add(g, new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M('#2a2826', { metalness: 0.6, roughness: 0.5 }), 0, 1.1, 0);
  kazan.material.side = THREE.DoubleSide;
  let f = Math.random() * 5;
  function update(dt) {
    f += dt * 9;
    const k = 1 + Math.sin(f) * 0.08 + Math.sin(f * 2.3) * 0.06;
    flameA.scale.set(1, k, 1);
    flameB.scale.set(1, 2 - k, 1);
    light.intensity = 14 * (0.85 + Math.sin(f * 1.7) * 0.1 + Math.sin(f * 3.1) * 0.05);
  }
  return { group: g, update };
}

/** A horse-tail standard (бунчук) with a triangular pennant. */
export function makeBanner(color = '#1c2c5a') {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.04, 0.05, 4.2, 6), M('#4a2c16'), 0, 2.1, 0);
  add(g, new THREE.SphereGeometry(0.08, 8, 6), GOLD(), 0, 4.25, 0);
  add(g, new THREE.ConeGeometry(0.14, 0.6, 10), M('#1a120c', { roughness: 1 }), 0, 3.85, 0);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.3, -0.35);
  shape.lineTo(0, -0.75);
  const flag = add(g, new THREE.ShapeGeometry(shape), M(color, { side: THREE.DoubleSide }), 0.04, 3.6, 0);
  let t = Math.random() * 5;
  function update(dt) {
    t += dt;
    flag.rotation.y = Math.sin(t * 1.8) * 0.25;
  }
  return { group: g, update };
}

/** Steppe grass tufts and red tulips scattered on a disc (instanced, cheap). */
export function makeGrass(radius, count, avoid = [], tint = '#f0d890') {
  const g = new THREE.Group();
  const bladeTex = canvasTex('blades', 64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const r = rng(9);
    for (let i = 0; i < 18; i++) {
      const x = w / 2 + (r() - 0.5) * w * 0.7;
      c.strokeStyle = `rgba(${200 + r() * 40},${190 + r() * 40},${120 + r() * 50},1)`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w / 2 + (r() - 0.5) * 8, h);
      c.quadraticCurveTo(x, h * 0.5, x + (r() - 0.5) * 16, h * (0.05 + r() * 0.3));
      c.stroke();
    }
  });
  bladeTex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.9, 0.7);
  geo.translate(0, 0.35, 0);
  const g2 = geo.clone().rotateY(Math.PI / 2);
  const merged = mergeTwo(geo, g2);
  const mat = new THREE.MeshStandardMaterial({ map: bladeTex, alphaTest: 0.4, side: THREE.DoubleSide, color: tint, roughness: 1 });
  const base = new THREE.Color(tint);
  const im = new THREE.InstancedMesh(merged, mat, count);
  const o = new THREE.Object3D();
  const r = rng(21);
  let n = 0;
  for (let i = 0; i < count * 3 && n < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * radius;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (avoid.some(([ax, az, ar]) => (x - ax) ** 2 + (z - az) ** 2 < ar * ar)) continue;
    o.position.set(x, 0, z);
    o.rotation.y = r() * Math.PI;
    const s = 0.45 + r() * 0.6;
    o.scale.set(s, s * (0.7 + r() * 0.6), s);
    o.updateMatrix();
    im.setMatrixAt(n, o.matrix);
    im.setColorAt(n, base.clone().offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.12));
    n++;
  }
  im.count = n;
  g.add(im);
  // Tulips.
  const tul = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 0.14, 6).rotateX(Math.PI).translate(0, 0.42, 0), M('#c8241a', { emissive: '#400a06' }), 160);
  let k = 0;
  for (let i = 0; i < 600 && k < 160; i++) {
    const a = r() * Math.PI * 2;
    const d = 6 + Math.sqrt(r()) * radius;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (avoid.some(([ax, az, ar]) => (x - ax) ** 2 + (z - az) ** 2 < ar * ar)) continue;
    o.position.set(x, 0, z);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(0.8 + r() * 0.5);
    o.updateMatrix();
    tul.setMatrixAt(k++, o.matrix);
  }
  tul.count = k;
  g.add(tul);
  return g;
}

function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const A = a.getAttribute(name);
    const B = b.getAttribute(name);
    const arr = new Float32Array(A.array.length + B.array.length);
    arr.set(A.array);
    arr.set(B.array, A.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize));
  }
  const ia = a.getIndex().array;
  const ib = b.getIndex().array;
  const idx = new Uint16Array(ia.length + ib.length);
  idx.set(ia);
  for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + a.getAttribute('position').count;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Ring of distant mountains with snow caps, faded by fog. */
export function makeMountains(color = '#6a6a8a', snow = '#e8e4f0', radius = 120) {
  const g = new THREE.Group();
  const mat = M(color, { flatShading: true, roughness: 1 });
  const sm = M(snow, { flatShading: true, roughness: 1 });
  const r = rng(5);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + r() * 0.2;
    const d = radius + r() * 30;
    const h = 22 + r() * 30;
    const m = add(g, new THREE.ConeGeometry(h * 0.85, h, 7), mat, Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d, false);
    m.rotation.y = r() * 3;
    if (h > 34) {
      const c = add(g, new THREE.ConeGeometry(h * 0.85 * 0.3, h * 0.3, 7), sm, m.position.x, h - 3 - h * 0.15 + 0.5, m.position.z, false);
      c.rotation.y = m.rotation.y;
    }
  }
  return g;
}

/** A simple wooden corral fence segment along +x. */
export function makeFence(length) {
  const g = new THREE.Group();
  const wood = M('#6a4426', { roughness: 0.9 });
  const n = Math.max(2, Math.round(length / 1.6) + 1);
  for (let i = 0; i < n; i++) add(g, new THREE.CylinderGeometry(0.07, 0.08, 1.3, 6), wood, (i / (n - 1)) * length, 0.65, 0);
  for (const y of [0.55, 1.05]) {
    const rail = add(g, new THREE.CylinderGeometry(0.045, 0.045, length, 6), wood, length / 2, y, 0);
    rail.rotation.z = Math.PI / 2;
  }
  return g;
}

/** Sky dome with a vertical gradient and a soft sun glow. */
export function makeSky(top, horizon, sunColor, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      horizon: { value: new THREE.Color(horizon) },
      sunColor: { value: new THREE.Color(sunColor) },
      sunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
      float s = max(dot(normalize(vDir), sunDir), 0.0); c += sunColor * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.35);
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat);
  m.renderOrder = -1;
  return m;
}

/** Stars for the night camp. */
export function makeStars() {
  const r = rng(77);
  const pos = [];
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2;
    const y = 0.08 + r() * 0.92;
    const rr = Math.sqrt(1 - y * y);
    pos.push(Math.cos(a) * rr * 280, y * 280, Math.sin(a) * rr * 280);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false }));
}
