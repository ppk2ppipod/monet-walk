import * as THREE from 'three';

// ---------- 난수 / 색 ----------
export function rand(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
function jitter(hex, amt, r) {
  const n = parseInt(hex.slice(1), 16);
  const k = (r() - 0.5) * amt;
  const f = v => Math.max(0, Math.min(255, Math.round(v * (1 + k) + (r() - 0.5) * amt * 40)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------- 붓터치 페인터 ----------
export function paint(ctx, W, H, o, r) {
  const colors = o.colors, count = o.count ?? 600, len = o.len ?? [6, 16], wid = o.width ?? [2, 5];
  const ang = o.angle ?? 0, spread = o.spread ?? 0.5, flow = o.flow ?? 0, al = o.alpha ?? [0.75, 1];
  const jit = o.jit ?? 0.18, wrap = o.wrap ?? true, box = o.box;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x, y;
    if (box) { x = box[0] + r() * (box[2] - box[0]); y = box[1] + r() * (box[3] - box[1]); }
    else { x = r() * W; y = r() * H; }
    if (o.region && !o.region(x, y, r)) continue;
    let a = ang + (r() - 0.5) * spread * Math.PI;
    if (flow) a += Math.sin((x / W) * Math.PI * 2 * flow + Math.cos((y / H) * Math.PI * 2 * flow) * 2.0) * 1.1;
    if (o.angleFn) a = o.angleFn(x, y) + (r() - 0.5) * spread * Math.PI;
    const l = len[0] + r() * (len[1] - len[0]), w = wid[0] + r() * (wid[1] - wid[0]);
    ctx.strokeStyle = jitter(colors[(r() * colors.length) | 0], jit, r);
    ctx.globalAlpha = al[0] + r() * (al[1] - al[0]);
    ctx.lineWidth = w;
    const dx = Math.cos(a) * l / 2, dy = Math.sin(a) * l / 2;
    const bend = (r() - 0.5) * w * 1.2;
    const bx = -Math.sin(a) * bend, by = Math.cos(a) * bend;
    const draw = (X, Y) => { ctx.beginPath(); ctx.moveTo(X - dx, Y - dy); ctx.quadraticCurveTo(X + bx, Y + by, X + dx, Y + dy); ctx.stroke(); };
    draw(x, y);
    if (wrap) {
      const m = l + w;
      if (x < m) draw(x + W, y); if (x > W - m) draw(x - W, y);
      if (y < m) draw(x, y + H); if (y > H - m) draw(x, y - H);
    }
  }
  ctx.globalAlpha = 1;
}

const cache = new Map();
function finish(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  else t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 팔레트로 붓터치 텍스처 만들기 (캐시)
export function strokeTex(key, hexes, o = {}) {
  if (cache.has(key)) return cache.get(key);
  const S = 256, c = canvas(S), ctx = c.getContext('2d'), r = rand(hashStr(key));
  ctx.fillStyle = hexes[0]; ctx.fillRect(0, 0, S, S);
  const base = { colors: hexes, count: o.count ?? 1300, len: o.len ?? [10, 22], width: o.width ?? [3, 6], angle: o.angle ?? 0, spread: o.spread ?? 0.4, flow: o.flow ?? 0 };
  paint(ctx, S, S, base, r);
  paint(ctx, S, S, { ...base, colors: hexes.map(h => shade(h, 0.28)), count: Math.round(base.count * 0.18), len: [6, 12], width: [2, 3] }, r);
  if (o.dark) paint(ctx, S, S, { ...base, colors: hexes.map(h => shade(h, -0.35)), count: Math.round(base.count * 0.12), len: [6, 14], width: [1.5, 2.5] }, r);
  const t = finish(c);
  cache.set(key, t);
  return t;
}
export function clothTex(hex) {
  return strokeTex('cloth' + hex, [hex, shade(hex, 0.18), shade(hex, -0.18), shade(hex, 0.34), shade(hex, -0.3)],
    { angle: Math.PI / 2, spread: 0.55, count: 900, len: [8, 18], width: [3, 5] });
}

// ---------- 툰 머티리얼 ----------
let grad;
export function gradientMap() {
  if (!grad) {
    grad = new THREE.DataTexture(new Uint8Array([70, 135, 200, 255]), 4, 1, THREE.RedFormat);
    grad.minFilter = grad.magFilter = THREE.NearestFilter;
    grad.needsUpdate = true;
  }
  return grad;
}
export function toon(map, o = {}) {
  return new THREE.MeshToonMaterial({ map, gradientMap: gradientMap(), ...o });
}

// ---------- 공용 팔레트 텍스처 ----------
export const P = {
  wallYellow: ['#e8c25a', '#f2d36b', '#e0b443', '#f5e08e', '#d9a83a', '#fbe9a6'],
  wallCream: ['#e6d8bb', '#f1e6cc', '#dccaa5', '#e7d3b0', '#c9c3b6', '#f6efd9', '#c8cbd8'],
  wallOchre: ['#d29a4e', '#e0ac5c', '#c4863e', '#e8c27a', '#b87a3c'],
  wallPink: ['#e2b9a0', '#eccab2', '#d4a28a', '#f0d8c0', '#c9a0a8'],
  wallBlue: ['#8fa3b8', '#a3b5c8', '#7d90aa', '#b8c4d4', '#9a92b4', '#6f83a0'],
  wallStone: ['#8a93a8', '#9aa3b6', '#757f98', '#a8a49a', '#6c7590', '#b4b8c4'],
  roofRed: ['#c4572f', '#d4683a', '#b0442a', '#e08a4a', '#9a3a28', '#c95f35'],
  roofOrange: ['#d8803c', '#e8964a', '#c46a30', '#f0aa5a', '#b85c2a'],
  roofBlue: ['#4e6a9a', '#5f7fb5', '#3d5585', '#7c97c4', '#2f4570'],
  roofSlate: ['#5a5f78', '#6c7290', '#4a4e66', '#7c84a4', '#3c4058'],
  shutterBlue: ['#3c6db0', '#4f82c8', '#2d5590', '#6a9ad8'],
  shutterGreen: ['#4d8c57', '#5fa068', '#3a7044', '#76b47a'],
  shutterTeal: ['#3c8f91', '#4fa8a8', '#2c7476', '#6abcb4'],
  doorBrown: ['#6b4528', '#7d5432', '#58381f', '#8a6038'],
  doorGreen: ['#3e6e4a', '#4f8058', '#2f5a3a', '#5f9068'],
  wood: ['#8a5a33', '#9c6a3c', '#764a2a', '#b07c48', '#5f3c22'],
  trim: ['#e8e0cc', '#f4eedc', '#d8ccb0', '#c8c4c0'],
  awning: ['#f0c63c', '#f6d65a', '#e4ae2a', '#fbe27a', '#e89a2a'],
  terrace: ['#d98c3a', '#e8a04a', '#c87a2e', '#f0b85a', '#b86a2a'],
  water: ['#3f6fb0', '#5a8ad0', '#2d528f', '#7fb0e0', '#cfe3f0', '#1f3d75'],
  cypress: ['#1f3b2a', '#2d5a3a', '#173025', '#3c6b4a', '#1e3a4f', '#4b7a3e', '#0f2420'],
  foliage: ['#4f7d3b', '#679a45', '#3a6232', '#8ab450', '#2f5a48', '#a8c25a'],
  olive: ['#7a9a8a', '#8fb0a0', '#5f8a78', '#a9c2a0', '#4f7590', '#c4d2a8'],
  trunk: ['#6a4a32', '#7c5a3c', '#5a3c28', '#8a6a4a', '#4a5a6a'],
  hay: ['#e2b84a', '#f0cc66', '#c99a30', '#f5dc8a', '#b08a3a'],
  iron: ['#2a2e3a', '#3a3e4c', '#1c1e28', '#4a4e5c'],
};
export function ptex(name, o) { return strokeTex(name, P[name], o); }

// 디테일(회색) 텍스처 – 지면 위에 곱해지는 붓결
export function detailTex() {
  if (cache.has('detail')) return cache.get('detail');
  const S = 256, c = canvas(S), ctx = c.getContext('2d'), r = rand(99);
  ctx.fillStyle = '#9c9c9c'; ctx.fillRect(0, 0, S, S);
  paint(ctx, S, S, { colors: ['#7a7a7a', '#bdbdbd', '#8c8c8c', '#d6d6d6', '#6c6c6c', '#a8a8a8'], count: 2400, len: [8, 18], width: [2, 4], spread: 0.6, flow: 1, jit: 0.05 }, r);
  const t = finish(c, { srgb: false });
  cache.set('detail', t);
  return t;
}

// ---------- 알파 텍스처 (식물 등) ----------
function alphaCanvas(key, S, fn) {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(S), ctx = c.getContext('2d'), r = rand(hashStr(key));
  ctx.lineCap = 'round';
  fn(ctx, S, r);
  const t = finish(c, { repeat: false });
  cache.set(key, t);
  return t;
}
function blade(ctx, x0, y0, x1, y1, bend, w, col, a = 1) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = a;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1); ctx.stroke();
  ctx.globalAlpha = 1;
}
export function grassTuftTex() {
  return alphaCanvas('grass', 128, (ctx, S, r) => {
    const cols = ['#6fa040', '#4f8a3a', '#9cc458', '#3f7048', '#b8c860', '#5c8c6a', '#7fb04a'];
    for (let i = 0; i < 46; i++) {
      const x0 = S / 2 + (r() - 0.5) * S * 0.6, h = S * (0.4 + r() * 0.55);
      const x1 = x0 + (r() - 0.5) * S * 0.5;
      blade(ctx, x0, S, x1, S - h, (r() - 0.5) * 20, 3 + r() * 4, cols[(r() * cols.length) | 0]);
    }
  });
}
export function wildflowerTex() {
  return alphaCanvas('wildflower', 128, (ctx, S, r) => {
    const cols = ['#6fa040', '#4f8a3a', '#9cc458', '#3f7048'];
    for (let i = 0; i < 30; i++) {
      const x0 = S / 2 + (r() - 0.5) * S * 0.6, h = S * (0.35 + r() * 0.5), x1 = x0 + (r() - 0.5) * S * 0.4;
      blade(ctx, x0, S, x1, S - h, (r() - 0.5) * 16, 3 + r() * 3, cols[(r() * cols.length) | 0]);
    }
    const fl = ['#e8403a', '#f4f0e0', '#f2d040', '#d8483a', '#8a6ad0', '#f6f0f8'];
    for (let i = 0; i < 9; i++) {
      const x = S * 0.2 + r() * S * 0.6, y = S * 0.1 + r() * S * 0.45;
      ctx.fillStyle = fl[(r() * fl.length) | 0];
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + (r() - 0.5) * 8, y + (r() - 0.5) * 8, 3 + r() * 3, 0, 7); ctx.fill(); }
    }
  });
}
export function wheatTex() {
  return alphaCanvas('wheat', 128, (ctx, S, r) => {
    const stem = ['#d8b048', '#c49a3a', '#e8c868', '#b8a048', '#a8a040'];
    const ear = ['#f0c850', '#e2a830', '#f6dc80', '#d08a28', '#e8b440'];
    for (let i = 0; i < 40; i++) {
      const x0 = S / 2 + (r() - 0.5) * S * 0.7, h = S * (0.55 + r() * 0.42), x1 = x0 + (r() - 0.5) * S * 0.3;
      blade(ctx, x0, S, x1, S - h, (r() - 0.5) * 10, 2 + r() * 2, stem[(r() * stem.length) | 0]);
      blade(ctx, x1, S - h + 2, x1 + (r() - 0.5) * 6, S - h + 18 + r() * 8, 2, 5 + r() * 3, ear[(r() * ear.length) | 0]);
    }
  });
}
export function irisTex() {
  return alphaCanvas('iris', 128, (ctx, S, r) => {
    const g = ['#3f7a4a', '#2f6a48', '#5a9050', '#2a5a52'];
    for (let i = 0; i < 26; i++) {
      const x0 = S / 2 + (r() - 0.5) * S * 0.5, h = S * (0.4 + r() * 0.55), x1 = x0 + (r() - 0.5) * S * 0.35;
      blade(ctx, x0, S, x1, S - h, (r() - 0.5) * 14, 4 + r() * 4, g[(r() * g.length) | 0]);
    }
    const p = ['#4a4ab8', '#6a58c8', '#3a3a98', '#8a78d8', '#2a3a8a'];
    for (let i = 0; i < 7; i++) {
      const x = S * 0.2 + r() * S * 0.6, y = S * 0.1 + r() * S * 0.35;
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = p[(r() * p.length) | 0];
        ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * 12, y + (r() - 0.5) * 12, 5 + r() * 4, 3 + r() * 3, r() * 3, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#f0d040'; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill();
    }
  });
}
// 해바라기 아틀라스: 좌상=꽃머리, 우상=잎, 아래=줄기
export function sunflowerAtlas() {
  return alphaCanvas('sunflower', 256, (ctx, S, r) => {
    // 머리 (0..128, 0..128)
    const cx = 64, cy = 64;
    const pet = ['#f4c430', '#e8a820', '#f8d850', '#e08a20', '#fbe070'];
    for (let ring = 0; ring < 2; ring++) {
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.14 + (r() - 0.5) * 0.15;
        const r0 = 24, r1 = 54 + r() * 8 - ring * 6;
        ctx.strokeStyle = pet[(r() * pet.length) | 0]; ctx.lineWidth = 9 - ring * 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.quadraticCurveTo(cx + Math.cos(a + 0.12) * (r0 + r1) / 2, cy + Math.sin(a + 0.12) * (r0 + r1) / 2, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    const cen = ['#5a3a1a', '#7a4a20', '#3a2a14', '#8a6a2a', '#5a5a20'];
    for (let i = 0; i < 90; i++) {
      const a = r() * 7, d = Math.sqrt(r()) * 26;
      ctx.fillStyle = cen[(r() * cen.length) | 0];
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.5 + r() * 3, 0, 7); ctx.fill();
    }
    // 잎 (128..256, 0..128)
    const lf = ['#4f8a3a', '#6aa048', '#3a6a32', '#8ab450', '#2f5a3a'];
    for (let i = 0; i < 5; i++) {
      const x = 150 + r() * 80, y = 30 + r() * 70;
      ctx.fillStyle = lf[(r() * lf.length) | 0];
      ctx.beginPath(); ctx.ellipse(x, y, 22 + r() * 8, 11 + r() * 5, r() * 3, 0, 7); ctx.fill();
      ctx.strokeStyle = shade('#3a6a32', -0.2); ctx.lineWidth = 2; ctx.stroke();
    }
    // 줄기 (0..256, 128..256)
    ctx.fillStyle = '#4f7a34'; ctx.fillRect(0, 128, 256, 128);
    paint(ctx, 256, 128, { colors: ['#5f8a3a', '#3f6a2a', '#7aa048', '#4a7a3a'], count: 300, len: [8, 18], width: [3, 5], angle: Math.PI / 2, spread: 0.2, wrap: false, box: [0, 128, 256, 256] }, r);
  });
}
// 등불 후광 (고흐식 동심원)
export function haloTex() {
  // 컴퍼스로 그린 원이 아니라, 굵은 붓으로 끊어 찍은 둥근 터치들
  return alphaCanvas('halo2', 256, (ctx, S, r) => {
    const c = S / 2;
    const cols = ['#fff2a0', '#ffd250', '#ffb030', '#f8e070', '#e8f0a0', '#ffe890'];
    for (let ring = 5; ring >= 0; ring--) {
      const rad = 16 + ring * 19, n = 9 + ring * 4;
      for (let i = 0; i < n; i++) {
        if (r() < 0.18) continue;
        const a0 = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5, a1 = a0 + (0.22 + r() * 0.34) * (6 / (ring + 4));
        ctx.strokeStyle = cols[(r() * cols.length) | 0];
        ctx.globalAlpha = Math.max(0, 0.9 - ring * 0.13) * (0.55 + r() * 0.45);
        ctx.lineWidth = 10 - ring * 0.7 + r() * 3;
        ctx.beginPath(); ctx.arc(c + (r() - 0.5) * 5, c + (r() - 0.5) * 5, rad + (r() - 0.5) * 9, a0, a1); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(c, c, 0, c, c, 24);
    g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(1, 'rgba(255,230,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, 24, 0, 7); ctx.fill();
  });
}
export function glowTex() {
  return alphaCanvas('glow', 64, (ctx, S) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,200,1)'); g.addColorStop(0.3, 'rgba(240,250,140,0.6)'); g.addColorStop(1, 'rgba(200,255,120,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  });
}
// 물 위 불빛 반사 줄기
export function streakTex() {
  return alphaCanvas('streak', 128, (ctx, S, r) => {
    const cols = ['#ffd850', '#ffb030', '#fff0a0', '#f8a020'];
    for (let i = 0; i < 26; i++) {
      const y = 6 + (i / 26) * (S - 12);
      const w = (1 - i / 26) * 46 + 8;
      ctx.strokeStyle = cols[(r() * cols.length) | 0]; ctx.globalAlpha = 0.9 - i / 40;
      ctx.lineWidth = 3 + r() * 2;
      ctx.beginPath(); ctx.moveTo(S / 2 - w / 2 + (r() - 0.5) * 10, y); ctx.lineTo(S / 2 + w / 2 + (r() - 0.5) * 10, y + (r() - 0.5) * 3); ctx.stroke();
    }
  });
}
export function signTex(text) {
  return alphaCanvas('sign' + text, 256, (ctx, S) => {
    ctx.fillStyle = '#f0c63c'; ctx.fillRect(0, 96, 256, 64);
    ctx.font = 'bold 46px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2a3a7a'; ctx.fillText(text, 128, 130);
  });
}
// 이젤 위의 그리다 만 그림
export function easelCanvasTex(seed, palette) {
  const key = 'easel' + seed;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128), ctx = c.getContext('2d'), r = rand(seed);
  ctx.fillStyle = '#efe6d0'; ctx.fillRect(0, 0, 128, 128);
  paint(ctx, 128, 128, { colors: palette.sky, count: 260, len: [6, 14], width: [3, 5], spread: 0.6, flow: 1, wrap: false, box: [4, 4, 124, 64] }, r);
  paint(ctx, 128, 128, { colors: palette.land, count: 260, len: [6, 12], width: [3, 5], spread: 0.3, wrap: false, box: [4, 60, 124, 110] }, r);
  const t = finish(c, { repeat: false });
  cache.set(key, t);
  return t;
}

// 아몬드 꽃가지 (흰·분홍 꽃 + 잔가지)
export function blossomTex() {
  return alphaCanvas('blossom2', 128, (ctx, S, r) => {
    for (let i = 0; i < 3; i++) {
      const x0 = S / 2 + (r() - 0.5) * 30, y0 = S / 2 + (r() - 0.5) * 30, a = r() * 6.28, l = 30 + r() * 30;
      blade(ctx, x0, y0, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l, (r() - 0.5) * 14, 1.4 + r() * 1.2, ['#5a6a4a', '#6a5a3a', '#4a5a50'][(r() * 3) | 0]);
    }
    const cols = ['#ffffff', '#fbeef0', '#f6d8de', '#fff6e8', '#f2c8d2'];
    for (let i = 0; i < 24; i++) {
      const x = 14 + r() * 100, y = 14 + r() * 100, R = 7 + r() * 5;
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * 6.28 + r();
        ctx.fillStyle = cols[(r() * cols.length) | 0];
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.55, R * 0.4, a, 0, 7); ctx.fill();
      }
      ctx.fillStyle = r() < 0.5 ? '#e8a0a8' : '#f0d060'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    }
  });
}
// 방 벽에 걸린 작은 그림
export function wallArtTex(seed, cols) {
  const key = 'wallart' + seed;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(64), ctx = c.getContext('2d'), r = rand(seed);
  ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, 64, 64);
  paint(ctx, 64, 64, { colors: cols, count: 160, len: [5, 12], width: [3, 5], spread: 1, wrap: false }, r);
  ctx.strokeStyle = '#c89a3a'; ctx.lineWidth = 6; ctx.strokeRect(2, 2, 60, 60);
  const t = finish(c, { repeat: false });
  cache.set(key, t);
  return t;
}

