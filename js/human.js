import * as THREE from 'three';
import * as T from './textures.js';

// 인물: 뼈대에 피부(한 덩어리의 매끈한 몸)가 붙은 모델.
// 관절이 꺾여도 이음매가 없고, 코트 자락·치마는 다리에 연결돼 함께 움직인다.
// 셀 셰이딩(끊어지는 명암) + 남색 윤곽선으로 일러스트 속 인물처럼 그린다.

// ---------- 셀 셰이딩 재질 ----------
let _cel, _brush;
function celGradient() {
  if (!_cel) { _cel = new THREE.DataTexture(new Uint8Array([172, 200, 226, 245, 255]), 5, 1, THREE.RedFormat); _cel.minFilter = _cel.magFilter = THREE.LinearFilter; _cel.needsUpdate = true; }
  return _cel;
}
const matCache = {};
function flat(hex) {
  if (!matCache[hex]) matCache[hex] = new THREE.MeshToonMaterial({ color: hex, gradientMap: celGradient() });
  return matCache[hex];
}
function bodyMaterial() {
  if (!matCache.body) {
    _brush = T.detailTex();
    // 색은 꼭짓점마다(옷·피부 구역), 그 위에 옅은 붓결. 붓결 텍스처가 회색이라 밝기를 보정한다
    matCache.body = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: celGradient(), map: _brush, color: new THREE.Color(1.58, 1.58, 1.58) });
  }
  return matCache.body;
}
function outlineMaterial() {
  if (!matCache.outline) {
    const m = new THREE.MeshBasicMaterial({ color: 0x55558a, side: THREE.BackSide });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) + normalize( normal ) * 0.007;'); };
    m.customProgramCacheKey = () => 'figOutline';
    matCache.outline = m;
  }
  return matCache.outline;
}

// ---------- 뼈대 ----------
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16 };
const HIP_Y = 0.92, KNEE_Y = 0.50, ANKLE_Y = 0.08, THIGH = HIP_Y - KNEE_Y, SHIN = KNEE_Y - ANKLE_Y;
const REST = [
  [0, HIP_Y, 0, -1], [0, 1.06, 0, 0], [0, 1.24, 0, 1], [0, 1.49, 0, 2], [0, 1.56, 0, 3],
  [0.2, 1.43, 0, 2], [0.2, 1.15, 0, 5], [0.2, 0.89, 0, 6],
  [-0.2, 1.43, 0, 2], [-0.2, 1.15, 0, 8], [-0.2, 0.89, 0, 9],
  [0.095, HIP_Y, 0, 0], [0.095, KNEE_Y, 0, 11], [0.095, ANKLE_Y, 0, 12],
  [-0.095, HIP_Y, 0, 0], [-0.095, KNEE_Y, 0, 14], [-0.095, ANKLE_Y, 0, 15],
];