// ---------- 실제 붓자국 (모양 + 물감 두께) ----------
// 4가지 붓자국을 한 장에: 흰 정도 = 물감 두께. 알파(모양)와 노멀맵(두께에 걸리는 빛)을 함께 만든다.
let _atlas;
export function strokeAtlas() {
  if (_atlas) return _atlas;
  const W = 1024, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), r = rand(77);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.lineCap = 'round';
  for (let s = 0; s < 4; s++) {
    const x0 = s * 256, nb = 13 + ((r() * 7) | 0);
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + 3, 0, 250, H); ctx.clip();
    for (let i = 0; i < nb; i++) {
      const fy = (i + 0.5) / nb, y = H * (0.12 + fy * 0.76) + (r() - 0.5) * 5, edge = Math.abs(fy - 0.5) * 2;
      const xs = x0 + 12 + r() * 22 + edge * edge * 34, xe = x0 + 244 - r() * 34 - edge * edge * 30;
      const g = Math.round(140 + r() * 115);
      ctx.strokeStyle = `rgb(${g},${g},${g})`; ctx.lineWidth = H * 0.76 / nb * 1.7;
      const wob = (r() - 0.5) * 10;
      ctx.beginPath(); ctx.moveTo(xs, y); ctx.bezierCurveTo(xs + (xe - xs) * 0.33, y + wob, xs + (xe - xs) * 0.66, y - wob, xe, y + (r() - 0.5) * 6); ctx.stroke();
      if (r() < 0.3) { // 마른 붓 틈
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 + r() * 2.5; const gx = xs + (xe - xs) * (0.45 + r() * 0.4);
        ctx.beginPath(); ctx.moveTo(gx, y + 4); ctx.lineTo(xe + 12, y + 4 + (r() - 0.5) * 4); ctx.stroke();
      }
    }
    for (let i = 0; i < 5; i++) { // 붓을 댄 자리에 뭉친 물감
      const g = 235 + r() * 20; ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath(); ctx.ellipse(x0 + 30 + r() * 40, H * (0.25 + r() * 0.5), 10 + r() * 12, 6 + r() * 8, r() * 3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  const h0 = new Float32Array(W * H), h = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) h0[i] = d[i * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // 살짝 번지게
    let a = 0, n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; a += h0[Y * W + X]; n++; }
    h[y * W + x] = a / n;
  }
  const nc = canvas(W, H), nctx = nc.getContext('2d'), nimg = nctx.createImageData(W, H), nd = nimg.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, xl = h[y * W + Math.max(0, x - 1)], xr = h[y * W + Math.min(W - 1, x + 1)], yu = h[Math.max(0, y - 1) * W + x], yd = h[Math.min(H - 1, y + 1) * W + x];
    let nx = (xl - xr) * 3.2, ny = (yd - yu) * 3.2, nz = 1; const l = Math.hypot(nx, ny, nz);
    nd[i * 4] = (nx / l * 0.5 + 0.5) * 255; nd[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; nd[i * 4 + 2] = (nz / l * 0.5 + 0.5) * 255; nd[i * 4 + 3] = 255;
    const v = Math.min(255, h[i] * 255 * 1.25); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  ctx.putImageData(img, 0, 0); nctx.putImageData(nimg, 0, 0);
  const alpha = new THREE.CanvasTexture(c), normal = new THREE.CanvasTexture(nc);
  for (const t of [alpha, normal]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; }
  return (_atlas = { alpha, normal });
}
// 붓자국은 바탕과 같은 방식으로 빛을 받되, 물감 두께가 보이도록 단계가 더 촘촘한 명암을 쓴다
let _sg;
function softGradient() {
  if (!_sg) { _sg = new THREE.DataTexture(new Uint8Array([55, 85, 120, 160, 200, 232, 250, 255]), 8, 1, THREE.RedFormat); _sg.minFilter = _sg.magFilter = THREE.LinearFilter; _sg.needsUpdate = true; }
  return _sg;
}
// 붓자국용 머티리얼: 색은 조각마다(instanceColor), 모양은 알파, 두께는 노멀맵 → 빛을 받으면 물감 결이 살아난다
export function strokeMaterial(o = {}) {
  const { alpha, normal } = strokeAtlas();
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: softGradient(), alphaMap: alpha, alphaTest: 0.4, normalMap: normal, normalScale: new THREE.Vector2(2.4, 2.4), ...o });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aAtlas;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_ALPHAMAP
        vAlphaMapUv = vec2((uv.x + aAtlas) * 0.25, uv.y);
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = vec2((uv.x + aAtlas) * 0.25, uv.y);
      #endif`);
    // 한 획 안에서도 붓털 결을 따라 밝고 어두운 줄이 생기고, 물감이 얇은 곳은 탁해진다
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      float paintH = texture2D( alphaMap, vAlphaMapUv ).g;
      float bristle = smoothstep(0.38, 0.95, paintH);
      diffuseColor.rgb *= 0.58 + 0.62 * bristle;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3,0.5,0.2))), 0.25 * (1.0 - bristle));`);
  };
  m.customProgramCacheKey = () => 'stroke2';
  return m;
}

// 인물 옷에 입히는 붓자국용: 조각 위치·색이 지오메트리에 구워져 있다 (뼈대를 따라 움직임)
let _baked;
export function strokeMaterialBaked() {
  if (_baked) return _baked;
  const { alpha, normal } = strokeAtlas();
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: softGradient(), alphaMap: alpha, alphaTest: 0.4, normalMap: normal, normalScale: new THREE.Vector2(2.0, 2.0), side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      float paintH = texture2D( alphaMap, vAlphaMapUv ).g;
      float bristle = smoothstep(0.38, 0.95, paintH);
      diffuseColor.rgb *= 0.6 + 0.6 * bristle;`);
  };
  m.customProgramCacheKey = () => 'strokeBaked';
  return (_baked = m);
}

export function poppyTex() {
  return alphaCanvas('poppy', 128, (ctx, S, r) => {
    const g = ['#5a9040', '#3f7a3a', '#7aa84a', '#2f6a40'];
    for (let i = 0; i < 26; i++) { const x0 = S / 2 + (r() - 0.5) * S * 0.6, h = S * (0.35 + r() * 0.5); blade(ctx, x0, S, x0 + (r() - 0.5) * S * 0.4, S - h, (r() - 0.5) * 16, 3 + r() * 3, g[(r() * g.length) | 0]); }
    const red = ['#e03020', '#f04a2a', '#c82018', '#f06a3a'];
    for (let i = 0; i < 8; i++) {
      const x = S * 0.15 + r() * S * 0.7, y = S * 0.08 + r() * S * 0.45;
      for (let k = 0; k < 4; k++) { ctx.fillStyle = red[(r() * red.length) | 0]; ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * 10, y + (r() - 0.5) * 8, 7 + r() * 5, 5 + r() * 4, r() * 3, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#2a1a1a'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    }
  });
}

// =====================================================================
//  모네 버전에서 추가한 재료
// =====================================================================
Object.assign(P, {
  pinkHouse: ['#e8b8b0', '#f0c8c0', '#dca8a8', '#f4d8d0', '#d8a8b8', '#f0c0a8'],
  bridgeGreen: ['#3f8a6a', '#4f9a78', '#2f7a60', '#6ab08a', '#3a7a88'],
  stoneWarm: ['#d8c8b0', '#e6d8c0', '#c0b4c0', '#a8a8c8', '#e8cfa8', '#c8a898', '#9aa0c0'],
  stoneCool: ['#a8b0c4', '#b8c0d0', '#98a0bc', '#c8c8d8', '#b0a8c0', '#8a94b0'],
  snow: ['#f4f4f8', '#e6ecf6', '#fbf6f0', '#d8e2f2', '#f8eef0', '#c8d6ec'],
  cliff: ['#e0d4b8', '#ecdfc4', '#c8bca8', '#d8c8c0', '#b8b0b8', '#f0e6cc', '#c0c4a8'],
  sand: ['#e4d2a8', '#eedcb8', '#d8c298', '#f2e6c8', '#d0c0b0', '#e0c8b0'],
  gravel: ['#d8c4b4', '#e4d0c0', '#c8b4a8', '#d0c0c8', '#e8d8c8'],
  slate: ['#6a7088', '#7a8098', '#5a6078', '#8a8aa8', '#70789a'],
  ironDark: ['#3a4058', '#4a5068', '#2c3248', '#5a5878'],
  pondWater: ['#5f8f8a', '#7aa89a', '#4f7f90', '#8fb8b0', '#6a78a8', '#a8c0b8', '#c8b8c8', '#3f6f78'],
  seaDawn: ['#7f9fb0', '#8fb0bc', '#6a8aa0', '#a8bcc0', '#9aa8b8', '#b8b0b8'],
  seaBlue: ['#5f9ac0', '#7ab0d0', '#4a84b0', '#a0c8dc', '#6aa8b8', '#c8dce4'],
  canal: ['#6aa8a8', '#84bcb8', '#5a94a8', '#a8c8c8', '#9a98c0', '#d0b8c0', '#c8d0b8'],
  thames: ['#8a90b0', '#9aa0c0', '#a8a0b8', '#c0a8b0', '#7a88a8', '#b8b0c8'],
  haystack: ['#e0a060', '#e8b878', '#c88858', '#d89a8a', '#b87a90', '#f0c890', '#d08848'],
  willow: ['#7a9a4a', '#8fb058', '#5f8a48', '#a8c068', '#6a8a6a', '#c0cc78'],
  poplar: ['#7aa04a', '#94b858', '#5f8840', '#b0c868', '#6a9060', '#d0d080'],
  parl: ['#5a5a8a', '#6a6498', '#4a4c80', '#7a6a98', '#58608a'],
  farViolet: ['#8a8ab0', '#9a98c0', '#7a7ca8', '#a8a0c0'],
  cloth: ['#f6f2ea', '#fbf8f2', '#e8e4dc', '#f0ece8'],
});
// 꽃 포기: 잎 + 주어진 색의 꽃 터치
export function flowerTex(key, cols, leaf = ['#5a9040', '#3f7a3a', '#7aa84a', '#4a8a5a']) {
  return alphaCanvas('flower' + key, 128, (ctx, S, r) => {
    for (let i = 0; i < 26; i++) { const x0 = S / 2 + (r() - 0.5) * S * 0.6, h = S * (0.3 + r() * 0.45); blade(ctx, x0, S, x0 + (r() - 0.5) * S * 0.4, S - h, (r() - 0.5) * 16, 3 + r() * 3, leaf[(r() * leaf.length) | 0]); }
    for (let i = 0; i < 16; i++) {
      const x = S * 0.12 + r() * S * 0.76, y = S * 0.08 + r() * S * 0.5;
      for (let k = 0; k < 4; k++) { ctx.fillStyle = cols[(r() * cols.length) | 0]; ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * 9, y + (r() - 0.5) * 8, 5 + r() * 5, 4 + r() * 4, r() * 3, 0, 7); ctx.fill(); }
    }
  });
}
// 수련 잎: 동글납작한 잎 몇 장 + 분홍·흰 꽃
export function lilyTex() {
  return alphaCanvas('lily', 128, (ctx, S, r) => {
    const g = ['#5f9a5a', '#7ab068', '#4a8a5a', '#8fbf70', '#6aa08a'], f = ['#fbe8ee', '#f4b8c8', '#ffffff', '#f0a0b8', '#fbf0c0'];
    for (let i = 0; i < 6; i++) {
      const x = 28 + r() * 72, y = 28 + r() * 72;
      ctx.fillStyle = g[(r() * g.length) | 0]; ctx.beginPath(); ctx.ellipse(x, y, 16 + r() * 9, 11 + r() * 6, r() * 3, 0.5, 6.4); ctx.fill();
    }
    for (let i = 0; i < 3; i++) { const x = 34 + r() * 60, y = 34 + r() * 60; for (let k = 0; k < 5; k++) { ctx.fillStyle = f[(r() * f.length) | 0]; ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * 8, y + (r() - 0.5) * 8, 5 + r() * 3, 3 + r() * 2, r() * 3, 0, 7); ctx.fill(); } }
  });
}
// 증기·연기 뭉치
export function cloudTex() {
  return alphaCanvas('cloud', 128, (ctx, S, r) => {
    for (let i = 0; i < 22; i++) {
      const x = 30 + r() * 68, y = 30 + r() * 68, R = 14 + r() * 22, g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    }
  });
}