// ---------- 몸(피부) 만들기: 고리를 쌓아 만든 관들을 한 지오메트리로 ----------
class Skin {
  constructor() { this.p = []; this.c = []; this.uv = []; this.si = []; this.sw = []; this.idx = []; }
  // rings: 아래에서 위로. {y, cx, cz, rx, rz, w(theta,x)->[[bone,weight]...], col(theta)->Color, rf(theta)->반지름 배율}
  tube(rings, seg = 16, capBottom = false, capTop = false) {
    const base = this.p.length / 3, tmp = new THREE.Color();
    rings.forEach((r) => {
      for (let j = 0; j < seg; j++) {
        const th = j / seg * Math.PI * 2, k = r.rf ? r.rf(th) : 1;
        const x = (r.cx || 0) + Math.sin(th) * r.rx * k, z = (r.cz || 0) + Math.cos(th) * r.rz * k;
        this.p.push(x, r.y, z);
        tmp.copy(typeof r.col === 'function' ? r.col(th) : r.col); const n = 0.96 + Math.random() * 0.08;
        this.c.push(tmp.r * n, tmp.g * n, tmp.b * n); this.uv.push(j / seg * 3, r.y * 4);
        this.weights(typeof r.w === 'function' ? r.w(th, x) : r.w);
      }
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * seg + j, b = base + i * seg + (j + 1) % seg, c = a + seg, d = b + seg;
      this.idx.push(a, b, c, b, d, c);
    }
    const cap = (ri, top) => {
      const r = rings[ri], ci = this.p.length / 3; tmp.copy(typeof r.col === 'function' ? r.col(0) : r.col);
      this.p.push(r.cx || 0, r.y + (top ? 0.012 : -0.012), r.cz || 0); this.c.push(tmp.r, tmp.g, tmp.b); this.uv.push(0, r.y * 4);
      this.weights(typeof r.w === 'function' ? r.w(0, r.cx || 0) : r.w);
      for (let j = 0; j < seg; j++) { const a = base + ri * seg + j, b = base + ri * seg + (j + 1) % seg; if (top) this.idx.push(a, b, ci); else this.idx.push(b, a, ci); }
    };
    if (capBottom) cap(0, false); if (capTop) cap(rings.length - 1, true);
  }
  weights(w) {
    const s = w.slice(0, 4), sum = s.reduce((a, b) => a + b[1], 0) || 1, I = [0, 0, 0, 0], Wt = [0, 0, 0, 0];
    s.forEach((e, k) => { I[k] = e[0]; Wt[k] = e[1] / sum; });
    this.si.push(...I); this.sw.push(...Wt);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}
const lerp = (a, b, t) => a + (b - a) * t, clamp01 = v => Math.min(1, Math.max(0, v));
const blend = (b0, b1, t) => { t = clamp01(t); return t <= 0 ? [[b0, 1]] : t >= 1 ? [[b1, 1]] : [[b0, 1 - t], [b1, t]]; };
const front = (th, width) => { let d = Math.abs(th); if (d > Math.PI) d = Math.PI * 2 - d; return d < width; };   // 몸 앞쪽(정면 기준 ±width)

function mesh(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
const gc = {}; const G = (k, f) => gc[k] || (gc[k] = f());
function brimGeo(R) {
  const g = new THREE.CylinderGeometry(R, R * 1.02, 0.02, 40, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), k = Math.max(0, (r - 0.14) / (R - 0.14));
    p.setY(i, p.getY(i) + k * k * 0.045 * Math.sin(a * 2 + 0.6) + k * k * 0.022 + k * 0.012 * Math.sin(a * 5));
    const s = 1 + 0.04 * Math.sin(a * 3 + 1) * k; p.setX(i, x * s); p.setZ(i, z * s);
  }
  g.computeVertexNormals(); return g;
}

// look: { coat, coatLong, shirt, pants, skin, hair, beard, hat, hatColor, dress, apron, bag, lantern, scale, boots }
export function makeHuman(look) {
  const L = { coat: '#3d64a8', shirt: '#efe6cf', pants: '#a87a3a', skin: '#e8b894', hair: '#c8642a', boots: '#5a3a22', hat: 'none', ...look };
  const C = k => new THREE.Color(L[k]);
  const cSkin = C('skin'), cPants = C('pants'), cBoots = C('boots'), cShirt = C('shirt'), cTop = new THREE.Color(L.dress || L.coat), cApron = new THREE.Color('#f0ece0');
  const fem = !!L.dress, pad = fem ? 0.004 : 0.018;         // 겉옷 두께
  const sh = fem ? 0.86 : 1;                                 // 어깨 너비
  const S = new Skin();

  // --- 몸통 (골반 → 어깨 → 목 → 머리) ---
  const torsoW = y => y <= 0.95 ? [[B.hips, 1]] : y < 1.08 ? blend(B.hips, B.spine, (y - 0.95) / 0.13) : y < 1.3 ? blend(B.spine, B.chest, (y - 1.08) / 0.2) : y <= 1.47 ? [[B.chest, 1]] : y < 1.53 ? blend(B.chest, B.neck, (y - 1.47) / 0.06) : blend(B.neck, B.head, (y - 1.53) / 0.03);
  const torsoCol = y => th => {
    if (fem) return (L.apron && y < 1.1 && front(th, 0.62)) ? cApron : cTop;
    if (y > 1.0 && y < 1.43 && front(th, 0.3 - (1.43 - y) * 0.28)) return cShirt;     // 열린 코트 사이의 셔츠 (V자)
    if (y <= 1.0 && front(th, 0.34)) return cPants;                                    // 허리띠 아래로 보이는 바지
    return cTop;
  };
  const T0 = [[0.86, 0.135, 0.1], [0.92, 0.15, 0.108], [1.0, 0.146, 0.105], [1.08, 0.132, 0.096], [1.18, 0.146, 0.102], [1.3, 0.166 * sh, 0.112], [1.4, 0.176 * sh, 0.106], [1.455, 0.158 * sh, 0.09], [1.495, 0.075, 0.064]];
  S.tube(T0.map(([y, rx, rz]) => ({ y, rx: rx + pad, rz: rz + pad + (fem && y > 1.2 && y < 1.4 ? 0.012 : 0), w: torsoW(y), col: torsoCol(y) })), 18, true, false);
  S.tube([[1.47, 0.056, 0.056], [1.5, 0.05, 0.052], [1.53, 0.047, 0.05], [1.56, 0.048, 0.052]].map(([y, rx, rz]) => ({ y, rx, rz, w: torsoW(y), col: cSkin })), 12);
  // 머리: 턱이 갸름한 달걀형
  S.tube([[1.535, 0.03, 0.036, 0.012], [1.555, 0.066, 0.074, 0.01], [1.59, 0.09, 0.1, 0.006], [1.64, 0.1, 0.11, 0], [1.69, 0.098, 0.108, -0.004], [1.73, 0.08, 0.09, -0.006], [1.755, 0.048, 0.055, -0.006]]
    .map(([y, rx, rz, cz]) => ({ y, rx, rz, cz, w: [[B.head, 1]], col: cSkin })), 16, true, true);

  // --- 팔 (손목 → 어깨), 팔꿈치는 두 뼈가 섞여 부드럽게 휜다 ---
  const sleeve = fem ? cTop : cTop;
  for (const s of [1, -1]) {
    const up = s > 0 ? B.armL : B.armR, lo = s > 0 ? B.foreL : B.foreR, cx = s * 0.2 * (fem ? 0.9 : 1);
    const w = y => y <= 1.09 ? [[lo, 1]] : y < 1.21 ? blend(lo, up, (y - 1.09) / 0.12) : y < 1.4 ? [[up, 1]] : [[up, 0.7], [B.chest, 0.3]];
    S.tube([[0.9, 0.036, 0.034], [0.98, 0.043, 0.04], [1.08, 0.048, 0.045], [1.15, 0.047, 0.046], [1.22, 0.052, 0.05], [1.33, 0.06, 0.057], [1.41, 0.064, 0.06], [1.455, 0.045, 0.045]]
      .map(([y, rx, rz]) => ({ y, cx, rx: rx + pad * 0.7, rz: rz + pad * 0.7, w: w(y), col: y < 0.905 ? cSkin : sleeve })), 12, true, true);
  }
  // --- 다리 (발목 → 엉덩이) ---
  for (const s of [1, -1]) {
    const th = s > 0 ? B.thighL : B.thighR, sn = s > 0 ? B.shinL : B.shinR, cx = s * 0.095;
    const w = y => y <= 0.42 ? [[sn, 1]] : y < 0.58 ? blend(sn, th, (y - 0.42) / 0.16) : y < 0.84 ? [[th, 1]] : [[th, 0.65], [B.hips, 0.35]];
    const loose = fem ? 0.85 : 1.16;   // 헐렁한 바지
    S.tube([[0.08, 0.05, 0.055], [0.17, 0.052, 0.056], [0.28, 0.066, 0.068], [0.42, 0.06, 0.062], [0.5, 0.064, 0.066], [0.6, 0.074, 0.076], [0.76, 0.086, 0.088], [0.9, 0.09, 0.092]]
      .map(([y, rx, rz]) => ({ y, cx, rx: rx * (y > 0.2 ? loose : 1.05), rz: rz * (y > 0.2 ? loose : 1.05), w: w(y), col: y < 0.19 ? cBoots : cPants })), 12, true, true);
  }
  // --- 코트 자락 / 치마: 골반과 양쪽 다리에 나눠 붙어서 걸으면 따라 흔들리고, 앉으면 무릎에서 늘어진다 ---
  const drapeW = (y) => (th, x) => {
    const side = clamp01(x / 0.11 * 0.5 + 0.5), t = clamp01((HIP_Y - y) / THIGH);
    if (y >= KNEE_Y) { const k = t * 0.82; return [[B.hips, 1 - k], [B.thighL, k * side], [B.thighR, k * (1 - side)]]; }
    const u = clamp01((KNEE_Y - y) / SHIN) * 0.9;
    return [[B.hips, 0.14], [B.thighL, 0.86 * (1 - u) * side], [B.thighR, 0.86 * (1 - u) * (1 - side)], [side > 0.5 ? B.shinL : B.shinR, 0.86 * u]];
  };
  if (L.coatLong && !fem) {
    S.tube([[0.5, 0.215, 0.17], [0.62, 0.2, 0.156], [0.78, 0.178, 0.132], [0.9, 0.166, 0.122], [0.94, 0.168, 0.126]]
      .map(([y, rx, rz]) => ({ y, rx, rz, w: drapeW(y), col: th => front(th, 0.34) ? cPants : cTop, rf: th => front(th, 0.3) ? 0.6 : front(th, 0.4) ? 0.85 : 1 })), 20);
  }
  if (fem) {
    S.tube([[0.1, 0.3, 0.27], [0.3, 0.262, 0.232], [0.5, 0.222, 0.19], [0.7, 0.182, 0.146], [0.86, 0.158, 0.118], [0.94, 0.152, 0.11]]
      .map(([y, rx, rz]) => ({ y, rx, rz, w: drapeW(y), col: th => (L.apron && front(th, 0.62)) ? cApron : cTop })), 20);
  }

  const geo = S.build();
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const bones = REST.map(() => new THREE.Bone());
  REST.forEach(([x, y, z, par], i) => { if (par < 0) bones[i].position.set(x, y, z); else { bones[i].position.set(x - REST[par][0], y - REST[par][1], z - REST[par][2]); bones[par].add(bones[i]); } });
  const skeleton = new THREE.Skeleton(bones);
  const skin = new THREE.SkinnedMesh(geo, bodyMaterial()); skin.castShadow = true; skin.receiveShadow = true; skin.frustumCulled = false;
  skin.add(bones[0]); body.add(skin); skin.updateMatrixWorld(true); skin.bind(skeleton);
  const line = new THREE.SkinnedMesh(geo, outlineMaterial()); line.frustumCulled = false; line.visible = false; body.add(line);   // 모네: 윤곽선 없음 line.bind(skeleton, skin.bindMatrix);

  // --- 얼굴·머리카락·모자 (머리뼈에 붙는다) ---
  const head = bones[B.head], hy = 0.085;   // 머리 중심 높이(머리뼈 기준)
  const eyeG = G('eye', () => new THREE.SphereGeometry(0.011, 8, 6));
  for (const s of [-1, 1]) {
    const e = mesh(eyeG, flat('#1c2140'), s * 0.037, hy + 0.012, 0.097, head); e.scale.set(1, 1.25, 0.5);
    const br = mesh(G('brow', () => new THREE.BoxGeometry(0.034, 0.007, 0.008)), flat(L.hair || '#3a2a1a'), s * 0.038, hy + 0.036, 0.101, head); br.rotation.z = -s * 0.12; br.rotation.y = s * 0.3;
    mesh(G('ear', () => new THREE.SphereGeometry(0.02, 8, 6)), flat(L.skin), s * 0.099, hy - 0.002, 0.0, head).scale.set(0.45, 1, 0.7);
  }
  const nose = mesh(G('nose', () => new THREE.ConeGeometry(0.015, 0.044, 6)), flat(L.skin), 0, hy - 0.012, 0.113, head); nose.rotation.x = Math.PI / 2 + 0.55;
  if (!L.beard) mesh(G('mouth', () => new THREE.BoxGeometry(0.03, 0.005, 0.006)), flat('#8a4a3a'), 0, hy - 0.048, 0.097, head);
  if (L.hair) {
    const hm = flat(L.hair), hr = mesh(G('hair', () => new THREE.SphereGeometry(0.108, 16, 12)), hm, 0, hy + 0.03, -0.04, head); hr.scale.set(1.02, 0.98, 1.0);
    for (const s of [-1, 1]) mesh(G('sideburn', () => new THREE.SphereGeometry(0.03, 8, 6)), hm, s * 0.093, hy - 0.01, 0.012, head).scale.set(0.5, 1.5, 1);
    if (fem || L.hat === 'bun') mesh(G('bun', () => new THREE.SphereGeometry(0.055, 10, 8)), hm, 0, hy + 0.06, -0.11, head);
  }
  if (L.beard) {
    const bm = flat(L.beard), b = mesh(G('beard', () => new THREE.SphereGeometry(0.075, 14, 10)), bm, 0, hy - 0.058, 0.04, head); b.scale.set(1.12, 0.92, 0.86);
    const mu = mesh(G('mous', () => new THREE.CapsuleGeometry(0.014, 0.05, 3, 6)), bm, 0, hy - 0.034, 0.103, head); mu.rotation.z = Math.PI / 2;
  }
  const hat = new THREE.Group(); hat.position.y = 0.062; head.add(hat);
  if (L.hat === 'straw') {
    const m = flat(L.hatColor || '#e0b850');
    const brim = mesh(G('brim', () => brimGeo(0.29)), m, 0, 0.12, 0, hat); brim.rotation.x = -0.1; brim.material = G('strawDS' + (L.hatColor || ''), () => { const d = m.clone(); d.side = THREE.DoubleSide; return d; });
    mesh(G('crown', () => new THREE.LatheGeometry([[0.001, 0], [0.128, 0], [0.124, 0.07], [0.112, 0.118], [0.066, 0.14], [0.001, 0.144]].map(p => new THREE.Vector2(p[0], p[1])), 18)), m, 0, 0.125, -0.008, hat);
    mesh(G('band', () => new THREE.CylinderGeometry(0.13, 0.131, 0.03, 18)), flat('#7a4a26'), 0, 0.142, -0.008, hat);
  } else if (L.hat === 'cap') {
    mesh(G('cap', () => new THREE.LatheGeometry([[0.001, 0], [0.112, 0], [0.116, 0.085], [0.104, 0.11], [0.001, 0.112]].map(p => new THREE.Vector2(p[0], p[1])), 16)), flat(L.hatColor || '#2a3f78'), 0, 0.085, 0, hat);
    const v = mesh(G('visor', () => new THREE.CylinderGeometry(0.08, 0.08, 0.01, 12, 1, false, -Math.PI / 2, Math.PI)), flat('#1a1a22'), 0, 0.092, 0.07, hat); v.rotation.x = 0.15;
  } else if (L.hat === 'bonnet') {
    // 두건: 뒤통수와 정수리만 감싸고 앞머리·얼굴은 드러난다
    mesh(G('bonnet', () => new THREE.SphereGeometry(0.118, 14, 10)), flat(L.hatColor || '#f2ede0'), 0, 0.05, -0.062, hat).scale.set(1.0, 0.93, 1.02);
  } else if (L.hat === 'bowler') {
    const m = flat(L.hatColor || '#22222c');
    mesh(G('bowl', () => new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), m, 0, 0.1, 0, hat);
    mesh(G('bbrim', () => brimGeo(0.165)), m, 0, 0.1, 0, hat);
  } else if (L.hat === 'kepi') {
    mesh(G('kepi', () => new THREE.CylinderGeometry(0.092, 0.11, 0.13, 14)), flat(L.hatColor || '#c83a2a'), 0, 0.145, -0.008, hat).rotation.x = -0.14;
  }
  // --- 손 · 신발 · 소품 ---
  for (const s of [1, -1]) {
    mesh(G('hand', () => new THREE.SphereGeometry(0.042, 10, 8)), flat(L.skin), 0, -0.035, 0.004, bones[s > 0 ? B.handL : B.handR]).scale.set(0.8, 1.3, 0.62);
    const ft = bones[s > 0 ? B.footL : B.footR];
    mesh(G('boot', () => new THREE.SphereGeometry(0.066, 12, 8)), flat(L.boots), 0, -0.035, 0.05, ft).scale.set(0.92, 0.68, 1.75);
    mesh(G('sole', () => new THREE.BoxGeometry(0.105, 0.02, 0.23)), flat('#2a1e18'), 0, -0.07, 0.05, ft);
  }
  if (L.bag) {
    const bag = mesh(G('bag', () => new THREE.CapsuleGeometry(0.095, 0.1, 4, 10)), flat('#8a5228'), -0.215, -0.07, 0.03, bones[B.hips]); bag.scale.set(0.42, 1, 1.1); bag.rotation.x = Math.PI / 2;
    mesh(G('bagflap', () => new THREE.BoxGeometry(0.03, 0.11, 0.23)), flat('#6a3c1e'), -0.262, -0.02, 0.03, bones[B.hips]);
    for (const z of [0.128, -0.118]) { const st = mesh(G('strap', () => new THREE.BoxGeometry(0.04, 0.6, 0.014)), flat('#6a3c1e'), 0.0, 0.03, z, bones[B.chest]); st.rotation.z = (z > 0 ? -1 : 1) * 0.66; }
  }
  if (L.lantern) mesh(G('lantern', () => new THREE.BoxGeometry(0.11, 0.15, 0.11)), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.8, 0.7) }), 0, -0.16, 0, bones[B.handR]);
  if (L.parasol) {   // 양산: 든 손에서 위로 뻗은 대와 둥근 갓
    const pg = new THREE.Group(); pg.position.set(-0.2, 1.08, 0.3); pg.rotation.set(-0.2, 0, -0.12); bones[B.chest].add(pg);   // 몸통에 붙여 늘 머리 위에 곧게 선다 (손은 대를 잡는 자세)
    mesh(G('pstick', () => new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6)), flat('#7a5a3a'), 0, -0.5, 0, pg);
    const cm = G('pcan' + (L.parasolColor || ''), () => { const d = flat(L.parasolColor || '#f4f2ea').clone(); d.side = THREE.DoubleSide; return d; });
    const can = mesh(G('pcanopy', () => new THREE.ConeGeometry(0.62, 0.22, 16, 1, true)), cm, 0, -0.08, 0, pg);
  }
  root.scale.setScalar(L.scale || 1);

  // =====================================================================
  //  동작: 자세 값을 정하고 → 부드럽게 따라가고 → 뼈에 적용
  // =====================================================================
  const st = { phase: Math.random() * 6, t: Math.random() * 20, onStep: null, land: 0, wasAir: false, lean: Math.random() < 0.5 ? 1 : -1, leanT: 6 + Math.random() * 8 };
  const K = ['py', 'px', 'pz', 'pyaw', 'proll', 'ptilt', 'sx', 'sy', 'sz', 'tl', 'tr', 'kl', 'kr', 'fl', 'fr', 'tlz', 'trz', 'al', 'ar', 'alz', 'arz', 'el', 'er', 'hx', 'hy', 'hz', 'hatx'];
  const cur = {}; for (const k of K) cur[k] = 0; cur.py = HIP_Y;
  const legExtent = (t, k) => THIGH * Math.cos(t) + SHIN * Math.cos(t + k) + ANKLE_Y;   // 골반에서 발바닥까지의 높이

  function update(dt, s) {
    st.t += dt; const t = st.t;
    // py: null이면 디딘 발이 땅에 닿도록 자동으로 계산
    const g = { py: null, px: 0, pz: 0, pyaw: 0, proll: 0, ptilt: 0, sx: 0, sy: 0, sz: 0, tl: 0, tr: 0, kl: 0.05, kr: 0.05, fl: null, fr: null, tlz: 0.02, trz: -0.02, al: 0.04, ar: 0.04, alz: 0.1, arz: -0.1, el: -0.18, er: -0.18, hx: 0, hy: s.lookYaw || 0, hz: 0, hatx: 0 };
    const air = s.mode === 'air';
    if (st.wasAir && !air) st.land = 1;
    st.wasAir = air; st.land = Math.max(0, st.land - dt * 3.5);
    let rate = 9;
    switch (s.mode) {
      case 'walk': {
        rate = 15;
        const v = Math.max(0.2, s.speed), run = clamp01((v - 2.6) / 1.6);
        const amp = Math.min(0.82, 0.2 + v * 0.17);                       // 다리가 벌어지는 각
        const stepLen = 2 * (THIGH + SHIN) * Math.sin(amp) * (0.95 + run * 0.35);
        const prev = st.phase;
        st.phase += dt * v / stepLen * Math.PI;                          // 보폭에 맞춰 걸음 수를 정한다 → 발이 미끄러지지 않는다
        if (st.onStep && Math.floor(prev / Math.PI) !== Math.floor(st.phase / Math.PI)) st.onStep();
        const p = Math.sin(st.phase), c = Math.cos(st.phase);
        // 넓적다리: 앞뒤로. 무릎: 발을 앞으로 가져올 때 접히고, 디딜 때는 살짝만 굽는다
        g.tl = -p * amp - run * 0.12; g.tr = p * amp - run * 0.12;
        const swing = (cc) => cc > 0 ? Math.pow(cc, 0.75) * (0.85 + run * 0.75) * Math.min(1, amp * 2) : (-cc) * 0.1;
        g.kl = 0.08 + swing(c); g.kr = 0.08 + swing(-c);
        // 발: 디딘 발은 바닥과 나란히, 뒤로 뻗을 때는 발끝으로 민다
        g.fl = -(g.tl + g.kl) * 0.8 + Math.max(0, -p) * 0.25; g.fr = -(g.tr + g.kr) * 0.8 + Math.max(0, p) * 0.25;
        // 골반: 내딛는 쪽이 앞으로 돌고, 발을 든 쪽이 조금 내려가고, 디딘 발 쪽으로 체중이 실린다
        g.pyaw = -p * 0.11 * (0.5 + amp); g.proll = -c * 0.045; g.px = -c * 0.022; g.ptilt = 0.03 + run * 0.1;
        // 윗몸은 골반과 반대로 비틀리고, 디딘 발 쪽으로 살짝 기운다
        g.sy = p * 0.2 * (0.5 + amp); g.sz = c * 0.035; g.sx = 0.03 + run * 0.14;
        // 팔: 다리와 반대로. 앞으로 갈 때 팔꿈치가 더 접힌다
        const aa = amp * (0.7 + run * 0.5);
        g.al = p * aa; g.ar = -p * aa; g.alz = 0.09 + run * 0.08; g.arz = -0.09 - run * 0.08;
        g.el = -0.22 - Math.max(0, -p) * 0.45 * (0.5 + amp) - run * 1.05; g.er = -0.22 - Math.max(0, p) * 0.45 * (0.5 + amp) - run * 1.05;
        // 머리는 흔들리지 않고 앞을 본다
        g.hy += -g.sy * 0.75 - g.pyaw * 0.9; g.hx = -g.sx * 0.6 - g.ptilt * 0.5; g.hz = -g.sz * 0.6;
        g.hatx = Math.sin(st.phase * 2) * 0.02;
        break;
      }
      case 'air': {
        rate = 11; const up = (s.vy ?? 0) > 0;
        g.py = HIP_Y;
        if (up) { g.tl = -1.0; g.kl = 1.4; g.tr = -0.1; g.kr = 0.5; g.fl = 0.5; g.fr = 0.3; }
        else { g.tl = -0.5; g.kl = 0.55; g.tr = 0.12; g.kr = 0.25; g.fl = 0.1; g.fr = 0.2; }
        g.al = -0.75; g.alz = 0.7; g.ar = -0.2; g.arz = -0.8; g.el = -0.6; g.er = -0.4; g.sx = 0.1; g.hx = up ? -0.15 : 0.12; g.hatx = up ? 0.1 : -0.14;
        break;
      }
      case 'sit':
        g.py = (s.seatH ?? 0.5) + 0.09; g.tl = -1.47; g.tr = -1.43; g.kl = 1.45; g.kr = 1.52; g.fl = 0.02; g.fr = -0.05; g.tlz = 0.07; g.trz = -0.07;
        g.al = -0.42; g.ar = -0.38; g.el = -0.75; g.er = -0.8; g.alz = 0.05; g.arz = -0.05;
        g.ptilt = -0.08; g.sx = 0.16 + Math.sin(t * 1.5) * 0.012; g.hx = -0.1 + Math.sin(t * 0.37) * 0.06; g.hy += Math.sin(t * 0.23) * 0.4; break;
      case 'ground':
        g.py = 0.2; g.tl = -1.45; g.tr = -1.3; g.kl = 0.15; g.kr = 0.6; g.fl = 0.3; g.fr = 0.1; g.al = 0.5; g.ar = 0.45; g.alz = 0.3; g.arz = -0.3; g.el = -0.45; g.er = -0.45;
        g.ptilt = -0.25; g.sx = -0.2; g.hx = -0.3; break;
      case 'work':
        g.ptilt = 0.45; g.sx = 0.5 + Math.sin(t * 1.6) * 0.07; g.tl = -0.42; g.tr = -0.05; g.kl = 0.5; g.kr = 0.25;
        g.al = -1.15 + Math.sin(t * 3) * 0.3; g.ar = -1.05 - Math.sin(t * 3) * 0.3; g.el = g.er = -0.35; g.hx = -0.35; g.sy = Math.sin(t * 1.5) * 0.14; break;
      case 'kneel':
        g.py = 0.47; g.tl = g.tr = -0.3; g.kl = g.kr = 1.85; g.fl = g.fr = 0.9; g.ptilt = 0.25; g.sx = 0.45; g.sy = Math.sin(t * 2) * 0.1;
        g.al = -1.0 + Math.sin(t * 4) * 0.22; g.ar = -1.0 - Math.sin(t * 4) * 0.22; g.el = g.er = -0.4; g.hx = -0.25; break;
      default: {
        // 서 있기: 한쪽 다리에 체중을 싣고(짝다리), 숨 쉬고, 가끔 발을 바꾼다
        rate = 4.5;
        st.leanT -= dt; if (st.leanT < 0) { st.lean = -st.lean; st.leanT = 7 + Math.random() * 9; }
        const w = st.lean, br = Math.sin(t * 1.55);
        g.px = -w * 0.028; g.proll = w * 0.05; g.sz = -w * 0.045; g.pyaw = w * 0.05; g.sy = -w * 0.03;
        if (w > 0) { g.tl = -0.16; g.kl = 0.3; g.tlz = 0.07; g.tr = 0.02; g.kr = 0.02; }   // 왼쪽 다리를 풀어 살짝 굽힌다
        else { g.tr = -0.16; g.kr = 0.3; g.trz = -0.07; g.tl = 0.02; g.kl = 0.02; }
        g.sx = -0.02 + br * 0.012; g.ptilt = 0.01;
        g.al = 0.05 + br * 0.015; g.ar = 0.05 - br * 0.015; g.el = -0.2 - br * 0.02; g.er = -0.2 + br * 0.02; g.alz = 0.1 + br * 0.008; g.arz = -0.1 - br * 0.008;
        g.hy += Math.sin(t * 0.29) * 0.3 + w * 0.04; g.hx = Math.sin(t * 0.43) * 0.05; g.hz = w * 0.03;
        if (s.mode === 'talk') { g.ar = -0.55 - Math.max(0, Math.sin(t * 2.1)) * 0.45; g.er = -1.0 - Math.sin(t * 2.1) * 0.15; g.arz = -0.14; g.hx = Math.sin(t * 2.6) * 0.045; g.sy += Math.sin(t * 1.2) * 0.06; }
        else if (s.mode === 'paint') { g.ar = -1.3 + Math.sin(t * 2.4) * 0.12; g.arz = -0.22 + Math.sin(t * 1.7) * 0.1; g.er = -0.55; g.al = -0.6; g.el = -1.25; g.hy += Math.sin(t * 0.6) * 0.12; }
        else {
          const cyc = (t + 4) % 16;
          if (s.skyLook && cyc > 9 && cyc < 13.5) {            // 고개 들어 하늘 보기 (낮에는 손차양)
            g.hx = -0.55; g.hy *= 0.3; g.sx = -0.1;
            if (!s.night || s.night < 0.5) { g.ar = -2.5; g.arz = -0.5; g.er = -1.5; }
          }
        }
      }
    }
    if (L.parasol && s.mode !== 'work' && s.mode !== 'ground' && s.mode !== 'kneel') { g.ar = -1.7; g.arz = -0.24; g.er = -0.85; }   // 양산을 든 팔
    if (st.land > 0 && !air) { const l = st.land * st.land; g.kl += 0.6 * l; g.kr += 0.6 * l; g.tl -= 0.3 * l; g.tr -= 0.3 * l; g.sx += 0.18 * l; g.ptilt += 0.12 * l; }
    // 부드럽게 따라가기
    const k = 1 - Math.exp(-dt * rate);
    for (const key of K) {
      let target = g[key];
      if (key === 'fl' && target === null) target = -(g.tl + g.kl) * 0.85;      // 발바닥은 바닥과 나란히
      if (key === 'fr' && target === null) target = -(g.tr + g.kr) * 0.85;
      if (key === 'py') continue;
      cur[key] += (target - cur[key]) * k;
    }
    // 골반 높이: 서거나 걸을 때는 디딘 발이 바닥에 닿게
    const pyT = g.py !== null ? g.py : Math.max(legExtent(cur.tl, cur.kl), legExtent(cur.tr, cur.kr)) - (st.land > 0 && !air ? 0 : 0.004);
    cur.py += (pyT - cur.py) * (g.py !== null ? k : Math.min(1, dt * 22));
    const b = bones;
    b[B.hips].position.set(cur.px, cur.py, cur.pz); b[B.hips].rotation.set(cur.ptilt, cur.pyaw, cur.proll);
    b[B.spine].rotation.set(cur.sx * 0.45, cur.sy * 0.4, cur.sz * 0.5); b[B.chest].rotation.set(cur.sx * 0.55, cur.sy * 0.6, cur.sz * 0.5);
    b[B.neck].rotation.set(cur.hx * 0.4, cur.hy * 0.35, cur.hz * 0.4); b[B.head].rotation.set(cur.hx * 0.6, Math.max(-0.8, Math.min(0.8, cur.hy * 0.65)), cur.hz * 0.6);
    b[B.thighL].rotation.set(cur.tl - cur.ptilt, 0, cur.tlz - cur.proll); b[B.thighR].rotation.set(cur.tr - cur.ptilt, 0, cur.trz - cur.proll);
    b[B.shinL].rotation.x = cur.kl; b[B.shinR].rotation.x = cur.kr; b[B.footL].rotation.x = cur.fl; b[B.footR].rotation.x = cur.fr;
    b[B.armL].rotation.set(cur.al, 0, cur.alz); b[B.armR].rotation.set(cur.ar, 0, cur.arz);
    b[B.foreL].rotation.x = cur.el; b[B.foreR].rotation.x = cur.er;
    hat.rotation.x = cur.hatx;
  }
  return { root, body, update, st };
}
