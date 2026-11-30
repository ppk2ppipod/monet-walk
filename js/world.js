import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';

export const U = { time: { value: 0 } };

// ---------------- 노이즈 / 지형 ----------------
function h2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, y) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 4; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / 0.9375;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (dx, dz, s) => Math.exp(-(dx * dx + dz * dz) / (2 * s * s));
function rectMask(x, z, x0, x1, z0, z1, f) {
  return smooth(x0 - f, x0, x) * (1 - smooth(x1, x1 + f, x)) * smooth(z0 - f, z0, z) * (1 - smooth(z1, z1 + f, z));
}

// ---------------- 지형: 지베르니 일대 ----------------
export function riverX(z) { return 78 + 5 * Math.sin(z * 0.02) + 3 * Math.sin(z * 0.05 + 1.3); }
export const POND = { x: 0, z: 6, rx: 14, rz: 6, bx: -9 };      // 수련 연못 (bx: 일본식 다리의 x)
export const HOUSE = { x: 0, z: -80 };
export const LUNCH = { x: -18, z: -60 };                        // 점심 식사
export const CAMILLE = { x: 15, z: -67 };                       // 정원의 카미유
export const HILL = { x: -64, z: -118 };                        // 양산을 든 여인
export const POPPY = { x: -98, z: 12 };
export const HAY = { x: 0, z: 104 };
export const POPLAR = { z0: -152, z1: -62 };
// 지형 밖의 별도 무대들 (서로 보이지 않을 만큼 멀리)
export const HARBOR = { x: 600, y: 90, z: 0 }, CATH = { x: -600, y: 90, z: 0 }, SNOW = { x: -600, y: 90, z: -600 }, STATION = { x: 0, y: 90, z: -700 };
export const ETRETAT = { x: -600, y: 90, z: 600 }, VENICE = { x: 600, y: 90, z: 600 }, LONDON = { x: 600, y: 90, z: -600 }, BLVD = { x: 0, y: 90, z: 700 }, TROUVILLE = { x: 1200, y: 90, z: 0 };
export const pondE = (x, z) => Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);

export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm2(x * 0.012 + 3.1, z * 0.012 - 1.7) - 0.45) * 8 * smooth(40, 95, r);
  h += 9 * gauss(x - HILL.x, z - HILL.z, 20);
  h += 5 * gauss(x - (POPPY.x - 22), z - POPPY.z, 34);
  h += smooth(150, 195, r) * (20 + fbm2(x * 0.02, z * 0.02) * 30);
  h *= 1 - 0.9 * rectMask(x, z, -44, 44, 62, 146, 12);
  h *= 1 - 0.92 * rectMask(x, z, -36, 36, -96, 26, 10);
  const pb = smooth(0.85, 1.28, pondE(x, z));
  h = h * pb + (1 - pb) * (-1.6);
  const dr = Math.abs(x - riverX(z)), bank = smooth(5.5, 10, dr);
  return h * bank + (1 - bank) * (-2.4);
}
const inRect = (x, z, x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1;
export const isGarden = (x, z) => inRect(x, z, -32, 32, -72, -14);
export const isPath = (x, z) => (Math.abs(x) < 1.7 && z > -74 && z < -6) || (Math.abs(z + 40) < 1.2 && Math.abs(x) < 31) || (Math.abs(z + 14) < 1.3 && Math.abs(x) < 31) || (Math.abs(z + 73) < 1.6 && Math.abs(x) < 31) || Math.abs(pondE(x, z) - 1.5) < 0.1;
export const isHayField = (x, z) => inRect(x, z, -42, 42, 64, 146);
export const isPoppy = (x, z) => Math.hypot(x - POPPY.x, (z - POPPY.z) * 0.85) < 33;
export const isStreet = isPath;                       // (공용 코드가 쓰는 이름)
export const isWheat = () => false, isSunflower = () => false;

// ---------------- 붓자국 레이어: 표면에 실제로 붙는 물감 조각들 ----------------
class StrokeLayer {
  constructor() { this.m = []; this.c = []; this.a = []; }
  // p: 위치, n: 표면 법선, t: 붓이 지나간 방향, len/wid: 크기(m), col: 색, off: 표면에서 띄우는 정도
  add(px, py, pz, nx, ny, nz, tx, ty, tz, len, wid, col, off) {
    const d = tx * nx + ty * ny + tz * nz; tx -= d * nx; ty -= d * ny; tz -= d * nz;
    let l = Math.hypot(tx, ty, tz);
    if (l < 1e-4) { tx = ny; ty = -nx; tz = 0; l = Math.hypot(tx, ty, tz); if (l < 1e-4) { tx = 1; ty = 0; tz = 0; l = 1; } }
    tx /= l; ty /= l; tz /= l;
    let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    // 모네: 한 방향으로 흐르는 긴 획 대신, 방향이 제각각인 짧고 도톰한 색점
    const thin = wid / len < 0.27;   // 일부러 가늘게 그은 것(멀리 선 사람 등)은 모양을 지킨다
    { const ja = (Math.random() - 0.5) * (thin ? 0.2 : 1.2), c = Math.cos(ja), sn = Math.sin(ja), ux = tx * c + bx * sn, uy = ty * c + by * sn, uz = tz * c + bz * sn; tx = ux; ty = uy; tz = uz; bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx; }
    if (!thin) { len *= 0.7; wid = Math.max(wid, len * 0.68); }
    // 색을 섞지 않고 나란히 찍는다: 어두운 곳엔 보라·파랑, 밝은 곳엔 분홍·연노랑 점이 섞여 든다
    let cr = col.r, cg = col.g, cb = col.b;
    if (Math.random() < 0.16) { const L = 0.3 * cr + 0.6 * cg + 0.1 * cb, f = L < 0.22 ? [0.36, 0.32, 0.70] : Math.random() < 0.5 ? [1.0, 0.72, 0.78] : [1.0, 0.92, 0.62], k = 0.38; cr += (f[0] - cr) * k; cg += (f[1] - cg) * k; cb += (f[2] - cb) * k; }
    cr += (1 - cr) * 0.08; cg += (1 - cg) * 0.08; cb += (1 - cb) * 0.09; col = { r: cr, g: cg, b: cb };
    this.m.push(tx * len, ty * len, tz * len, 0, bx * wid, by * wid, bz * wid, 0, nx, ny, nz, 0, px + nx * off, py + ny * off, pz + nz * off, 1);
    this.c.push(col.r, col.g, col.b); this.a.push((Math.random() * 4) | 0);
  }
  get count() { return this.a.length; }
  build(mat) {
    const n = this.a.length; if (!n) return null;
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aAtlas', new THREE.InstancedBufferAttribute(new Float32Array(this.a), 1));
    const mesh = new THREE.InstancedMesh(g, mat, n);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.m), 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.c), 3);
    mesh.receiveShadow = true; mesh.computeBoundingSphere();
    this.m = this.c = this.a = null;
    return mesh;
  }
}
// 머티리얼의 붓터치 텍스처에서 색 몇 개를 뽑아 팔레트로 쓴다
const palCache = new Map();
function palOf(mat) {
  if (palCache.has(mat)) return palCache.get(mat);
  let pal = null; const img = mat.map && mat.map.image;
  if (img && img.getContext) {
    const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data; pal = [];
    for (let i = 0; i < 18; i++) { const k = ((Math.random() * img.width * img.height) | 0) * 4; if (d[k + 3] < 200) continue; pal.push(new THREE.Color().setRGB(d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, THREE.SRGBColorSpace)); }
    if (!pal.length) pal = null;
  }
  palCache.set(mat, pal); return pal;
}
const _tc = new THREE.Color(), _violet = new THREE.Color('#8a86c8'), _rose = new THREE.Color('#f0b4c0'), _sunl = new THREE.Color('#fbe9a8');
function strokeColor(pal, r) {
  _tc.copy(pal[(r() * pal.length) | 0]).offsetHSL((r() - 0.5) * 0.09, (r() - 0.5) * 0.2, (r() - 0.5) * 0.16);
  const q = r(); if (q < 0.06) _tc.lerp(_violet, 0.45); else if (q < 0.11) _tc.lerp(_rose, 0.4); else if (q < 0.15) _tc.lerp(_sunl, 0.4);   // 보랏빛 그림자 · 장밋빛 · 햇빛 노랑
  return _tc;
}
// 지오메트리 표면에서 점 n개 뽑기 (넓이에 비례)
export function sampleGeo(geo, n, r) {
  const P = geo.attributes.position, I = geo.index, tc = I ? I.count / 3 : P.count / 3, cum = new Float32Array(tc);
  const A = new THREE.Vector3(), B2 = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const tri = (t) => { const a = I ? I.getX(t * 3) : t * 3, b = I ? I.getX(t * 3 + 1) : t * 3 + 1, c = I ? I.getX(t * 3 + 2) : t * 3 + 2; A.fromBufferAttribute(P, a); B2.fromBufferAttribute(P, b); C.fromBufferAttribute(P, c); };
  let tot = 0; for (let t = 0; t < tc; t++) { tri(t); tot += e1.subVectors(B2, A).cross(e2.subVectors(C, A)).length() * 0.5; cum[t] = tot; }
  const out = []; out.area = tot;
  for (let i = 0; i < n; i++) {
    const x = r() * tot; let lo = 0, hi = tc - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; }
    tri(lo); let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const nrm = e1.subVectors(B2, A).cross(e2.subVectors(C, A)).normalize();
    out.push([A.x + (B2.x - A.x) * u + (C.x - A.x) * v, A.y + (B2.y - A.y) * u + (C.y - A.y) * v, A.z + (B2.z - A.z) * u + (C.z - A.z) * v, nrm.x, nrm.y, nrm.z]);
  }
  return out;
}

// ---------------- 기하 빌더 (병합 + 손그림 흔들림) ----------------
class Builder {
  constructor() { this.b = new Map(); }
  tri(m, a, b, c, ctr) {
    if (ctr) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const gx = (a[0] + b[0] + c[0]) / 3 - ctr[0], gy = (a[1] + b[1] + c[1]) / 3 - ctr[1], gz = (a[2] + b[2] + c[2]) / 3 - ctr[2];
      if (nx * gx + ny * gy + nz * gz < 0) { const t = b; b = c; c = t; }
    }
    let k = this.b.get(m); if (!k) { k = []; this.b.set(m, k); }
    k.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }
  quad(m, a, b, c, d, ctr) { this.tri(m, a, b, c, ctr); this.tri(m, a, c, d, ctr); }
  // T: local->world
  box(m, Tf, x0, x1, y0, y1, z0, z1, skipBottom = true) {
    const P = [];
    for (let i = 0; i < 8; i++) P.push(Tf(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0));
    const ctr = Tf((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const F = [[0, 2, 6, 4], [1, 5, 7, 3], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
    if (!skipBottom) F.push([0, 4, 5, 1]);
    for (const f of F) this.quad(m, P[f[0]], P[f[1]], P[f[2]], P[f[3]], ctr);
  }
  pyramid(m, Tf, x0, x1, z0, z1, y0, y1) {
    const a = Tf(x0, y0, z0), b = Tf(x1, y0, z0), c = Tf(x1, y0, z1), d = Tf(x0, y0, z1), top = Tf((x0 + x1) / 2, y1, (z0 + z1) / 2);
    const ctr = Tf((x0 + x1) / 2, y0 + (y1 - y0) * 0.3, (z0 + z1) / 2);
    this.tri(m, a, b, top, ctr); this.tri(m, b, c, top, ctr); this.tri(m, c, d, top, ctr); this.tri(m, d, a, top, ctr);
  }
  build(group, { uvScale = 3.2, wobble = 0.07, shadow = true, strokes = null, rnd = Math.random, density = 9, big = 1, indoor = false } = {}) {
    for (const [mat, arr] of this.b) {
      const pos = new Float32Array(arr);
      if (wobble > 0) {
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2];
          const k = Math.min(1, Math.max(0, y / 1.5)) * wobble;
          pos[i] += k * (Math.sin(y * 1.3 + z * 0.7 + x * 0.2) + 0.6 * Math.sin(z * 2.1 + x * 1.7));
          pos[i + 2] += k * (Math.sin(y * 1.1 + x * 0.8 - z * 0.3) + 0.6 * Math.sin(x * 2.3 - z * 1.3));
          pos[i + 1] += k * 0.4 * Math.sin(x * 1.9 + z * 1.4);
        }
      }
      const uv = new Float32Array(pos.length / 3 * 2);
      for (let t = 0; t < pos.length; t += 9) {
        const ax = pos[t], ay = pos[t + 1], az = pos[t + 2];
        const ux = pos[t + 3] - ax, uy = pos[t + 4] - ay, uz = pos[t + 5] - az, vx = pos[t + 6] - ax, vy = pos[t + 7] - ay, vz = pos[t + 8] - az;
        const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
        for (let j = 0; j < 3; j++) {
          const x = pos[t + j * 3], y = pos[t + j * 3 + 1], z = pos[t + j * 3 + 2];
          const o = (t / 3 + j) * 2;
          if (ny >= nx && ny >= nz) { uv[o] = x / uvScale; uv[o + 1] = z / uvScale; }
          else if (nx >= nz) { uv[o] = z / uvScale; uv[o + 1] = y / uvScale; }
          else { uv[o] = x / uvScale; uv[o + 1] = y / uvScale; }
        }
      }
      if (strokes && palOf(mat)) {
        const pal = palOf(mat);
        for (let t = 0; t < pos.length; t += 9) {
          const ax = pos[t], ay = pos[t + 1], az = pos[t + 2], ux = pos[t + 3] - ax, uy = pos[t + 4] - ay, uz = pos[t + 5] - az, vx = pos[t + 6] - ax, vy = pos[t + 7] - ay, vz = pos[t + 8] - az;
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l2 = Math.hypot(nx, ny, nz), area = l2 * 0.5;
          const sc = indoor ? 0.42 : 1;
          if (area < 0.3 * sc * sc) continue;
          nx /= l2; ny /= l2; nz /= l2;
          const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz)), hmin = 2 * area / longest;
          const maxLen = Math.min(1.25 * Math.sqrt(area), Math.max(0.09, hmin * 0.62)), nominal = 0.77 * sc * big;
          const fn = area * density / (sc * sc) * (sc < 1 ? 0.75 : 1) * Math.min(4, Math.pow(Math.max(1, nominal / maxLen), 1.6)); let cnt = Math.floor(fn) + (rnd() < fn % 1 ? 1 : 0);
          while (cnt-- > 0) {
            let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
            const x = ax + ux * a + vx * b, y = ay + uy * a + vy * b, z = az + uz * a + vz * b;
            let tx, ty, tz;
            if (Math.abs(ny) > 0.93) { const an = noise2(x * 0.18, z * 0.18) * 6.283 + (rnd() - 0.5) * 0.7; tx = Math.cos(an); ty = 0; tz = Math.sin(an); }   // 바닥·천장: 흐르는 방향
            else if (rnd() < 0.22) { tx = -nz + (rnd() - 0.5) * 0.4; ty = (rnd() - 0.5) * 0.4; tz = nx + (rnd() - 0.5) * 0.4; }                                  // 가끔 가로 붓질
            else { tx = (rnd() - 0.5) * 1.3; ty = 1; tz = (rnd() - 0.5) * 1.3; }                                                                                // 벽·지붕: 위아래 붓질
            const len = Math.min(maxLen, (0.5 + rnd() * 0.4) * sc * big), wid = Math.min(len * 0.62, (0.22 + rnd() * 0.12) * sc * big);
            strokes.add(x, y, z, nx, ny, nz, tx, ty, tz, len, wid, strokeColor(pal, rnd), (0.008 + rnd() * 0.04) * sc);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.b.clear();
  }
}
const ID = (x, y, z) => [x, y, z];
function makeT(x, y0, z, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return (lx, ly, lz) => [x + lx * c + lz * s, y0 + ly, z - lx * s + lz * c];
}

// ---------------- 바람(흔들림) 셰이더 주입 ----------------
export function windify(mat, amp) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time; sh.uniforms.uWind = { value: amp };
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 wp = vec2(modelMatrix[3][0], modelMatrix[3][2]);
      #ifdef USE_INSTANCING
        wp += vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #endif
      float hh = max(position.y, 0.0);
      float sw = sin(uTime*1.7 + wp.x*0.21 + wp.y*0.13) + 0.45*sin(uTime*3.1 + wp.x*0.5 - wp.y*0.3);
      transformed.x += sw * uWind * hh*hh;
      transformed.z += cos(uTime*1.3 + wp.y*0.17 + wp.x*0.05) * uWind * 0.55 * hh*hh;`);
  };
  mat.customProgramCacheKey = () => 'wind' + amp;
  return mat;
}

function instanced(geo, mat, list, { cast = false, receive = true } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const d = new THREE.Object3D();
  list.forEach((p, i) => {
    d.position.set(p.x, p.y, p.z); d.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    d.scale.set(p.sx ?? p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
  });
  m.count = list.length;
  m.castShadow = cast; m.receiveShadow = receive; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  return m;
}
function crossQuad(w, h, n = 3) {
  const parts = [];
  for (let i = 0; i < n; i++) { const a = new THREE.PlaneGeometry(w, h); a.translate(0, h / 2, 0); a.rotateY(i * Math.PI / n); parts.push(a); }
  const g = mergeGeometries(parts);
  const no = g.attributes.normal; for (let i = 0; i < no.count; i++) no.setXYZ(i, 0, 1, 0);
  return g;
}


// =====================================================================
export function buildWorld(scene, opt = {}) {
  // lite(TV 모드): 붓자국·식물 개수를 줄이고 대신 붓을 굵게. 모네는 붓 터치가 짧고 통통하다
  const LQ = !!opt.lite, DEN = LQ ? 0.4 : 1, BIG = LQ ? 1.25 : 0.8;
  const W = { colliders: [], seats: {}, interact: [], doors: [{ x: 0, z: -72, fx: 0, fz: -76 }], lamps: [], lights: [], anim: [], blockers: [], groups: {}, zones: [] };
  const root = new THREE.Group(); scene.add(root);
  const r = T.rand(1840);

  // ---------- 충돌 ----------
  const GRID = 8, grid = new Map(), tall = [];
  function addCol(c) {
    if (c.type === 'box') { c.cos = Math.cos(c.rot || 0); c.sin = Math.sin(c.rot || 0); }
    W.colliders.push(c);
    const R = (c.type === 'box' ? Math.hypot(c.hw, c.hd) : c.r) + 1;
    for (let gx = Math.floor((c.x - R) / GRID); gx <= Math.floor((c.x + R) / GRID); gx++)
      for (let gz = Math.floor((c.z - R) / GRID); gz <= Math.floor((c.z + R) / GRID); gz++) {
        const k = gx + ',' + gz; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(c);
      }
    if (c.top > 2.2 && c.type === 'box') tall.push(c);
  }
  const STEP = 0.45;
  W.resolve = (p, rad, feetY) => {
    const list = grid.get(Math.floor(p.x / GRID) + ',' + Math.floor(p.z / GRID)) || [];
    for (let it = 0; it < 2; it++) for (const c of list) {
      if (feetY >= c.top - STEP) continue;
      if (c.type === 'box') {
        const dx = p.x - c.x, dz = p.z - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        const ax = Math.abs(lx), az = Math.abs(lz);
        if (ax > c.hw + rad || az > c.hd + rad) continue;
        const px = c.hw + rad - ax, pz = c.hd + rad - az;
        let nlx = lx, nlz = lz;
        if (px < pz) nlx = Math.sign(lx || 1) * (c.hw + rad); else nlz = Math.sign(lz || 1) * (c.hd + rad);
        p.x = c.x + nlx * c.cos + nlz * c.sin; p.z = c.z - nlx * c.sin + nlz * c.cos;
      } else {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
        if (d >= c.r + rad) continue;
        const k = (c.r + rad) / (d || 1e-3);
        p.x = c.x + dx * k; p.z = c.z + dz * k;
      }
    }
    const rx = riverX(p.z), dr = p.x - rx;
    if (feetY < 70 && Math.abs(dr) < 7.4) p.x = rx + Math.sign(dr || 1) * 7.4;
    if (feetY < 70) for (const f of W.blockers) f(p);
    const rr = Math.hypot(p.x, p.z); if (rr > 172 && feetY < 70) { p.x *= 172 / rr; p.z *= 172 / rr; }
  };
  W.support = (x, z, feetY) => {
    let s = terrainH(x, z);
    const list = grid.get(Math.floor(x / GRID) + ',' + Math.floor(z / GRID)) || [];
    for (const c of list) {
      if (feetY < c.top - STEP) continue;
      if (c.type === 'box') {
        const dx = x - c.x, dz = z - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) <= c.hw + 0.15 && Math.abs(lz) <= c.hd + 0.15) s = Math.max(s, c.top);
      } else if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.15) s = Math.max(s, c.top);
    }
    return s;
  };
  // 카메라 가림 검사 (높은 건물 박스 대상)
  W.camBlock = (A, B) => {
    let best = 1;
    for (const c of tall) {
      if (Math.hypot(c.x - A.x, c.z - A.z) > 30) continue;
      const ax = A.x - c.x, az = A.z - c.z, bx = B.x - c.x, bz = B.z - c.z;
      const lax = ax * c.cos - az * c.sin, laz = ax * c.sin + az * c.cos;
      const lbx = bx * c.cos - bz * c.sin, lbz = bx * c.sin + bz * c.cos;
      const dx = lbx - lax, dz = lbz - laz;
      let t0 = 0, t1 = 1, ok = true;
      for (const [o, d, h] of [[lax, dx, c.hw], [laz, dz, c.hd]]) {
        if (Math.abs(d) < 1e-6) { if (Math.abs(o) > h) { ok = false; break; } continue; }
        let ta = (-h - o) / d, tb = (h - o) / d; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
      }
      if (!ok || t0 <= 0) continue;
      const y = A.y + (B.y - A.y) * t0;
      if (y < c.top + 0.5 && t0 < best) best = t0;
    }
    return best;
  };


  // ---------- 재료 ----------
  const M = {};
  for (const k of Object.keys(T.P)) M[k] = T.toon(T.ptex(k, { angle: k.startsWith('roof') ? 0 : Math.PI / 2, spread: 0.8, len: [7, 15], width: [4, 7] }));
  for (const k of ['roofRed', 'roofOrange', 'roofBlue', 'roofSlate', 'slate', 'awning', 'cloth']) M[k].side = THREE.DoubleSide;
  const winLit = new THREE.MeshBasicMaterial({ color: 0x4a5a7c }), winDark = new THREE.MeshBasicMaterial({ color: 0x566488 });
  const B = new Builder();
  const SL = { build: new StrokeLayer(), trees: new StrokeLayer() };
  const strokeMat = T.strokeMaterial();
  const tx_ = (key, hexes, o) => T.toon(T.strokeTex(key, hexes, { spread: 0.8, len: [7, 15], width: [4, 7], ...o }));
  const pal = (...h) => h.map(x => new THREE.Color(x)), PP = k => T.P[k].map(h => new THREE.Color(h));
  const flatM = hex => new THREE.MeshToonMaterial({ color: hex, gradientMap: T.gradientMap() });
  const add = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  // 일반 메시 표면에 붓 터치 입히기
  const strokeMesh = (mesh, n, len = 0.5, dir = 'v', L = SL.build, palette = null) => {
    const pl = palette || palOf(mesh.material); if (!pl) return;
    mesh.updateMatrix(); const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrix), v = new THREE.Vector3(), nn = new THREE.Vector3();
    for (const p of sampleGeo(mesh.geometry, Math.round(n * DEN), r)) {
      v.set(p[0], p[1], p[2]).applyMatrix4(mesh.matrix); nn.set(p[3], p[4], p[5]).applyMatrix3(nm).normalize();
      const ln = len * (0.7 + r() * 0.6) * (LQ ? 1.4 : 1);
      if (dir === 'h') L.add(v.x, v.y, v.z, nn.x, nn.y, nn.z, -nn.z + (r() - 0.5) * 0.5, (r() - 0.5) * 0.4, nn.x + (r() - 0.5) * 0.5, ln, ln * 0.55, strokeColor(pl, r), 0.004 + r() * 0.03 * len);
      else L.add(v.x, v.y, v.z, nn.x, nn.y, nn.z, (r() - 0.5) * 0.8, 1, (r() - 0.5) * 0.8, ln, ln * 0.55, strokeColor(pl, r), 0.004 + r() * 0.03 * len);
    }
  };
  // 물 위의 가로 붓 터치
  const waterDabs = (L, x0, x1, z0, z1, y, pl, n, axis = 'x', k = 1) => {
    for (let i = 0, N = Math.round(n * DEN); i < N; i++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), ln = (0.5 + r() * 0.8) * BIG * 1.5 * k;
      L.add(x, y, z, 0, 1, 0, axis === 'x' ? 1 : (r() - 0.5) * 0.25, 0, axis === 'x' ? (r() - 0.5) * 0.25 : 1, ln, ln * (0.22 + r() * 0.12), strokeColor(pl, r), 0.004 + r() * 0.03);
    }
  };
  // 멀리 보이는 사람: 붓 한 획
  const dabPerson = (L, x, y, z, nx, nz, pl, h = 1.6) => { const s = 0.85 + r() * 0.3; L.add(x, y + h * s * 0.5, z, nx, 0, nz, 0, 1, 0, h * s, 0.42 * s, strokeColor(pl, r), 0); };
  const floor = (Bq, mat, cx, y, cz, hw, hd) => { Bq.box(mat, ID, cx - hw, cx + hw, y - 1, y, cz - hd, cz + hd); addCol({ type: 'box', x: cx, z: cz, hw, hd, top: y }); };
  const seaPlane = (g, mat, x, y, z, rep = 120) => { mat.map.repeat.set(rep, rep); const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); W.anim.push((dt) => { if (g.visible) mat.map.offset.x += dt * 0.02; }); return m; };
  const chair = (Bq, cx, y, cz, th, id, sc = 1) => {
    const Tf = makeT(cx, y, cz, th);
    Bq.box(M.hay, Tf, -0.23 * sc, 0.23 * sc, 0.44 * sc, 0.5 * sc, -0.23 * sc, 0.23 * sc);
    Bq.box(M.wood, Tf, -0.23 * sc, 0.23 * sc, 0.5 * sc, 1.05 * sc, -0.27 * sc, -0.21 * sc);
    for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) Bq.box(M.wood, Tf, (a - 0.03) * sc, (a + 0.03) * sc, 0, 0.44 * sc, (b - 0.03) * sc, (b + 0.03) * sc);
    addCol({ type: 'circle', x: cx, z: cz, r: 0.3 * sc, top: y + 0.5 * sc });
    if (id) W.seats[id] = { id, x: cx, z: cz, y: y + 0.52 * sc, th, kind: 'chair' };
  };
  const bench = (Bq, id, x, y0, z, th, mat = M.bridgeGreen) => {
    const Tf = makeT(x, y0, z, th);
    Bq.box(mat, Tf, -0.95, 0.95, 0.42, 0.5, -0.25, 0.25); Bq.box(mat, Tf, -0.95, 0.95, 0.55, 1.0, -0.3, -0.24);
    for (const a of [-0.8, 0.8]) Bq.box(M.ironDark, Tf, a - 0.05, a + 0.05, 0, 0.42, -0.22, 0.22);
    addCol({ type: 'box', x, z, hw: 0.95, hd: 0.28, rot: th, top: y0 + 0.5 });
    for (const [k, lx] of [[0, -0.45], [1, 0.45]]) { const p = Tf(lx, 0, 0.02); W.seats[id + k] = { id: id + k, x: p[0], z: p[2], y: y0 + 0.5, th, kind: 'bench' }; }
  };
  const boat = (Bq, cx, y, cz, th, hull, deck, Lb = 4.6, mast = true) => {
    const Tf = makeT(cx, y, cz, th);
    const bowT = Tf(0, 1.05, Lb / 2), sternT = Tf(0, 0.85, -Lb / 2), pT = Tf(0.85, 0.82, 0.2), sT = Tf(-0.85, 0.82, 0.2), bowB = Tf(0, 0.05, Lb / 2 - 0.6), sternB = Tf(0, 0.05, -Lb / 2 + 0.45), pB = Tf(0.45, 0, 0), sB = Tf(-0.45, 0, 0), ctr = Tf(0, 0.45, 0);
    Bq.quad(hull, bowT, pT, pB, bowB, ctr); Bq.quad(hull, pT, sternT, sternB, pB, ctr); Bq.quad(hull, bowT, sT, sB, bowB, ctr); Bq.quad(hull, sT, sternT, sternB, sB, ctr);
    const dn = Tf(0, -6, 0), d1 = Tf(0, 0.9, Lb / 2 - 0.15), d2 = Tf(0.78, 0.68, 0.2), d3 = Tf(0, 0.72, -Lb / 2 + 0.12), d4 = Tf(-0.78, 0.68, 0.2);
    Bq.tri(deck, d1, d2, d3, dn); Bq.tri(deck, d1, d3, d4, dn);
    if (mast) { Bq.box(M.wood, Tf, -0.05, 0.05, 0.65, 4.4, 0.45, 0.55); Bq.box(M.wood, Tf, -0.03, 0.03, 3.7, 3.77, -1.3, 1.7); }
    addCol({ type: 'box', x: cx, z: cz, hw: 0.9, hd: Lb / 2, rot: th, top: y + 1.0 });
    return Tf;
  };
  // 무대 하나 = 그룹 하나(건물 + 붓 터치). 그 그림을 볼 때만 켠다
  const makeSet = (id, fn) => {
    const g = new THREE.Group(), Bq = new Builder(), L = new StrokeLayer();
    fn(Bq, L, g);
    Bq.build(g, { strokes: L, rnd: r, density: 10 * DEN, big: BIG });
    const m = L.build(strokeMat); if (m) g.add(m);
    g.visible = false; root.add(g); W.groups[id] = g; return g;
  };

  // ---------- 집 ----------
  function house(o) {
    const { x, z, w, d, floors = 2, th = 0 } = o;
    const HB = o.B || B;
    const y0 = o.y0 ?? (terrainH(x, z) - (o.sink ?? 0.25));
    const Tf = makeT(x, y0, z, th);
    const h = floors * 3 + 0.5 + (o.sink ? o.sink - 0.25 : 0), rh = o.rh ?? d * 0.32;
    const wall = o.wall, roof = o.roof, sh = o.shutter, door = o.door ?? M.doorBrown;
    HB.box(M.trim, Tf, -w / 2 - 0.1, w / 2 + 0.1, 0, 0.6, -d / 2 - 0.1, d / 2 + 0.1);
    HB.box(wall, Tf, -w / 2, w / 2, 0, h, -d / 2, d / 2);
    const ox = 0.3, oz = 0.55, ctr = Tf(0, h, 0);
    // 지붕 경사
    const fl = Tf(-w / 2 - ox, h - 0.05, d / 2 + oz), fr = Tf(w / 2 + ox, h - 0.05, d / 2 + oz), rl = Tf(-w / 2 - ox, h + rh, 0), rr2 = Tf(w / 2 + ox, h + rh, 0);
    const bl = Tf(-w / 2 - ox, h - 0.05, -d / 2 - oz), br = Tf(w / 2 + ox, h - 0.05, -d / 2 - oz);
    HB.quad(roof, fl, fr, rr2, rl, ctr); HB.quad(roof, bl, br, rr2, rl, ctr);
    const wc = Tf(0, h * 0.5, 0);
    HB.tri(wall, Tf(-w / 2, h, d / 2), Tf(-w / 2, h, -d / 2), Tf(-w / 2, h + rh, 0), wc);
    HB.tri(wall, Tf(w / 2, h, d / 2), Tf(w / 2, h, -d / 2), Tf(w / 2, h + rh, 0), wc);
    if (!o.noChimney) { const cx = (r() - 0.5) * w * 0.6; HB.box(M.wallStone, Tf, cx - 0.35, cx + 0.35, h + rh * 0.3, h + rh + 0.9, -d * 0.22 - 0.35, -d * 0.22 + 0.35); }
    const ws = o.winScale ?? 1;
    const win = (face, lx, ly) => {
      const ww = 0.85 * ws, wh = 1.2 * ws * (o.winTall ?? 1);
      const lit = r() < 0.62 ? winLit : winDark;
      if (face === 'f' || face === 'b') {
        const s = face === 'f' ? 1 : -1, zf = s * d / 2;
        HB.box(o.glass || lit, Tf, lx - ww / 2, lx + ww / 2, ly - wh / 2, ly + wh / 2, Math.min(zf, zf + s * 0.05), Math.max(zf, zf + s * 0.05));
        if (sh) { HB.box(sh, Tf, lx - ww / 2 - 0.45, lx - ww / 2 - 0.02, ly - wh / 2, ly + wh / 2, Math.min(zf, zf + s * 0.1), Math.max(zf, zf + s * 0.1)); HB.box(sh, Tf, lx + ww / 2 + 0.02, lx + ww / 2 + 0.45, ly - wh / 2, ly + wh / 2, Math.min(zf, zf + s * 0.1), Math.max(zf, zf + s * 0.1)); }
        HB.box(M.trim, Tf, lx - ww / 2 - 0.1, lx + ww / 2 + 0.1, ly - wh / 2 - 0.14, ly - wh / 2, Math.min(zf, zf + s * 0.16), Math.max(zf, zf + s * 0.16));
      } else {
        const s = face === 'r' ? 1 : -1, xf = s * w / 2;
        HB.box(o.glass || lit, Tf, Math.min(xf, xf + s * 0.05), Math.max(xf, xf + s * 0.05), ly - wh / 2, ly + wh / 2, lx - ww / 2, lx + ww / 2);
        if (sh) { HB.box(sh, Tf, Math.min(xf, xf + s * 0.1), Math.max(xf, xf + s * 0.1), ly - wh / 2, ly + wh / 2, lx - ww / 2 - 0.45, lx - ww / 2 - 0.02); HB.box(sh, Tf, Math.min(xf, xf + s * 0.1), Math.max(xf, xf + s * 0.1), ly - wh / 2, ly + wh / 2, lx + ww / 2 + 0.02, lx + ww / 2 + 0.45); }
      }
    };
    const n = Math.max(1, Math.floor((w - 0.8) / 2.4));
    let doorLx = null;
    for (let f = 0; f < floors; f++) {
      const ly = 0.6 + f * 3 + 1.55;
      for (let i = 0; i < n; i++) {
        const lx = -w / 2 + (i + 0.5) * w / n;
        if (f === 0 && !o.noDoor && i === Math.floor(n / 2)) { doorLx = lx; continue; }
        if (!(f === 0 && o.noFrontGround)) win('f', lx, ly);
        if (!o.noBack) win('b', lx, ly);
      }
      if (d > 6.5 && !o.noSide) { win('l', 0, ly); win('r', 0, ly); }
    }
    if (doorLx !== null) {
      HB.box(door, Tf, doorLx - 0.6, doorLx + 0.6, 0.3, 2.6, d / 2, d / 2 + 0.1);
      HB.box(M.trim, Tf, doorLx - 0.8, doorLx + 0.8, 2.6, 2.8, d / 2, d / 2 + 0.14);
      HB.box(M.wallStone, Tf, doorLx - 0.9, doorLx + 0.9, 0, 0.3, d / 2, d / 2 + 0.6);
      const dp = Tf(doorLx, 0, d / 2 + 1.2);
      W.doors.push({ x: dp[0], z: dp[2], fx: Tf(doorLx, 0, d / 2)[0], fz: Tf(doorLx, 0, d / 2)[2] });
    }
    addCol({ type: 'box', x, z, hw: w / 2 + 0.1, hd: d / 2 + 0.1, rot: th, top: y0 + h + rh });
    return { Tf, h, doorLx, y0 };
  }

  // =====================================================================
  //  지베르니 일대 (하나의 지형)
  // =====================================================================
  // ---------- 지면 ----------
  {
    const S = 2048, c = T.canvas(S), ctx = c.getContext('2d');
    const toPx = v => (v + 200) * S / 400, toW = p => p / S * 400 - 200, box = (x0, z0, x1, z1) => [toPx(x0), toPx(z0), toPx(x1), toPx(z1)];
    const dab = { len: [3, 8], width: [4, 7], spread: 1, wrap: false };
    ctx.fillStyle = '#88b262'; ctx.fillRect(0, 0, S, S);
    T.paint(ctx, S, S, { ...dab, colors: ['#8fbf60', '#7aaa54', '#a8cc70', '#6a9a5a', '#c0d480', '#80b080', '#9ab0d0', '#d8d890', '#b0c8a0'], count: 130000 }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#9aa4c8', '#8a98c0', '#b0b8d4', '#a8c0a8', '#c0b0cc', '#90b0a0'], count: 46000, len: [6, 14], region: (x, y, rr) => Math.hypot(toW(x), toW(y)) > 150 + rr() * 25 }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#a8b868', '#e89ab0', '#b890d8', '#f0b060', '#88b860', '#f0e080', '#d07060', '#98c088'], count: 46000, box: box(-34, -74, 34, -12), region: (x, y) => isGarden(toW(x), toW(y)) }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#e0c080', '#d8b070', '#ecd098', '#d8a8a0', '#c8b0c8', '#e8d8a8', '#c8c080'], count: 80000, box: box(-46, 60, 46, 150), region: (x, y) => isHayField(toW(x), toW(y)) }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#a8c060', '#90b058', '#c0d078', '#e04a38', '#f06048', '#88a868', '#d8d880'], count: 60000, box: box(-136, -26, -60, 50), region: (x, y) => isPoppy(toW(x), toW(y)) }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#b8d070', '#d0dc88', '#98c060', '#e8e090', '#a0c890', '#c8d0e8'], count: 26000, box: box(-92, -146, -36, -90), region: (x, y) => Math.hypot(toW(x) - HILL.x, toW(y) - HILL.z) < 26 }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#6a9a7a', '#8aa870', '#5a8a80', '#a0b888', '#7a90a8'], count: 30000, box: box(56, -200, 100, 200), region: (x, y) => Math.abs(toW(x) - riverX(toW(y))) < 12 }, r);
    T.paint(ctx, S, S, { ...dab, colors: ['#6a9a7a', '#8ab080', '#5a8a80', '#a8c0a0', '#8090b0'], count: 8000, box: box(-22, -6, 22, 18), region: (x, y) => pondE(toW(x), toW(y)) < 1.42 }, r);
    T.paint(ctx, S, S, { ...dab, colors: T.P.gravel, count: 34000, len: [2, 5], region: (x, y) => isPath(toW(x), toW(y)) }, r);
    const gpix = ctx.getImageData(0, 0, S, S).data;
    W.groundColor = (x, z, out) => { const px = Math.max(0, Math.min(S - 1, toPx(x) | 0)), py = Math.max(0, Math.min(S - 1, toPx(z) | 0)), k = (py * S + px) * 4; return out.setRGB(gpix[k] / 255, gpix[k + 1] / 255, gpix[k + 2] / 255, THREE.SRGBColorSpace); };
    const gt = new THREE.CanvasTexture(c); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
    const geo = new THREE.PlaneGeometry(400, 400, 220, 220); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, terrainH(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const gm = T.toon(gt), detail = T.detailTex();
    gm.onBeforeCompile = (sh) => { sh.uniforms.tDetail = { value: detail }; sh.fragmentShader = 'uniform sampler2D tDetail;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n vec3 dtl = texture2D(tDetail, vMapUv*120.0).rgb; diffuseColor.rgb *= mix(vec3(1.0), dtl*1.62, 0.5);`); };
    gm.customProgramCacheKey = () => 'ground';
    const ground = new THREE.Mesh(geo, gm); ground.receiveShadow = true; root.add(ground);
  }

  // ---------- 수련 연못 · 일본식 다리 ----------
  {
    const pm = tx_('pondW', T.P.pondWater, { angle: 0, spread: 0.2 }); pm.map.repeat.set(9, 4);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), pm); pond.scale.set(POND.rx * 1.2, 1, POND.rz * 1.2); pond.position.set(POND.x, -0.45, POND.z); pond.receiveShadow = true; root.add(pond);
    W.anim.push((dt) => { pm.map.offset.x += dt * 0.006; });
    W.blockers.push(p => {
      const e = pondE(p.x, p.z); if (e >= 1.14) return;
      if (Math.abs(p.x - POND.bx) < 0.95 || (p.x > POND.x + 6.5 && Math.abs(p.z - POND.z) < 0.9)) return;   // 다리 위, 나무 잔교 위
      const k = 1.14 / Math.max(e, 0.05); p.x = POND.x + (p.x - POND.x) * k; p.z = POND.z + (p.z - POND.z) * k;
    });
    // 수련
    const pads = [];
    for (let i = 0; i < (LQ ? 130 : 330); i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 0.98, x = POND.x + Math.cos(a) * d * POND.rx, z = POND.z + Math.sin(a) * d * POND.rz;
      if (x > POND.x + 6 && Math.abs(z - POND.z) < 1.6) continue;
      pads.push({ x, y: -0.435 + r() * 0.01, z, s: 0.7 + r() * 0.9, ry: r() * 6.283 });
    }
    root.add(instanced(new THREE.CircleGeometry(0.66, 12).rotateX(-Math.PI / 2), T.toon(T.lilyTex(), { alphaTest: 0.5 }), pads));
    // 일본식 다리 (초록 아치)
    const bx = POND.bx, zc = POND.z, half = 6.5, N = 12, hw = 0.9, gm = M.bridgeGreen;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, z0 = zc - half + t0 * 2 * half, z1 = zc - half + t1 * 2 * half, y = 0.05 + 1.3 * Math.sin(Math.PI * (t0 + t1) / 2);
      B.box(M.wood, ID, bx - hw, bx + hw, y - 0.16, y, z0, z1, false);
      addCol({ type: 'box', x: bx, z: (z0 + z1) / 2, hw, hd: (z1 - z0) / 2, top: y });
      for (const s of [-1, 1]) {
        const px = bx + s * (hw + 0.04);
        B.box(gm, ID, px - 0.05, px + 0.05, y - 0.2, y + 1.02, z0 - 0.05, z0 + 0.05);
        B.box(gm, ID, px - 0.045, px + 0.045, y + 0.92, y + 1.03, z0, z1); B.box(gm, ID, px - 0.03, px + 0.03, y + 0.48, y + 0.56, z0, z1);
      }
    }
    for (const s of [-1, 1]) for (const zz of [zc - half - 0.3, zc + half + 0.3]) B.box(gm, ID, bx + s * 0.94 - 0.07, bx + s * 0.94 + 0.07, -0.4, 1.2, zz - 0.07, zz + 0.07);
    // 연못 동쪽의 작은 나무 잔교 (다리를 바라보는 자리)
    B.box(M.wood, ID, POND.x + 7.2, POND.x + 17.5, -0.2, 0.06, POND.z - 0.8, POND.z + 0.8);
    addCol({ type: 'box', x: POND.x + 12.35, z: POND.z, hw: 5.15, hd: 0.8, top: 0.06 });
    bench(B, 'pond', POND.x + 6, terrainH(POND.x + 6, POND.z + 10.6), POND.z + 10.6, Math.PI);
    W.interact.push({ kind: 'say', x: POND.x + 9, z: POND.z, r: 1.6, label: '수련 들여다보기', text: '잎 사이로 하늘이 비친다. 구름이 물 위를 천천히 지나간다.' });
  }

  // ---------- 정원: 집 · 꽃길 · 장미 아치 ----------
  house({ x: HOUSE.x, z: HOUSE.z, w: 32, d: 8, th: 0, floors: 2, wall: M.pinkHouse, roof: M.slate, shutter: M.shutterGreen, door: M.doorGreen });
  for (let z = -20; z >= -68; z -= 8) {
    for (const s of [-1, 1]) B.box(M.bridgeGreen, ID, s * 1.9 - 0.05, s * 1.9 + 0.05, 0, 3.0, z - 0.05, z + 0.05);
    B.box(M.bridgeGreen, ID, -1.95, 1.95, 3.0, 3.1, z - 0.05, z + 0.05);
    const rp = pal('#f0a0b8', '#fbd0dc', '#e8708a', '#7aa858', '#5a9048', '#fbe8ec');
    for (let i = 0; i < (LQ ? 22 : 60); i++) {
      const t = r(), a = t * Math.PI, x = Math.cos(a) * 1.95 * (t < 0.2 || t > 0.8 ? 1 : 1), y = t < 0.25 ? r() * 3 : t > 0.75 ? r() * 3 : 3.05 + r() * 0.3, xx = t < 0.25 ? -1.9 : t > 0.75 ? 1.9 : (r() - 0.5) * 3.8;
      SL.build.add(xx + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.4, 0, 0, r() < 0.5 ? 1 : -1, r() - 0.5, r() - 0.5, 0, 0.32 * BIG, 0.22 * BIG, strokeColor(rp, r), 0.05 + r() * 0.2);
    }
  }
  {
    // 꽃밭: 색 띠가 줄지어 있다
    const tex = [T.flowerTex('warm', ['#f06a30', '#f4a030', '#e83a2a', '#f8c840']), T.flowerTex('pink', ['#f4a8c0', '#fbe0e8', '#e87aa0', '#ffffff']), T.flowerTex('violet', ['#7a6ad0', '#9a8ae0', '#5a58b8', '#c0b0f0']), T.flowerTex('yellow', ['#f8e060', '#f4c838', '#fbf0a0', '#f0a838']), T.flowerTex('red', ['#e03a30', '#f05a40', '#c82a28', '#f48060'])];
    const lists = tex.map(() => []);
    for (let i = 0; i < (LQ ? 2200 : 5200); i++) {
      const x = (r() - 0.5) * 62, z = -72 + r() * 58;
      if (!isGarden(x, z) || isPath(x, z) || Math.hypot(x - LUNCH.x, z - LUNCH.z) < 6.5 || Math.hypot(x - CAMILLE.x, z - CAMILLE.z - 2) < 3.2) continue;
      const k = Math.hypot(x - (CAMILLE.x - 4.5), z - (CAMILLE.z + 4)) < 2.6 ? 4 : (Math.floor((z + 72) / 4.2) + (x > 0 ? 2 : 0)) % 4;
      lists[k].push({ x, y: terrainH(x, z) - 0.03, z, s: 0.8 + r() * 0.6, ry: r() * 6 });
    }
    tex.forEach((t, k) => root.add(instanced(crossQuad(0.9, 0.8), windify(T.toon(t, { alphaTest: 0.5, side: THREE.DoubleSide }), 0.22), lists[k])));
  }
  // ---------- 점심 식사 ----------
  {
    const lx = LUNCH.x, lz = LUNCH.z, y0 = terrainH(lx, lz);
    B.box(M.cloth, ID, lx - 0.9, lx + 0.9, y0 + 0.42, y0 + 0.78, lz - 0.65, lz + 0.65); B.box(M.wood, ID, lx - 0.6, lx + 0.6, y0, y0 + 0.42, lz - 0.4, lz + 0.4);
    addCol({ type: 'box', x: lx, z: lz, hw: 0.92, hd: 0.67, top: y0 + 0.8 });
    const silver = flatM(0xc8d2dc), white = flatM(0xf6f2ea);
    add(root, new THREE.SphereGeometry(0.11, 10, 8), silver, lx - 0.25, y0 + 0.9, lz - 0.05); add(root, new THREE.CylinderGeometry(0.02, 0.03, 0.12, 6), silver, lx - 0.25, y0 + 1.02, lz - 0.05);
    for (const [dx, dz] of [[0.2, 0.25], [0.45, -0.2], [-0.5, 0.3]]) add(root, new THREE.CylinderGeometry(0.05, 0.04, 0.06, 8), white, lx + dx, y0 + 0.81, lz + dz);
    add(root, new THREE.CylinderGeometry(0.16, 0.1, 0.07, 10), white, lx + 0.1, y0 + 0.82, lz - 0.3);
    for (const [dx, dz, col] of [[0.06, -0.3, 0xf08a30], [0.16, -0.26, 0xe8503a], [0.1, -0.36, 0xf4c040]]) add(root, new THREE.SphereGeometry(0.05, 8, 6), flatM(col), lx + dx, y0 + 0.89, lz + dz);
    chair(B, lx + 1.35, y0, lz + 0.15, -Math.PI / 2, 'lunch0'); chair(B, lx - 0.15, y0, lz - 1.25, 0, 'lunch1');
    bench(B, 'lunchB', lx - 3.6, terrainH(lx - 3.6, lz + 1.4), lz + 1.4, Math.PI * 0.42);
    const par = add(root, new THREE.ConeGeometry(0.42, 0.9, 10), M.cloth, lx - 3.35, y0 + 0.66, lz + 1.1); par.rotation.z = Math.PI / 2 + 0.2; par.rotation.y = 0.5;
    B.box(M.wood, ID, lx - 3.95, lx - 3.6, y0 + 0.5, y0 + 0.75, lz + 1.85, lz + 2.1);
    // 나뭇가지에 걸어 둔 모자
    const straw = flatM(0xe8cc7a);
    add(root, new THREE.CylinderGeometry(0.2, 0.2, 0.02, 14), straw, lx + 2.7, y0 + 2.06, lz - 1.8).rotation.z = 0.5;
    add(root, new THREE.CylinderGeometry(0.1, 0.11, 0.1, 12), straw, lx + 2.74, y0 + 2.11, lz - 1.8).rotation.z = 0.5;
    add(root, new THREE.CylinderGeometry(0.112, 0.112, 0.03, 12), flatM(0x22222c), lx + 2.73, y0 + 2.085, lz - 1.8).rotation.z = 0.5;
    for (const [dx, dz, col] of [[1.7, 2.3, 0xd04a3a], [1.95, 2.45, 0x4a7ac0], [1.8, 2.6, 0xe8c040], [2.1, 2.2, 0x5a9a5a]]) add(root, new THREE.BoxGeometry(0.1, 0.1, 0.1), flatM(col), lx + dx, y0 + 0.05, lz + dz).rotation.y = r();
    W.interact.push({ kind: 'say', x: lx, z: lz + 1.3, r: 1.8, label: '식탁 살펴보기', text: '은주전자와 찻잔, 먹다 남은 과일. 점심이 막 끝난 자리에 나뭇잎 그림자가 흔들린다.' });
  }
  // ---------- 정원의 카미유 ----------
  bench(B, 'camille', CAMILLE.x, terrainH(CAMILLE.x, CAMILLE.z), CAMILLE.z, 0);
  { const hoop = add(root, new THREE.TorusGeometry(0.34, 0.012, 6, 24), flatM(0xb8843a), CAMILLE.x + 2.75, terrainH(CAMILLE.x + 2.6, CAMILLE.z + 2.4) + 0.36, CAMILLE.z + 2.4); hoop.rotation.y = 0.5; }

  // ---------- 건초더미 ----------
  {
    const hm = M.haystack;
    for (const [dx, dz, s] of [[-8, 0, 1], [7, 9, 0.9], [19, -7, 0.72]]) {
      const x = HAY.x + dx, z = HAY.z + dz, y0 = terrainH(x, z) - 0.1;
      const a = add(root, new THREE.CylinderGeometry(3.3 * s, 3.5 * s, 2.9 * s, 18), hm, x, y0 + 1.45 * s, z);
      const b = add(root, new THREE.ConeGeometry(3.75 * s, 3.3 * s, 18), hm, x, y0 + 4.5 * s, z);
      strokeMesh(a, 900 * s, 0.55); strokeMesh(b, 1000 * s, 0.6);
      addCol({ type: 'circle', x, z, r: 3.5 * s, top: y0 + 6 });
    }
  }

  B.build(root, { strokes: SL.build, rnd: r, density: 10 * DEN, big: BIG });

  // ---------- 나무 ----------
  {
    const trunkGeo = (h, r0, bend) => { const g = new THREE.CylinderGeometry(r0 * 0.55, r0, h, 7, 5); g.translate(0, h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setX(i, p.getX(i) + Math.sin(y * 3) * bend); p.setZ(i, p.getZ(i) + Math.sin(y * 2 + 1) * bend * 0.6); } g.computeVertexNormals(); return g; };
    const crownGeo = (seed, rad, blobs, flat) => {
      const rr = T.rand(seed), parts = [];
      for (let i = 0; i < blobs; i++) {
        const g = new THREE.IcosahedronGeometry(rad * (0.6 + rr() * 0.5), 2), p = g.attributes.position, ph = rr() * 6;
        for (let k = 0; k < p.count; k++) { const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k), w = 1 + 0.12 * Math.sin(X * 3.1 + ph) * Math.cos(Z * 2.7 + ph) + 0.08 * Math.sin(Y * 4.3 + ph); p.setXYZ(k, X * w, Y * flat * w, Z * w); }
        g.translate((rr() - 0.5) * rad * 1.6, (rr() - 0.3) * rad * 0.8 * flat, (rr() - 0.5) * rad * 1.6); parts.push(g);
      }
      const g = mergeVertices(mergeGeometries(parts), 1e-3); g.computeVertexNormals(); return g;
    };
    const trunkM = M.trunk;
    const strokeInst = (geo, list, pl, per, mode) => {
      const pts = sampleGeo(geo, Math.round(per * (LQ ? 0.4 : 1)), r), o = new THREE.Object3D(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), nn = new THREE.Vector3();
      for (const it of list) {
        o.position.set(it.x, it.y, it.z); o.rotation.set(0, it.ry || 0, 0); o.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1); o.updateMatrix(); nm.getNormalMatrix(o.matrix);
        for (const p of pts) {
          if (r() < 0.25) continue;
          v.set(p[0], p[1], p[2]).applyMatrix4(o.matrix); nn.set(p[3], p[4], p[5]).applyMatrix3(nm).normalize();
          const ln = (mode === 'flame' ? 0.5 + r() * 0.5 : 0.3 + r() * 0.3) * BIG;
          if (mode === 'flame') SL.trees.add(v.x, v.y, v.z, nn.x, nn.y, nn.z, (r() - 0.5) * 1.2, 1, (r() - 0.5) * 1.2, ln, ln * 0.55, strokeColor(pl, r), 0.02 + r() * 0.14);
          else SL.trees.add(v.x, v.y, v.z, nn.x, nn.y, nn.z, r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5, ln, ln * 0.6, strokeColor(pl, r), 0.01 + r() * r() * 0.3);
        }
      }
    };
    // 잎 무성한 나무
    const leafM = windify(tx_('leafM', ['#6a9a4a', '#84b058', '#52864a', '#a0c868', '#5a8a78', '#c0d080', '#7a8ab0'], { flow: 2 }), 0.003);
    const leafy = [], addLeafy = (x, z, s = 1) => leafy.push({ x, y: terrainH(x, z) - 0.1, z, s: s * (0.85 + r() * 0.3), ry: r() * 6 });
    for (const [x, z, s] of [[LUNCH.x - 3.5, LUNCH.z - 3.2, 1.25], [LUNCH.x + 3.2, LUNCH.z - 2.6, 1.15], [LUNCH.x - 1, LUNCH.z + 4.6, 1.0], [-28, -86, 1.3], [26, -88, 1.3], [-34, -30, 1.1], [34, -34, 1.1], [34, -60, 1.0], [22, 22, 1.1], [-24, 20, 1.1]]) addLeafy(x, z, s);
    for (let i = 0; i < 9; i++) addLeafy(POPPY.x - 30 + (r() - 0.5) * 8, POPPY.z - 26 + i * 6.5, 1.1);
    for (let x = -44; x <= 44; x += 8) addLeafy(x + (r() - 0.5) * 3, 152 + (r() - 0.5) * 3, 1.3);
    for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 60 + r() * 95, x = Math.cos(a) * d, z = Math.sin(a) * d; if (isHayField(x, z) || isPoppy(x, z) || Math.abs(x - riverX(z)) < 16 || Math.hypot(x - HILL.x, z - HILL.z) < 30) continue; addLeafy(x, z, 1 + r() * 0.4); }
    const tL = trunkGeo(3.2, 0.32, 0.25), cL = crownGeo(5, 1.75, 5, 0.85); cL.translate(0, 4.2, 0);
    root.add(instanced(tL, trunkM, leafy, { cast: true }), instanced(cL, leafM, leafy, { cast: true }));
    strokeInst(cL, leafy, palOf(leafM), 1000, 'leaf');
    for (const t of leafy) addCol({ type: 'circle', x: t.x, z: t.z, r: 0.4 * t.s, top: t.y + 6 });
    // 포플러 (엡트 강변에 줄지어 선 키 큰 나무)
    const popGeo = (() => { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.03 + 0.9 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)), 0.6) * (1 - t * 0.35), t)); } const g = new THREE.LatheGeometry(pts, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + (noise2(Math.atan2(z, x) * 2 + 5, y * 9) - 0.5) * 0.5; p.setXYZ(i, x * n, y, z * n); } g.computeVertexNormals(); return g; })();
    const popM = windify(tx_('poplarM', T.P.poplar, { flow: 2 }), 0.05);
    const pops = [], trunks = [];
    const addPop = (x, z, h) => { const y = terrainH(x, z); pops.push({ x, y: y + h * 0.28, z, sx: h * 0.085, sy: h * 0.74, sz: h * 0.085, ry: r() * 6 }); trunks.push({ x, y: y - 0.2, z, sx: 0.5, sy: h * 0.1, sz: 0.5 }); addCol({ type: 'circle', x, z, r: 0.3, top: y + h }); };
    for (let z = POPLAR.z0; z <= POPLAR.z1; z += 6.2) addPop(riverX(z) - 11.5 + Math.sin(z * 0.06) * 1.2, z, 17 + r() * 4);
    for (let z = -150; z <= -90; z += 9) addPop(riverX(z) + 12 + r() * 2, z + 3, 15 + r() * 4);
    for (const [x, z] of [[-50, 150], [52, 148], [-58, 100], [58, 96]]) addPop(x, z, 16);
    root.add(instanced(popGeo, popM, pops, { cast: true }), instanced(trunkGeo(3.2, 0.3, 0.05), trunkM, trunks, { cast: true }));
    strokeInst(popGeo, pops, palOf(popM), 380, 'flame');
    // 수양버들 (연못가): 둥근 수관 + 길게 늘어진 가지
    const wM = windify(tx_('willowM', T.P.willow, { flow: 2 }), 0.004), wp = PP('willow');
    const wl = [];
    for (const a of [0.5, 1.5, 2.45, 3.3, 4.1, 5.3]) { const x = POND.x + Math.cos(a) * POND.rx * 1.42, z = POND.z + Math.sin(a) * POND.rz * 1.55; if (Math.abs(x - POND.bx) < 2.5 || (x > POND.x + 6 && Math.abs(z - POND.z) < 3)) continue; wl.push({ x, y: terrainH(x, z) - 0.1, z, s: 0.95 + r() * 0.25, ry: r() * 6 }); }
    const cW = crownGeo(11, 2.1, 5, 0.75); cW.translate(0, 4.6, 0);
    root.add(instanced(trunkGeo(3.8, 0.34, 0.4), trunkM, wl, { cast: true }), instanced(cW, wM, wl, { cast: true }));
    strokeInst(cW, wl, wp, 500, 'leaf');
    for (const t of wl) {
      addCol({ type: 'circle', x: t.x, z: t.z, r: 0.4, top: t.y + 6 });
      for (let i = 0; i < (LQ ? 90 : 240); i++) {   // 늘어진 가지: 세로로 긴 붓 터치
        const a = r() * 6.283, rad = (1.6 + r() * 1.7) * t.s, x = t.x + Math.cos(a) * rad, z = t.z + Math.sin(a) * rad, top = t.y + (4.6 + r() * 1.2) * t.s, ln = (1.6 + r() * 2.0) * t.s;
        for (let k = 0, nk = Math.max(3, Math.round(ln / 0.55)); k < nk; k++) { const dl = 0.42 + r() * 0.3; SL.trees.add(x + (r() - 0.5) * 0.25, top - (k + 0.5) / nk * ln, z + (r() - 0.5) * 0.25, Math.cos(a), 0, Math.sin(a), (r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3, dl, dl * 0.42, strokeColor(wp, r), 0); }   // 늘어진 가지를 짧은 색점이 줄줄이 내려오게
      }
    }
  }

  // ---------- 풀 · 들꽃 · 양귀비 ----------
  {
    const grass = [], flowers = [], poppies = [];
    for (let i = 0; i < (LQ ? 5000 : 12000); i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 165, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (isPath(x, z) || isGarden(x, z) || pondE(x, z) < 1.2 || Math.abs(x - riverX(z)) < 9.5 || (isHayField(x, z) && r() < 0.9)) continue;
      (r() < 0.22 ? flowers : grass).push({ x, y: terrainH(x, z), z, s: 0.6 + r() * 0.8, ry: r() * 6 });
    }
    for (let i = 0; i < (LQ ? 1100 : 2800); i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 31, x = POPPY.x + Math.cos(a) * d, z = POPPY.z + Math.sin(a) * d / 0.85; poppies.push({ x, y: terrainH(x, z) - 0.03, z, s: 0.8 + r() * 0.7, ry: r() * 6 }); }
    const mk = (t, w) => windify(T.toon(t, { alphaTest: 0.5, side: THREE.DoubleSide }), w);
    root.add(instanced(crossQuad(0.9, 0.6), mk(T.grassTuftTex(), 0.35), grass), instanced(crossQuad(0.9, 0.65), mk(T.wildflowerTex(), 0.35), flowers));
    const pm = instanced(crossQuad(0.9, 0.7), mk(T.poppyTex(), 0.3), poppies); pm.visible = false; root.add(pm); W.groups.poppies = pm;
    const iris = [];
    for (let i = 0; i < 260; i++) { const a = r() * 6.283, e = 1.2 + r() * 0.2, x = POND.x + Math.cos(a) * POND.rx * e, z = POND.z + Math.sin(a) * POND.rz * e; if (Math.abs(x - POND.bx) < 1.6 || (x > POND.x + 6 && Math.abs(z - POND.z) < 1.6)) continue; iris.push({ x, y: terrainH(x, z) - 0.05, z, s: 0.8 + r() * 0.6, ry: r() * 6 }); }
    root.add(instanced(crossQuad(0.8, 0.8), mk(T.irisTex(), 0.3), iris));
  }

  // ---------- 강물 ----------
  {
    const pos = [], uv = [], idx = []; let n = 0;
    for (let z = -205; z <= 205; z += 4) { const cx = riverX(z); pos.push(cx - 8.5, -0.85, z, cx + 8.5, -0.85, z); uv.push(0, z / 10, 1.6, z / 10); if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } n++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const wm = tx_('riverW', T.P.seaBlue, { angle: Math.PI / 2, spread: 0.2 }); const water = new THREE.Mesh(g, wm); water.receiveShadow = true; root.add(water);
    W.anim.push((dt) => { wm.map.offset.y -= dt * 0.03; });
  }

  // ---------- 바닥 붓 터치: 그림(무대)마다 한 덩어리 ----------
  {
    const PATCH = { pond: [[POND.x, POND.z, 24]], garden: [[0, -44, 36]], hill: [[HILL.x, HILL.z, 24]], poppy: [[POPPY.x, POPPY.z, 36]], hay: [[HAY.x + 4, HAY.z + 2, 40]], poplar: [[riverX(-72) - 14, -72, 26], [riverX(-108) - 14, -108, 26], [riverX(-142) - 14, -142, 24]] };
    const ACC = { poppy: [pal('#e03020', '#f05030', '#c82018', '#f4a090'), 1.4], garden: [pal('#f4a8c0', '#f06a30', '#7a6ad0', '#f8e060', '#ffffff', '#e03a30'), 2.2], hay: [pal('#e8a8a0', '#c8a8d0', '#f0d0a0', '#b0a8d8'), 1.2], hill: [pal('#f8f0a0', '#ffffff', '#f0c0d0'), 0.9], pond: [pal('#c0b0e0', '#f0b8c8'), 0.5] };
    const waterPal = PP('pondWater'), riverPal = PP('seaBlue'), lilyLight = pal('#c8dcd8', '#a8c8c0', '#d8c8dc', '#f0e8f0', '#8fb8b0'), gc = new THREE.Color();
    for (const id in PATCH) {
      const L = new StrokeLayer();
      for (const [cx, cz, R] of PATCH[id]) {
        const R2 = R * 1.22, N = Math.round(Math.PI * R2 * R2 * 9.5 * DEN);
        for (let i = 0; i < N; i++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * R2;
          if (r() < smooth(R * 0.8, R2, d)) continue;
          const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
          if (Math.abs(x - riverX(z)) < 8.3) { const ln = (0.5 + r() * 0.7) * BIG * 1.4; L.add(x, -0.84, z, 0, 1, 0, (r() - 0.5) * 0.3, 0, 1, ln, ln * 0.28, strokeColor(riverPal, r), 0.005 + r() * 0.03); continue; }
          if (pondE(x, z) < 1.16) {   // 연못: 물에 비친 하늘과 버들을 가로 터치로
            const ln = (0.45 + r() * 0.6) * BIG * 1.4; L.add(x, -0.44, z, 0, 1, 0, 1, 0, (r() - 0.5) * 0.2, ln, ln * 0.3, strokeColor(r() < 0.3 ? lilyLight : waterPal, r), 0.004 + r() * 0.02); continue;
          }
          const y = terrainH(x, z), e = 0.6;
          let nx = terrainH(x - e, z) - terrainH(x + e, z), nz = terrainH(x, z - e) - terrainH(x, z + e), ny = 2 * e; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
          const an = r() * 6.283, ln = (isPath(x, z) ? 0.2 + r() * 0.16 : 0.3 + r() * 0.3) * BIG;
          W.groundColor(x, z, gc).offsetHSL((r() - 0.5) * 0.08, (r() - 0.5) * 0.2, (r() - 0.5) * 0.18);
          L.add(x, y, z, nx, ny, nz, Math.cos(an), 0, Math.sin(an), ln, ln * (0.55 + r() * 0.25), gc, 0.006 + r() * 0.035);
        }
        if (ACC[id]) { const [ap, dens] = ACC[id]; for (let i = 0, N2 = Math.round(Math.PI * R * R * dens * DEN); i < N2; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (pondE(x, z) < 1.2 || isPath(x, z) || Math.abs(x - riverX(z)) < 9) continue; if (id === 'garden' && !isGarden(x, z)) continue; if (id === 'poppy' && !isPoppy(x, z)) continue; if (id === 'hay' && !isHayField(x, z)) continue; const an = r() * 6.283, ln = (0.22 + r() * 0.22) * BIG; L.add(x, terrainH(x, z), z, 0, 1, 0, Math.cos(an), 0, Math.sin(an), ln, ln * 0.7, strokeColor(ap, r), 0.04 + r() * 0.03); } }
      }
      const m = L.build(strokeMat); m.visible = false; root.add(m); W.groups['p_' + id] = m;
    }
    const bm = SL.build.build(strokeMat); if (bm) root.add(bm);
    const tm = SL.trees.build(strokeMat); if (tm) root.add(tm);
  }

  // =====================================================================
  //  별도 무대들
  // =====================================================================
  const dark = tx_('darkBlue', ['#3a4a68', '#4a5a78', '#2c3a58', '#5a6088'], {}), darkP = pal('#2c3448', '#3a4258', '#4a4460', '#22283a', '#5a4a50');

  // ---------- 1. 인상, 해돋이 (르아브르 항구) ----------
  makeSet('harbor', (Bq, L, g) => {
    const H = HARBOR, y = H.y, wy = y - 0.4;
    floor(Bq, M.stoneCool, H.x - 10, y, H.z, 12, 30);
    seaPlane(g, tx_('seaDawnM', T.P.seaDawn, { angle: 0, spread: 0.15 }), H.x + 450, wy, H.z);
    waterDabs(L, H.x + 2, H.x + 95, H.z - 48, H.z + 48, wy + 0.02, PP('seaDawn'), 26000, 'z');
    // 해가 물에 비친 주황빛 길
    const sunP = pal('#f08a40', '#f4a050', '#e8703a', '#f8c080', '#e89088');
    for (let i = 0, N = Math.round(900 * DEN); i < N; i++) { const t = r(), x = H.x + 5 + t * 85, z = H.z - 0.37 * (x - H.x + 6) + (r() - 0.5) * (1.2 + t * 3), ln = (0.6 + r() * 0.9) * BIG * 1.4; L.add(x, wy + 0.05, z, 0, 1, 0, (r() - 0.5) * 0.2, 0, 1, ln, ln * 0.3, strokeColor(sunP, r), 0.02); }
    // 노 젓는 작은 배들
    for (const [dx, dz, th] of [[15, -5, 1.1], [29, -13, 1.3], [24, 9, 0.9]]) { const Tf = boat(Bq, H.x + dx, wy - 0.25, H.z + dz, th, dark, dark, 3.6, false); const p = Tf(0, 0.6, -0.4); dabPerson(L, p[0], p[1], p[2], -1, 0, darkP, 1.5); const q = Tf(0, 0.6, 0.8); dabPerson(L, q[0], q[1], q[2], -1, 0, darkP, 0.9); }
    // 안개 속의 항구: 돛대 · 기중기 · 굴뚝
    const far = tx_('harborFar', ['#6a7f96', '#7a8fa6', '#5f7890', '#8a98ac']);
    Bq.box(far, ID, H.x + 118, H.x + 128, wy, y + 2.5, H.z - 200, H.z + 200);
    for (let i = 0; i < 46; i++) { const z = H.z - 150 + r() * 300, x = H.x + 100 + r() * 24, hh = 9 + r() * 20; Bq.box(far, ID, x - 0.25, x + 0.25, wy, wy + hh, z - 0.25, z + 0.25); if (r() < 0.5) Bq.box(far, ID, x - 0.12, x + 0.12, wy + hh * 0.6, wy + hh * 0.66, z - 4, z + 4); }
    for (const [dx, dz] of [[70, -42], [62, 34], [88, -8]]) { Bq.box(far, ID, H.x + dx - 2, H.x + dx + 2, wy, wy + 3, H.z + dz - 9, H.z + dz + 9); for (const o of [-6, 0, 6]) Bq.box(far, ID, H.x + dx - 0.2, H.x + dx + 0.2, wy + 3, wy + 20 + r() * 6, H.z + dz + o - 0.2, H.z + dz + o + 0.2); }
  });

  // ---------- 7. 루앙 대성당 ----------
  makeSet('cath', (Bq, L, g) => {
    const C = CATH, y = C.y, st = M.stoneWarm, Tf = makeT(C.x, y, C.z, -Math.PI / 2);   // 정면이 서쪽(-x)을 본다 → 오후 햇빛을 받는다
    floor(Bq, M.gravel, C.x - 22, y, C.z, 30, 32);
    Bq.box(st, Tf, -15, 15, 0, 27, -14, 0);
    for (const x of [-15, -5.4, 5.4, 15]) { Bq.box(st, Tf, x - 0.9, x + 0.9, 0, 31, 0, 1.5); Bq.pyramid(st, Tf, x - 1.0, x + 1.0, 0, 1.6, 31, 36); }
    const portal = tx_('portal', ['#4a4a78', '#5a5888', '#3a3c68', '#6a6090', '#7a6a80']);
    for (const [cx, hw, hh] of [[0, 3.3, 11], [-10.2, 2.4, 8], [10.2, 2.4, 8]]) {
      Bq.box(portal, Tf, cx - hw, cx + hw, 0, hh, 0, 0.5);
      Bq.tri(portal, Tf(cx - hw, hh, 0.5), Tf(cx + hw, hh, 0.5), Tf(cx, hh + hw * 1.5, 0.5), Tf(cx, hh, -5));
      Bq.tri(st, Tf(cx - hw - 0.8, hh + 0.4, 0.9), Tf(cx + hw + 0.8, hh + 0.4, 0.9), Tf(cx, hh + hw * 2.3, 0.9), Tf(cx, hh, -5));
    }
    for (const yy of [12.6, 22.5, 26.4]) Bq.box(st, Tf, -15, 15, yy, yy + 0.7, 0, 0.9);
    for (let x = -13.5; x <= 13.5; x += 1.5) Bq.box(st, Tf, x - 0.18, x + 0.18, 13.3, 17, 0.2, 0.7);     // 조각상이 늘어선 회랑
    const rose = add(g, new THREE.CircleGeometry(3.3, 24), flatM(0x4a4c80), 0, 0, 0); { const p = Tf(0, 19.6, 0.6); rose.position.set(p[0], p[1], p[2]); rose.rotation.y = -Math.PI / 2; rose.castShadow = false; }
    const ring = add(g, new THREE.TorusGeometry(3.4, 0.35, 8, 28), st, 0, 0, 0); { const p = Tf(0, 19.6, 0.7); ring.position.set(p[0], p[1], p[2]); ring.rotation.y = -Math.PI / 2; strokeMesh(ring, 260, 0.4, 'v', L); }
    // 두 탑
    Bq.box(st, Tf, -24, -15, 0, 50, -9, 0.8); Bq.pyramid(M.slate, Tf, -24.3, -14.7, -9.3, 1.1, 50, 61);
    Bq.box(st, Tf, 15, 24, 0, 56, -9, 0.8); for (const [a, b] of [[15.6, 0], [23.4, 0], [15.6, -8.4], [23.4, -8.4]]) Bq.pyramid(st, Tf, a - 0.8, a + 0.8, b - 0.8, b + 0.8, 56, 64);
    Bq.box(st, Tf, 16.5, 22.5, 56, 62, -7.5, -0.7);
    for (const tx of [-19.5, 19.5]) for (const yy of [16, 28, 40]) Bq.box(portal, Tf, tx - 1.6, tx + 1.6, yy, yy + 7, 0.8, 1.0);
    // -- 고딕 세부: 문 옆 작은 첨탑, 중앙 박공, 난간 첨탑 줄, 버팀벽, 창의 뾰족 아치 --
    for (const px of [-13.2, -7.4, -4.0, 4.0, 7.4, 13.2]) { Bq.box(st, Tf, px - 0.45, px + 0.45, 0, 15.5, 0.5, 1.6); Bq.pyramid(st, Tf, px - 0.6, px + 0.6, 0.4, 1.7, 15.5, 20.5); }
    for (let x = -12.6; x <= 12.7; x += 1.2) if (Math.abs(Math.abs(x) - 10.2) > 2.6 && Math.abs(x) > 3.6) Bq.box(portal, Tf, x - 0.28, x + 0.28, 3.2, 9.6, 0.02, 0.2);      // 문 사이 벽감
    Bq.tri(st, Tf(-7, 27, 0.9), Tf(7, 27, 0.9), Tf(0, 38.5, 0.9), Tf(0, 27, -6)); Bq.tri(portal, Tf(-3.6, 28.2, 1.0), Tf(3.6, 28.2, 1.0), Tf(0, 34.2, 1.0), Tf(0, 27, -6));
    Bq.pyramid(st, Tf, -0.6, 0.6, 0.3, 1.5, 38.5, 43.5);
    for (let x = -13.6; x <= 13.7; x += 1.7) Bq.pyramid(st, Tf, x - 0.32, x + 0.32, 0.2, 0.85, 27.1, 29.4 + (Math.abs(x) < 7.5 ? 0 : 1.3));
    for (let x = -12.75; x <= 12.8; x += 1.5) Bq.tri(portal, Tf(x - 0.5, 17.0, 0.25), Tf(x + 0.5, 17.0, 0.25), Tf(x, 18.3, 0.25), Tf(x, 17, -5));
    for (const [t0, t1, top] of [[-24, -15, 50], [15, 24, 56]]) {
      for (const bx of [t0, (t0 + t1) / 2 - 2.6, (t0 + t1) / 2 + 2.6, t1]) { Bq.box(st, Tf, bx - 0.5, bx + 0.5, 0, top - 4, 0.8, 1.7); Bq.pyramid(st, Tf, bx - 0.6, bx + 0.6, 0.7, 1.8, top - 4, top + 1.5); }
      for (const yy of [14, 26, 38, top - 1]) Bq.box(st, Tf, t0 - 0.3, t1 + 0.3, yy, yy + 0.6, -9, 1.3);
      for (const yy of [16, 28, 40]) Bq.tri(portal, Tf((t0 + t1) / 2 - 1.6, yy + 7, 1.0), Tf((t0 + t1) / 2 + 1.6, yy + 7, 1.0), Tf((t0 + t1) / 2, yy + 9.6, 1.0), Tf((t0 + t1) / 2, yy, -5));
    }
    for (const [a2, b2] of [[17.1, -1.3], [21.9, -1.3], [17.1, -6.9], [21.9, -6.9], [19.5, -1.0], [19.5, -7.2]]) Bq.pyramid(st, Tf, a2 - 0.5, a2 + 0.5, b2 - 0.5, b2 + 0.5, 62, 67);
    Bq.pyramid(st, Tf, 17.6, 21.4, -6, -2.2, 62, 70);
    Bq.pyramid(M.ironDark, Tf, -2, 2, -32, -28, 27, 86);    // 뒤쪽의 뾰족한 중앙 첨탑
    addCol({ type: 'box', x: C.x + 7, z: C.z, hw: 8, hd: 24.5, top: y + 60 });
    // 광장의 사람들
    for (let i = 0; i < 26; i++) dabPerson(L, C.x - 6 - r() * 30, y, C.z - 24 + r() * 48, -1, 0, darkP);
  });

  // ---------- 9. 까치 (눈 덮인 시골) ----------
  makeSet('snow', (Bq, L, g) => {
    const S = SNOW, y = S.y, sn = M.snow, br = tx_('wattle', ['#6a4a3a', '#7a5a44', '#5a3c30', '#8a6a58', '#4a4458']);
    floor(Bq, sn, S.x, y, S.z - 10, 46, 40);
    // 엮은 울타리 + 사다리 모양 문
    const fz = S.z - 8;
    for (let x = S.x - 10; x <= S.x + 22; x += 2) { Bq.box(br, ID, x - 0.08, x + 0.08, y, y + 1.35, fz - 0.08, fz + 0.08); Bq.box(sn, ID, x - 0.12, x + 0.12, y + 1.35, y + 1.45, fz - 0.12, fz + 0.12); }
    Bq.box(br, ID, S.x - 10, S.x + 22, y + 0.15, y + 1.2, fz - 0.07, fz + 0.07); Bq.box(sn, ID, S.x - 10, S.x + 22, y + 1.2, y + 1.36, fz - 0.14, fz + 0.14);
    addCol({ type: 'box', x: S.x + 6, z: fz, hw: 16, hd: 0.15, top: y + 1.4 });
    const gx = S.x - 12.6;
    for (const dx of [-1.3, 1.3]) Bq.box(br, ID, gx + dx - 0.07, gx + dx + 0.07, y, y + 1.7, fz - 0.07, fz + 0.07);
    for (let k = 0; k < 5; k++) Bq.box(br, ID, gx - 1.3, gx + 1.3, y + 0.3 + k * 0.32, y + 0.37 + k * 0.32, fz - 0.05, fz + 0.05);
    Bq.box(sn, ID, gx - 1.3, gx + 1.3, y + 1.64, y + 1.72, fz - 0.09, fz + 0.09);
    Bq.box(br, ID, S.x - 30, gx - 1.4, y + 0.15, y + 1.2, fz - 0.07, fz + 0.07); Bq.box(sn, ID, S.x - 30, gx - 1.4, y + 1.2, y + 1.36, fz - 0.14, fz + 0.14);
    // 까치
    const mb = flatM(0x1c1e2a), mw = flatM(0xf4f4f6);
    add(g, new THREE.SphereGeometry(0.11, 10, 8), mb, gx - 0.5, y + 1.83, fz).scale.set(1, 1, 1.5); add(g, new THREE.SphereGeometry(0.075, 8, 6), mw, gx - 0.5, y + 1.79, fz + 0.02).scale.set(1, 0.8, 1.3);
    add(g, new THREE.SphereGeometry(0.065, 8, 6), mb, gx - 0.5, y + 1.93, fz + 0.14); add(g, new THREE.BoxGeometry(0.035, 0.03, 0.36), mb, gx - 0.5, y + 1.86, fz - 0.3).rotation.x = 0.25;
    add(g, new THREE.ConeGeometry(0.02, 0.07, 5), mb, gx - 0.5, y + 1.93, fz + 0.23).rotation.x = Math.PI / 2;
    // 눈 쌓인 집과 나무
    const roofS = tx_('snowRoof', T.P.snow, {}); roofS.side = THREE.DoubleSide;
    house({ B: Bq, y0: y - 0.2, x: S.x + 12, z: S.z - 24, w: 16, d: 7, th: 0, floors: 1, wall: M.wallCream, roof: roofS, shutter: null, door: M.doorBrown, rh: 4 });
    house({ B: Bq, y0: y - 0.2, x: S.x - 8, z: S.z - 30, w: 9, d: 6, th: 0.2, floors: 1, wall: M.wallOchre, roof: roofS, shutter: null, noDoor: true, rh: 3.4 });
    const snowP = PP('snow');
    for (const [dx, dz, hh] of [[-4, -14, 7], [3, -16, 8.5], [20, -14, 7.5], [-18, -18, 9], [26, -30, 8], [-26, -12, 7]]) {
      const x = S.x + dx, z = S.z + dz;
      Bq.box(br, ID, x - 0.22, x + 0.22, y, y + hh * 0.5, z - 0.22, z + 0.22); addCol({ type: 'circle', x, z, r: 0.35, top: y + hh });
      for (let k = 0; k < 9; k++) {    // 앙상한 가지와 그 위의 눈
        const a = r() * 6.283, el = 0.5 + r() * 0.7, ln = hh * (0.3 + r() * 0.3), by = y + hh * (0.35 + r() * 0.25), dx2 = Math.cos(a) * Math.cos(el), dy2 = Math.sin(el), dz2 = Math.sin(a) * Math.cos(el);
        for (let s = 0; s < 6; s++) { const t = (s + 0.5) / 6, px = x + dx2 * ln * t, py = by + dy2 * ln * t, pz = z + dz2 * ln * t; L.add(px, py, pz, -dz2, 0, dx2, dx2, dy2, dz2, ln / 5, 0.16 * (1 - t * 0.6), strokeColor(darkP, r), 0); if (r() < 0.75) L.add(px, py + 0.1, pz, 0, 1, 0, dx2, 0, dz2, ln / 5, 0.22, strokeColor(snowP, r), 0.02); }
      }
    }
    for (let i = 0; i < 16; i++) { const m = add(g, new THREE.SphereGeometry(1, 12, 8), sn, S.x - 34 + i * 4.6 + r() * 2, y + 0.1, S.z - 13 - r() * 3); m.scale.set(1.6 + r(), 0.6 + r() * 0.5, 1.2 + r()); strokeMesh(m, 140, 0.4, 'h', L); }
  });

  // ---------- 10. 생 라자르 역 ----------
  makeSet('station', (Bq, L, g) => {
    const G = STATION, y = G.y, iron = M.ironDark, glass = tx_('glassRoof', ['#a8b8d0', '#b8c8dc', '#98a8c4', '#c8d0e0', '#b0b0d0']); glass.side = THREE.DoubleSide;
    floor(Bq, tx_('stationFloor', ['#8a8698', '#9a94a4', '#7a7890', '#a8a0a8', '#8a909c']), G.x, y, G.z - 34, 26, 64);
    // 철골 유리 지붕 (맞배): 기둥 · 서까래 · 지붕면
    const z0 = G.z + 18, z1 = G.z - 30, hw = 16, eave = 9.5, ridge = 16.5, ctr = [G.x, y + 4, G.z];
    Bq.quad(glass, [G.x - hw, y + eave, z0], [G.x, y + ridge, z0], [G.x, y + ridge, z1], [G.x - hw, y + eave, z1], ctr);
    Bq.quad(glass, [G.x + hw, y + eave, z0], [G.x, y + ridge, z0], [G.x, y + ridge, z1], [G.x + hw, y + eave, z1], ctr);
    for (let z = z0; z >= z1; z -= 8) {
      for (const s of [-1, 1]) { Bq.box(iron, ID, G.x + s * hw - 0.2, G.x + s * hw + 0.2, y, y + eave, z - 0.2, z + 0.2); Bq.quad(iron, [G.x + s * hw, y + eave - 0.2, z - 0.12], [G.x, y + ridge - 0.2, z - 0.12], [G.x, y + ridge - 0.2, z + 0.12], [G.x + s * hw, y + eave - 0.2, z + 0.12], [G.x, y + 30, z]); }
      Bq.box(iron, ID, G.x - hw, G.x + hw, y + eave - 0.1, y + eave + 0.1, z - 0.08, z + 0.08);
    }
    for (const x of [-7, -5.6, -0.72, 0.72, 5.6, 7]) Bq.box(iron, ID, G.x + x - 0.06, G.x + x + 0.06, y, y + 0.12, G.z - 96, G.z + 18);
    // -- 지붕 세부: 중도리, 용마루 환기창, 왕대공, 안쪽 박공의 유리 격자 --
    for (const s2 of [-1, 1]) for (const f of [0.2, 0.4, 0.6, 0.8]) { const px = G.x + s2 * hw * (1 - f), py = y + eave + (ridge - eave) * f - 0.18; Bq.box(iron, ID, px - 0.07, px + 0.07, py - 0.07, py + 0.07, z1, z0); }
    Bq.box(iron, ID, G.x - 1.3, G.x + 1.3, y + ridge, y + ridge + 0.9, z1, z0); Bq.box(glass, ID, G.x - 1.7, G.x + 1.7, y + ridge + 0.9, y + ridge + 1.05, z1 - 0.3, z0 + 0.3);
    for (let z = z0; z >= z1; z -= 8) { Bq.box(iron, ID, G.x - 0.07, G.x + 0.07, y + eave, y + ridge, z - 0.07, z + 0.07); for (const s2 of [-1, 1]) Bq.box(iron, ID, G.x + s2 * hw * 0.5 - 0.05, G.x + s2 * hw * 0.5 + 0.05, y + eave, y + (eave + ridge) / 2, z - 0.05, z + 0.05); }
    for (let x = -hw + 1.6; x < hw; x += 1.6) Bq.box(iron, ID, G.x + x - 0.04, G.x + x + 0.04, y + eave, y + eave + (ridge - eave) * (1 - Math.abs(x) / hw), z1 - 0.05, z1 + 0.05);
    for (const f of [0.33, 0.66]) { const hx = hw * (1 - f); Bq.box(iron, ID, G.x - hx, G.x + hx, y + eave + (ridge - eave) * f - 0.04, y + eave + (ridge - eave) * f + 0.04, z1 - 0.05, z1 + 0.05); }
    // -- 승강장의 가스등과 신호기 --
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.3, 0.8) });
    for (const s2 of [-1, 1]) for (let z = z0 - 6; z >= G.z - 70; z -= 12) { Bq.box(iron, ID, G.x + s2 * 10.6 - 0.06, G.x + s2 * 10.6 + 0.06, y, y + 3.6, z - 0.06, z + 0.06); Bq.box(iron, ID, G.x + s2 * 10.6 - 0.22, G.x + s2 * 10.6 + 0.22, y + 3.6, y + 3.7, z - 0.22, z + 0.22); add(g, new THREE.SphereGeometry(0.2, 8, 6), lampM, G.x + s2 * 10.6, y + 3.92, z); }
    Bq.box(iron, ID, G.x + 9.0, G.x + 9.16, y, y + 5.4, G.z - 36, G.z - 35.84); { const dsk = add(g, new THREE.CircleGeometry(0.5, 14), flatM(0xc8382a), G.x + 9.08, y + 5.2, G.z - 35.8); dsk.castShadow = false; }
    // -- 역 밖: 유럽 다리(철골 격자)와 파리의 건물들이 증기 너머로 --
    const ez = G.z - 58;
    for (const px of [-11, -3.2, 3.2, 11]) Bq.box(M.stoneCool, ID, G.x + px - 0.7, G.x + px + 0.7, y, y + 7, ez - 1.3, ez + 1.3);
    for (const [ya, yb] of [[7, 7.35], [9.4, 9.7]]) Bq.box(iron, ID, G.x - 46, G.x + 46, y + ya, y + yb, ez - 1.2, ez + 1.2);
    for (let x = -46; x <= 46; x += 1.15) { Bq.box(iron, ID, G.x + x - 0.05, G.x + x + 0.05, y + 7.3, y + 9.4, ez + 1.1, ez + 1.2); Bq.quad(iron, [G.x + x, y + 7.3, ez + 1.16], [G.x + x + 0.1, y + 7.3, ez + 1.16], [G.x + x + 1.25, y + 9.4, ez + 1.16], [G.x + x + 1.15, y + 9.4, ez + 1.16], [G.x + x, y + 8, ez - 4]); }
    const pw = [['#d8ccd0', '#e4d8d8', '#c8bcc8'], ['#c8c4d4', '#d4d0dc', '#b8b4c8'], ['#e0d4c8', '#ecdfd0', '#d0c4b8'], ['#ccc8d0', '#d8d4dc', '#bcb8c4']];
    { let hx = G.x - 58, k = 0; while (hx < G.x + 56) { const w = 14 + r() * 6; house({ B: Bq, y0: y, x: hx + w / 2, z: G.z - 84, w, d: 12, th: 0, floors: 5 + (k % 2), wall: tx_('gsl' + (k % 4), pw[k % 4], {}), roof: M.slate, shutter: null, noDoor: true, noBack: true }); hx += w + 0.4; k++; } }
    for (const s2 of [-1, 1]) for (const [hz, fl2] of [[G.z + 6, 4], [G.z - 14, 5], [G.z - 36, 4]]) house({ B: Bq, y0: y, x: G.x + s2 * 38, z: hz, w: 19, d: 12, th: s2 > 0 ? -Math.PI / 2 : Math.PI / 2, floors: fl2, wall: tx_('gsl' + (fl2 % 4), pw[fl2 % 4], {}), roof: M.slate, shutter: null, noDoor: true, noBack: true });
    for (const s2 of [-1, 1]) Bq.box(M.stoneCool, ID, G.x + s2 * 24 - 0.4, G.x + s2 * 24 + 0.4, y, y + 3.2, G.z - 70, z0);
    // 기관차
    const loco = tx_('loco', ['#2c3040', '#3a3e50', '#22263a', '#4a4a5c', '#3a3048']), lz = G.z - 15;
    const boiler = add(g, new THREE.CylinderGeometry(1.05, 1.05, 5.2, 16), loco, G.x, y + 1.95, lz + 0.4); boiler.rotation.x = Math.PI / 2; strokeMesh(boiler, 420, 0.45, 'h', L);
    Bq.box(loco, ID, G.x - 1.3, G.x + 1.3, y + 0.9, y + 3.5, lz - 4.6, lz - 2.2); Bq.box(loco, ID, G.x - 1.35, G.x + 1.35, y + 3.5, y + 3.65, lz - 4.9, lz - 2.0);
    Bq.box(loco, ID, G.x - 1.2, G.x + 1.2, y + 0.4, y + 0.95, lz - 4.6, lz + 3.2);
    add(g, new THREE.CylinderGeometry(0.3, 0.24, 1.3, 10), loco, G.x, y + 3.5, lz + 2.2); add(g, new THREE.CylinderGeometry(0.36, 0.3, 0.2, 10), loco, G.x, y + 4.2, lz + 2.2);
    add(g, new THREE.SphereGeometry(0.34, 10, 8), loco, G.x, y + 3.2, lz + 0.6);
    add(g, new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.9) }), G.x, y + 2.0, lz + 3.1);
    const wheel = flatM(0x7a3a30); for (const s of [-1, 1]) for (const dz of [-3.2, -1.2, 0.6, 2.2]) { const w = add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.14, 14), wheel, G.x + s * 1.0, y + 0.62, lz + dz); w.rotation.z = Math.PI / 2; }
    addCol({ type: 'box', x: G.x, z: lz - 0.7, hw: 1.5, hd: 4.4, top: y + 3.6 });
    for (let k = 0; k < 3; k++) Bq.box(tx_('carriage', ['#6a4a3a', '#7a5a44', '#5a4038', '#8a6a50']), ID, G.x - 7.6, G.x - 5.0, y + 0.5, y + 3.2, G.z - 34 - k * 9, G.z - 26 - k * 9);
    // 객차의 지붕과 창, 건너편 선로의 두 번째 기관차
    for (let k = 0; k < 3; k++) { const c0 = G.z - 34 - k * 9, c1 = G.z - 26 - k * 9; Bq.box(M.stoneCool, ID, G.x - 7.75, G.x - 4.85, y + 3.2, y + 3.42, c0 - 0.15, c1 + 0.15); for (let wz = c0 + 0.9; wz < c1 - 0.6; wz += 1.4) Bq.box(dark, ID, G.x - 5.0, G.x - 4.96, y + 1.9, y + 2.7, wz, wz + 0.8); }
    { const l2 = G.z - 44, lx = G.x + 6.3; const b2 = add(g, new THREE.CylinderGeometry(1.0, 1.0, 4.8, 14), loco, lx, y + 1.9, l2 + 0.4); b2.rotation.x = Math.PI / 2; strokeMesh(b2, 300, 0.45, 'h', L);
      Bq.box(loco, ID, lx - 1.25, lx + 1.25, y + 0.9, y + 3.4, l2 - 4.4, l2 - 2.1); Bq.box(loco, ID, lx - 1.15, lx + 1.15, y + 0.4, y + 0.95, l2 - 4.4, l2 + 3); add(g, new THREE.CylinderGeometry(0.28, 0.22, 1.2, 8), loco, lx, y + 3.4, l2 + 2.1);
      add(g, new THREE.SphereGeometry(0.18, 8, 6), lampM, lx, y + 1.95, l2 + 2.95); for (const s2 of [-1, 1]) for (const dz of [-3, -1.1, 0.7, 2.2]) { const w = add(g, new THREE.CylinderGeometry(0.6, 0.6, 0.14, 12), wheel, lx + s2 * 0.95, y + 0.6, l2 + dz); w.rotation.z = Math.PI / 2; } }
    // 증기
    const cm = new THREE.SpriteMaterial({ map: T.cloudTex(), color: 0xeef0fa, transparent: true, opacity: 0.55, depthWrite: false });
    const puffs = []; for (let i = 0; i < 46; i++) { const sp = new THREE.Sprite(cm); g.add(sp); puffs.push({ sp, o: r(), sx: (r() - 0.5) * 2, sz: (r() - 0.5) * 2, src: i % 3 }); }
    W.anim.push((dt, t) => { if (!g.visible) return; for (const p of puffs) { const k = (t * 0.07 + p.o) % 1, bx = p.src === 0 ? G.x : p.src === 1 ? G.x - 6.3 : G.x + 6.3, bz = p.src === 0 ? lz + 2.2 : p.src === 1 ? G.z - 30 : G.z - 44; p.sp.position.set(bx + p.sx * k * 5, y + 4.6 + k * 9, bz + p.sz * k * 4 + k * 3); const s = 2 + k * 8; p.sp.scale.set(s, s, 1); p.sp.material.opacity = 0.5; } });
    // 지붕 너머의 파리: 유럽 다리와 오스만식 건물
    Bq.box(tx_('bridgeFar', T.P.farViolet), ID, G.x - 60, G.x + 60, y + 6, y + 8, G.z - 62, G.z - 58);
    for (const [dx, w, hh] of [[-44, 22, 24], [-18, 20, 28], [8, 24, 26], [36, 22, 30]]) house({ B: Bq, y0: y, x: G.x + dx, z: G.z - 84, w, d: 12, th: 0, floors: Math.round(hh / 4), wall: tx_('haus' + dx, ['#c8c0cc', '#d4ccd4', '#b8b4c8', '#d8d0c8', '#a8a8c0']), roof: M.slate, shutter: null, noDoor: true, noChimney: false });
    for (let i = 0; i < 30; i++) { const s = r() < 0.5 ? -1 : 1; dabPerson(L, G.x + s * (10 + r() * 4), y, G.z + 12 - r() * 40, -s, 0, darkP); }
  });

  // ---------- 11. 에트르타 절벽 ----------
  makeSet('etretat', (Bq, L, g) => {
    const E = ETRETAT, y = E.y, wy = y - 0.3, cl = M.cliff, peb = tx_('pebble', ['#c8c0b4', '#d4ccc0', '#b8b0a8', '#c0b8c4', '#d8d0c0', '#a8a4a8']);
    floor(Bq, peb, E.x + 10, y, E.z, 40, 34);
    seaPlane(g, tx_('seaEt', T.P.seaBlue, { angle: 0, spread: 0.15 }), E.x - 480, wy, E.z);
    waterDabs(L, E.x - 100, E.x - 30, E.z - 80, E.z + 40, wy + 0.02, PP('seaBlue'), 30000, 'z');
    Bq.box(M.trim, ID, E.x - 31.2, E.x - 30, wy - 0.02, wy + 0.06, E.z - 34, E.z + 34);
    // 절벽 본체 + 바다로 뻗은 아치(포르트 다발) + 바늘바위
    const top = tx_('cliffTop', ['#8aa868', '#9ab878', '#7a9860', '#a8b880']);
    for (let x = E.x - 12; x < E.x + 60; x += 3) {                       // 세로 결이 진 백악 절벽
      const fz = E.z - 34 - fbm2(x * 0.11, 7.3) * 7, h = 33 + fbm2(x * 0.07, 2.1) * 8, mid = h * (0.35 + fbm2(x * 0.2, 4.4) * 0.2);
      Bq.box(cl, ID, x, x + 3, y - 2, y + mid, E.z - 76, fz + 1.6 + fbm2(x * 0.3, 1.1) * 1.6);
      Bq.box(cl, ID, x, x + 3, y + mid, y + h, E.z - 76, fz); Bq.box(top, ID, x, x + 3, y + h, y + h + 0.7, E.z - 76, fz);
    }
    for (let x = E.x - 64; x < E.x - 12; x += 1.5) {                     // 바다로 뻗은 아치 (포르트 다발)
      const t = (x - (E.x - 64)) / 52, h = 21 + 13 * t + fbm2(x * 0.15, 9.1) * 3, hw = (7 + fbm2(x * 0.2, 3.3) * 3) * (0.55 + 0.45 * smooth(0, 0.2, t));
      const u = Math.abs(x + 0.75 - (E.x - 40)) / 12, hole = u < 1 ? 19 * (1 - Math.pow(u, 2.4)) : 0, z0 = E.z - 55 - hw, z1 = E.z - 55 + hw;
      Bq.box(cl, ID, x, x + 1.5, hole > 0.6 ? y + hole : y - 2, y + h, z0, z1, hole <= 0.6); Bq.box(top, ID, x, x + 1.5, y + h, y + h + 0.6, z0, z1);
    }
    Bq.pyramid(cl, ID, E.x - 91, E.x - 84, E.z - 58, E.z - 51, y - 2, y + 33);
    addCol({ type: 'box', x: E.x + 24, z: E.z - 55, hw: 36, hd: 21, top: y + 38 });
    const hulls = [[['#3a8a5a', '#4a9a68'], ['#e0c050', '#ecd060']], [['#c8382a', '#d84a34'], ['#f0ece0', '#e0dcd0']], [['#3a6ab8', '#4a80cc'], ['#c8382a', '#d84a34']]];
    [[-14, 8, 1.2], [-8, 14, 0.9], [-18, 18, 1.5]].forEach(([dx, dz, th], i) => boat(Bq, E.x + dx, y, E.z + dz, th, tx_('ehull' + i, hulls[i][0], {}), tx_('edeck' + i, hulls[i][1], {})));
  });

  // ---------- 12 · 13. 베니스 ----------
  makeSet('venice', (Bq, L, g) => {
    const V = VENICE, y = V.y, wy = y - 0.4;
    floor(Bq, M.stoneWarm, V.x, y, V.z + 14, 30, 8);
    seaPlane(g, tx_('canalM', T.P.canal, { angle: 0, spread: 0.15 }), V.x, wy, V.z);
    waterDabs(L, V.x - 80, V.x + 70, V.z - 70, V.z + 6, wy + 0.02, PP('canal'), 34000, 'x');
    const warm = pal('#f4a050', '#f8c070', '#f08060', '#f4b0a0', '#fbe0a0');
    for (let i = 0, N = Math.round(2600 * DEN); i < N; i++) { const x = V.x - 100 + r() * 90, z = V.z - 30 + r() * 38, ln = (0.6 + r() * 0.9) * BIG * 1.4; L.add(x, wy + 0.05, z, 0, 1, 0, 1, 0, (r() - 0.5) * 0.2, ln, ln * 0.28, strokeColor(warm, r), 0.02); }
    // 말뚝과 곤돌라
    const pole = tx_('pole', ['#5a6a8a', '#6a7a9a', '#4a5878', '#8a80a0']);
    for (const [dx, dz, hh] of [[-7, 3.5, 4.6], [-4.5, 1, 5.2], [-1.5, 3, 4.2], [3, 0.5, 5.4], [6.5, 2.8, 4.4], [9, 0, 5], [-11, 0.5, 4.8], [13, 2.5, 4.2]]) Bq.box(pole, ID, V.x + dx - 0.16, V.x + dx + 0.16, wy - 0.5, wy + hh, V.z + dz - 0.16, V.z + dz + 0.16);
    boat(Bq, V.x - 3, wy - 0.3, V.z + 3.2, Math.PI / 2 + 0.1, dark, dark, 8, false); boat(Bq, V.x + 10, wy - 0.3, V.z + 2.2, Math.PI / 2 - 0.15, dark, dark, 8, false);
    // 산타 마리아 델라 살루테 (대운하 건너편)
    const sal = tx_('salute', ['#d8a0b0', '#b890c0', '#e8b898', '#9a98d0', '#e0a898', '#a8a8d8', '#f0c8b0']), sx = V.x + 34, sz = V.z - 64;
    Bq.box(sal, ID, sx - 13, sx + 13, wy, y + 21, sz - 13, sz + 13); Bq.box(sal, ID, sx - 15, sx + 15, wy, y + 1.5, sz + 13, sz + 17);
    Bq.box(sal, ID, sx - 6, sx + 6, y + 1.5, y + 17, sz + 13, sz + 14.4); Bq.tri(sal, [sx - 6.6, y + 17, sz + 14.4], [sx + 6.6, y + 17, sz + 14.4], [sx, y + 21.5, sz + 14.4], [sx, y + 17, sz]);
    const drum = add(g, new THREE.CylinderGeometry(11, 11.6, 6, 16), sal, sx, y + 24, sz); strokeMesh(drum, 900, 0.6, 'v', L);
    const dome = add(g, new THREE.SphereGeometry(11, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), sal, sx, y + 27, sz); strokeMesh(dome, 2200, 0.7, 'v', L);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.39, vx = sx + Math.cos(a) * 12.4, vz = sz + Math.sin(a) * 12.4; add(g, new THREE.CylinderGeometry(1.7, 2.3, 5.5, 8), sal, vx, y + 23.7, vz); add(g, new THREE.SphereGeometry(1.5, 8, 6), sal, vx, y + 27, vz); Bq.box(dark, ID, sx + Math.cos(a + 0.39) * 11.3 - 0.7, sx + Math.cos(a + 0.39) * 11.3 + 0.7, y + 22.4, y + 25.6, sz + Math.sin(a + 0.39) * 11.3 - 0.7, sz + Math.sin(a + 0.39) * 11.3 + 0.7); }
    for (let k = 0; k < 3; k++) Bq.box(sal, ID, sx - 16 - k, sx + 16 + k, wy, y + 1.5 - k * 0.5, sz + 17 + k, sz + 18.2 + k);                 // 물가로 내려가는 계단
    for (const cx of [-5, -1.8, 1.8, 5]) Bq.box(sal, ID, sx + cx - 0.55, sx + cx + 0.55, y + 1.5, y + 17, sz + 14.4, sz + 15.5);        // 정면 기둥
    Bq.box(dark, ID, sx - 1.5, sx + 1.5, y + 1.5, y + 9, sz + 14.4, sz + 14.6);
    for (const cx of [-6.6, 0, 6.6]) Bq.pyramid(sal, ID, sx + cx - 0.5, sx + cx + 0.5, sz + 13.9, sz + 14.9, y + (cx ? 17 : 21.5), y + (cx ? 20 : 24.5));
    for (const cx of [-13, 13]) { Bq.box(sal, ID, sx + cx - 3.2, sx + cx + 3.2, wy, y + 13, sz + 4, sz + 15); Bq.pyramid(sal, ID, sx + cx - 3.4, sx + cx + 3.4, sz + 3.8, sz + 15.2, y + 13, y + 16.5); }
    add(g, new THREE.CylinderGeometry(1.6, 1.8, 4.5, 10), sal, sx, y + 39.5, sz); add(g, new THREE.SphereGeometry(1.9, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), sal, sx, y + 41.7, sz); add(g, new THREE.CylinderGeometry(0.12, 0.12, 3, 5), sal, sx, y + 44.8, sz);
    add(g, new THREE.CylinderGeometry(6, 6.3, 3, 12), sal, sx + 15, y + 20.5, sz - 6); add(g, new THREE.CylinderGeometry(0.9, 1, 2.6, 8), sal, sx + 15, y + 28.8, sz - 6);
    const d2 = add(g, new THREE.SphereGeometry(6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), sal, sx + 15, y + 22, sz - 6); strokeMesh(d2, 700, 0.6, 'v', L); Bq.box(sal, ID, sx + 9, sx + 21, wy, y + 19, sz - 12, sz);
    for (const dx of [9, 21]) { Bq.box(sal, ID, sx + dx - 1.4, sx + dx + 1.4, wy, y + 30, sz - 14.5, sz - 11.7); Bq.pyramid(sal, ID, sx + dx - 1.6, sx + dx + 1.6, sz - 14.7, sz - 11.5, y + 30, y + 35); }
    // 운하 건너편의 저택들
    const cols = [['#e0b8a8', '#ecc8b8', '#d0a898'], ['#d8c8a8', '#e4d4b8', '#c8b898'], ['#c8b0c8', '#d4c0d4', '#b8a0b8'], ['#e8d0b8', '#f0dcc8', '#d8c0a8'], ['#b8c0d0', '#c8d0dc', '#a8b0c4']];
    let px = V.x - 78; cols.forEach((cc, i) => { const w = 13 + r() * 5; house({ B: Bq, y0: wy, x: px + w / 2, z: V.z - 70, w, d: 10, th: 0, floors: 4 + (i % 2), wall: tx_('pal' + i, cc, {}), roof: M.roofOrange, shutter: i % 2 ? M.shutterGreen : null, noDoor: true }); px += w + 0.6; });
    // 산 조르조 마조레 (석호 건너 서쪽, 해 지는 쪽)
    const sg = tx_('sgm', ['#6a6a9a', '#7a78a8', '#5a5c90', '#8a80a8', '#786890']), gx = V.x - 112, gz = V.z - 8;
    Bq.box(sg, ID, gx - 12, gx + 8, wy, wy + 1.2, gz - 46, gz + 40);
    Bq.box(sg, ID, gx - 9, gx + 5, wy + 1, y + 17, gz - 10, gz + 22); Bq.tri(sg, [gx + 5.1, y + 17, gz - 10], [gx + 5.1, y + 17, gz + 22], [gx + 5.1, y + 23, gz + 6], [gx - 5, y + 17, gz + 6]);
    Bq.box(sg, ID, gx - 8, gx + 2, y + 17, y + 19.4, gz + 1, gz + 11);
    add(g, new THREE.CylinderGeometry(6.2, 6.5, 4, 14), sg, gx - 3, y + 21.4, gz + 6); add(g, new THREE.SphereGeometry(6.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), sg, gx - 3, y + 23.4, gz + 6);
    add(g, new THREE.CylinderGeometry(0.9, 1.0, 3, 8), sg, gx - 3, y + 30.6, gz + 6); add(g, new THREE.SphereGeometry(1.05, 8, 6), sg, gx - 3, y + 32.4, gz + 6); add(g, new THREE.CylinderGeometry(0.1, 0.1, 2.4, 4), sg, gx - 3, y + 34.2, gz + 6);
    for (const cz of [-1.5, 3.5, 8.5, 13.5]) Bq.box(sg, ID, gx + 5, gx + 6.1, wy + 1, y + 16, gz + cz - 0.7, gz + cz + 0.7);                  // 신전 같은 정면의 큰 기둥
    Bq.box(sg, ID, gx + 5, gx + 6.4, y + 16, y + 17.4, gz - 2.6, gz + 14.6); Bq.tri(sg, [gx + 6.4, y + 17.4, gz - 3], [gx + 6.4, y + 17.4, gz + 15], [gx + 6.4, y + 22.4, gz + 6], [gx - 5, y + 17, gz + 6]);
    for (const cz of [-3, 6, 15]) Bq.pyramid(sg, ID, gx + 5.4, gx + 6.4, gz + cz - 0.5, gz + cz + 0.5, y + (cz === 6 ? 22.4 : 17.4), y + (cz === 6 ? 25.4 : 20));
    for (const [z0, z1, zp] of [[-10, -2.6, -2.6], [14.6, 22, 14.6]]) Bq.tri(sg, [gx + 5.15, y + 11, gz + z0], [gx + 5.15, y + 11, gz + z1], [gx + 5.15, y + 16.5, gz + zp], [gx - 5, y + 11, gz + 6]);
    Bq.box(sg, ID, gx - 8.6, gx - 2.4, y + 40, y + 41, gz - 20.6, gz - 14.4); Bq.box(sg, ID, gx - 8, gx - 3, y + 41, y + 46, gz - 20, gz - 15);    // 종탑의 종루
    for (const [bx0, bx1, bz0, bz1] of [[-2.95, -2.8, -18.6, -16.4], [-6.6, -4.4, -15.05, -14.9]]) Bq.box(dark, ID, gx + bx0, gx + bx1, y + 41.6, y + 45, gz + bz0, gz + bz1);
    add(g, new THREE.ConeGeometry(3.4, 13, 8), sg, gx - 5.5, y + 52.5, gz - 17.5); add(g, new THREE.SphereGeometry(0.6, 6, 5), sg, gx - 5.5, y + 59.4, gz - 17.5);
    for (const [a, b, hh] of [[-40, -24, 9], [24, 38, 8]]) { Bq.tri(sg, [gx + 3.05, y + hh, gz + a], [gx + 3.05, y + hh, gz + b], [gx + 3.05, y + hh + 3.4, gz + (a + b) / 2], [gx - 5, y + hh, gz + (a + b) / 2]); Bq.pyramid(sg, ID, gx - 9.3, gx + 3.3, gz + a - 0.3, gz + b + 0.3, y + hh, y + hh + 3.4); }
    for (const lz of [-45, 39]) { Bq.box(sg, ID, gx + 5.4, gx + 7, wy, y + 7, gz + lz - 0.8, gz + lz + 0.8); Bq.pyramid(sg, ID, gx + 5.2, gx + 7.2, gz + lz - 1, gz + lz + 1, y + 7, y + 10); }   // 부두 양 끝의 작은 등대
    boat(Bq, gx + 22, wy - 0.3, gz - 14, 0.2, dark, dark, 5, false); boat(Bq, gx + 30, wy - 0.3, gz + 20, -0.3, dark, dark, 4.4, false);
    Bq.box(sg, ID, gx - 8, gx - 3, wy + 1, y + 40, gz - 20, gz - 15);
    for (const [a, b, hh] of [[-40, -24, 9], [24, 38, 8], [-24, -20, 12]]) Bq.box(sg, ID, gx - 9, gx + 3, wy + 1, y + hh, gz + a, gz + b);
  });

  // ---------- 15 · 17. 런던 템스 강 ----------
  makeSet('london', (Bq, L, g) => {
    const D = LONDON, y = D.y, wy = y - 0.5;
    floor(Bq, M.stoneCool, D.x + 6, y, D.z, 8, 26); floor(Bq, M.stoneCool, D.x - 60, y, D.z - 14, 5, 14);
    seaPlane(g, tx_('thamesM', T.P.thames, { angle: 0, spread: 0.15 }), D.x - 200, wy, D.z);
    waterDabs(L, D.x - 160, D.x - 2, D.z - 66, D.z + 62, wy + 0.02, PP('thames'), 34000, 'z');
    const warm = pal('#f08a50', '#f4a868', '#e8706a', '#f8c890', '#f0a0a8');
    for (let i = 0, N = Math.round(2400 * DEN); i < N; i++) { const t = r(), x = D.x - 68 - t * 88, z = D.z - 22 + (r() - 0.5) * (6 + t * 10), ln = (0.6 + r() * 0.9) * BIG * 1.4; L.add(x, wy + 0.05, z, 0, 1, 0, (r() - 0.5) * 0.2, 0, 1, ln, ln * 0.28, strokeColor(warm, r), 0.02); }
    // 채링 크로스 철교
    const bm = tx_('chx', ['#7a80a8', '#8a90b8', '#6a70a0', '#9a94b8', '#8a88b0']), bxx = D.x - 50;
    Bq.box(bm, ID, bxx - 2.4, bxx + 2.4, y + 6, y + 7.6, D.z - 170, D.z + 170);
    for (let z = D.z - 160; z <= D.z + 160; z += 32) Bq.box(bm, ID, bxx - 3, bxx + 3, wy - 0.5, y + 6, z - 2.2, z + 2.2);
    for (let k = 0; k < 5; k++) Bq.box(bm, ID, bxx - 1.2, bxx + 1.2, y + 7.6, y + 10, D.z + 14 + k * 7.4, D.z + 20.6 + k * 7.4);
    const cm = new THREE.SpriteMaterial({ map: T.cloudTex(), color: 0xf4f0f8, transparent: true, opacity: 0.6, depthWrite: false });
    const puffs = []; for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(cm); g.add(sp); puffs.push({ sp, o: r() }); }
    W.anim.push((dt, t) => { if (!g.visible) return; for (const p of puffs) { const k = (t * 0.05 + p.o) % 1; p.sp.position.set(bxx + k * 3, y + 11 + k * 9, D.z + 14 - k * 22); const s = 3 + k * 9; p.sp.scale.set(s, s, 1); } });
    // 국회의사당
    const pm = M.parl, px = D.x - 165;
    Bq.box(pm, ID, px - 9, px + 8, wy, y + 19, D.z - 72, D.z + 30);
    for (let z = D.z - 70; z <= D.z + 28; z += 4.5) Bq.pyramid(pm, ID, px + 6.6, px + 8.2, z - 0.8, z + 0.8, y + 19, y + 24);
    Bq.box(pm, ID, px - 7, px + 7, wy, y + 62, D.z - 68, D.z - 54); for (const [a, b] of [[-6.2, -67.2], [6.2, -67.2], [-6.2, -54.8], [6.2, -54.8]]) Bq.pyramid(pm, ID, px + a - 1.2, px + a + 1.2, D.z + b - 1.2, D.z + b + 1.2, y + 62, y + 74);
    Bq.pyramid(pm, ID, px - 2.5, px + 2.5, D.z - 24.5, D.z - 19.5, y + 19, y + 58);
    Bq.box(pm, ID, px - 4, px + 4, wy, y + 56, D.z + 32, D.z + 40); Bq.box(pm, ID, px - 4.6, px + 4.6, y + 56, y + 62, D.z + 31.4, D.z + 40.6); Bq.pyramid(pm, ID, px - 4.2, px + 4.2, D.z + 31.8, D.z + 40.2, y + 62, y + 78);
    // -- 세부: 강가 테라스, 버팀기둥과 창, 지붕과 굴뚝 첨탑, 빅토리아 타워의 모서리 탑, 시계탑의 시계와 2단 지붕 --
    Bq.box(pm, ID, px + 8, px + 13, wy, y + 2.6, D.z - 74, D.z + 42);
    for (let z = D.z - 72.2; z <= D.z + 30; z += 2.25) { const big = Math.round((z - D.z + 72.2) / 2.25) % 2 === 0; Bq.box(pm, ID, px + 8, px + (big ? 8.9 : 8.5), wy, y + 19, z - 0.3, z + 0.3); if (!big) Bq.pyramid(pm, ID, px + 7.9, px + 8.7, z - 0.4, z + 0.4, y + 19, y + 21.6); }
    for (const yy of [6.2, 12.4]) Bq.box(pm, ID, px + 8, px + 8.7, y + yy, y + yy + 0.5, D.z - 72, D.z + 30);
    Bq.box(pm, ID, px - 6, px + 5, y + 19, y + 23.5, D.z - 54, D.z + 30);
    for (const [zz, hh, w] of [[-46, 34, 1.6], [-36, 30, 1.2], [-8, 31, 1.3], [2, 35, 1.7], [14, 30, 1.2], [24, 33, 1.5]]) { Bq.box(pm, ID, px - w, px + w, y + 19, y + hh, D.z + zz - w, D.z + zz + w); Bq.pyramid(pm, ID, px - w - 0.2, px + w + 0.2, D.z + zz - w - 0.2, D.z + zz + w + 0.2, y + hh, y + hh + 9); }
    Bq.box(pm, ID, px - 3.4, px + 3.4, y + 19, y + 31, D.z - 25.4, D.z - 18.6); for (const [a, b] of [[-3.2, -25.2], [3.2, -25.2], [-3.2, -18.8], [3.2, -18.8]]) Bq.pyramid(pm, ID, px + a - 0.6, px + a + 0.6, D.z + b - 0.6, D.z + b + 0.6, y + 31, y + 37);
    for (const [a, b] of [[-7, -68], [7, -68], [-7, -54], [7, -54]]) Bq.box(pm, ID, px + a - 1.5, px + a + 1.5, wy, y + 64, D.z + b - 1.5, D.z + b + 1.5);
    for (const yy of [20, 34, 48, 60]) Bq.box(pm, ID, px - 7.4, px + 7.4, y + yy, y + yy + 0.8, D.z - 68.4, D.z - 53.6);
    for (let z = D.z - 65.5; z <= D.z - 56; z += 3.1) for (const yy of [24, 38, 51]) Bq.box(dark, ID, px + 7, px + 7.2, y + yy, y + yy + 7, z - 0.7, z + 0.7);
    Bq.box(pm, ID, px - 0.2, px + 0.2, y + 62, y + 80, D.z - 61.2, D.z - 60.8);
    for (const [a, b] of [[-4.4, 31.6], [4.4, 31.6], [-4.4, 40.4], [4.4, 40.4]]) Bq.pyramid(pm, ID, px + a - 0.6, px + a + 0.6, D.z + b - 0.6, D.z + b + 0.6, y + 62, y + 67);
    Bq.box(pm, ID, px - 2.2, px + 2.2, y + 70, y + 73, D.z + 33.8, D.z + 38.2);
    for (const yy of [14, 28, 42]) Bq.box(pm, ID, px - 4.3, px + 4.3, y + yy, y + yy + 0.6, D.z + 31.7, D.z + 40.3);
    const face = add(g, new THREE.CircleGeometry(2.3, 20), flatM(0xf4e8c0), px + 4.7, y + 59, D.z + 36); face.rotation.y = Math.PI / 2; face.castShadow = false;
    boat(Bq, D.x - 22, wy - 0.3, D.z + 12, 0.3, dark, dark, 4, false); boat(Bq, D.x - 36, wy - 0.3, D.z - 26, 2.4, dark, dark, 4.4, false);
  });

  // ---------- 16. 카푸신 대로 ----------
  makeSet('blvd', (Bq, L, g) => {
    const D = BLVD, y = D.y, pave = tx_('pave', ['#c8c8d4', '#d4d4dc', '#b8b8cc', '#d8d0d0', '#c0c8d8', '#e0dce0']);
    floor(Bq, pave, D.x, y, D.z, 100, 17);
    const walls = [['#d8d0c8', '#e4dcd4', '#c8c0bc'], ['#c8c4d0', '#d4d0dc', '#b8b4c4'], ['#e0d4c0', '#ecdfcc', '#d0c4b0'], ['#d0c8c8', '#dcd4d4', '#c0b8bc']];
    // 건물 정면의 세부: 가게 차양, 2층·꼭대기층의 긴 철 발코니, 처마 돌림띠, 지붕창과 굴뚝
    const aw = [['#e8dcc8', '#f0e6d4', '#d8ccb8'], ['#c8584a', '#d86a58', '#f0e6d4'], ['#7a8aa8', '#8a9ab8', '#e8e4dc'], ['#d8b060', '#e4c078', '#f0e6d4'], ['#6a8a70', '#7a9a80', '#e8e4dc']].map((c, k) => tx_('awn' + k, c, {}));
    const shopM = tx_('shop', ['#4a4860', '#5a5870', '#3a3a52', '#6a6078', '#7a6a5a']), potM = tx_('pot', ['#c88a68', '#b87858', '#d89a78']);
    const facade = (x0, w, s, fl, i) => {
      const fz = D.z + s * 17, o = -s, h = fl * 3 + 0.5, ctr = [x0 + w / 2, y + h / 2, fz + s * 6];
      for (let bx = x0 + 0.5, k = 0; bx + 3.2 < x0 + w; bx += 3.7, k++) {
        Bq.box(shopM, ID, bx, bx + 3.2, y + 0.6, y + 2.75, Math.min(fz, fz + o * 0.08), Math.max(fz, fz + o * 0.08));
        if ((k + i) % 3) Bq.quad(aw[(k + i * 2) % aw.length], [bx - 0.1, y + 3.0, fz + o * 0.05], [bx + 3.3, y + 3.0, fz + o * 0.05], [bx + 3.3, y + 2.25, fz + o * 1.7], [bx - 0.1, y + 2.25, fz + o * 1.7], [bx + 1.6, y - 5, fz]);
      }
      for (const by of [6.05, (fl - 1) * 3 + 0.05]) { Bq.box(M.stoneWarm, ID, x0 + 0.2, x0 + w - 0.2, y + by, y + by + 0.14, Math.min(fz, fz + o * 0.75), Math.max(fz, fz + o * 0.75), false); Bq.box(M.ironDark, ID, x0 + 0.2, x0 + w - 0.2, y + by + 0.14, y + by + 1.0, Math.min(fz + o * 0.7, fz + o * 0.76), Math.max(fz + o * 0.7, fz + o * 0.76)); }
      Bq.box(M.stoneWarm, ID, x0, x0 + w, y + h - 0.45, y + h, Math.min(fz, fz + o * 0.5), Math.max(fz, fz + o * 0.5), false);
      Bq.box(M.stoneWarm, ID, x0, x0 + w, y + 3.15, y + 3.4, Math.min(fz, fz + o * 0.25), Math.max(fz, fz + o * 0.25), false);
      for (let bx = x0 + 1.6; bx + 1.2 < x0 + w; bx += 3.1) { const dz0 = fz + s * 0.4, dz1 = fz + s * 1.9; Bq.box(M.stoneWarm, ID, bx, bx + 1.2, y + h, y + h + 1.7, Math.min(dz0, dz1), Math.max(dz0, dz1)); Bq.box(dark, ID, bx + 0.25, bx + 0.95, y + h + 0.35, y + h + 1.4, Math.min(dz0, dz0 + o * 0.04), Math.max(dz0, dz0 + o * 0.04)); Bq.pyramid(M.slate, ID, bx - 0.1, bx + 1.3, Math.min(dz0, dz1) - 0.1, Math.max(dz0, dz1) + 0.1, y + h + 1.7, y + h + 2.4); }
      for (const cx of [x0 + 1.2, x0 + w - 2.4]) { const cz = D.z + s * 22; Bq.box(M.stoneWarm, ID, cx, cx + 1.3, y + h + 2, y + h + 6.2, cz - 0.5, cz + 0.5); for (const q of [0.2, 0.75]) Bq.box(potM, ID, cx + q, cx + q + 0.36, y + h + 6.2, y + h + 6.9, cz - 0.18, cz + 0.18); }
    };
    let x = D.x - 96, i = 0;
    while (x < D.x + 90) { const w = 16 + r() * 6; for (const s of [-1, 1]) { if (s === 1 && Math.abs(x + w / 2 - (D.x - 20)) < w / 2 + 1) continue; house({ B: Bq, y0: y, x: x + w / 2, z: D.z + s * 23, w, d: 12, th: s < 0 ? 0 : Math.PI, floors: 5 + (i % 2), wall: tx_('bl' + (i % 4), walls[i % 4], {}), roof: M.slate, shutter: null, door: M.doorBrown, noBack: true, noSide: true }); facade(x, w, s, 5 + (i % 2), i); } x += w + 0.4; i++; }
    // 발코니가 있는 건물 (보는 자리)
    house({ B: Bq, y0: y, x: D.x - 20, z: D.z + 23.2, w: 20, d: 12, th: Math.PI, floors: 6, wall: tx_('bl9', walls[0], {}), roof: M.slate, shutter: null, noBack: true, noSide: true });
    Bq.box(M.stoneWarm, ID, D.x - 26, D.x - 14, y + 9.6, y + 10, D.z + 14.6, D.z + 17.2, false); addCol({ type: 'box', x: D.x - 20, z: D.z + 15.9, hw: 6, hd: 1.3, top: y + 10 });
    for (let bx = D.x - 26; bx <= D.x - 14; bx += 0.5) Bq.box(M.ironDark, ID, bx - 0.03, bx + 0.03, y + 10, y + 11, D.z + 14.6, D.z + 14.66);
    Bq.box(M.ironDark, ID, D.x - 26, D.x - 14, y + 11, y + 11.08, D.z + 14.56, D.z + 14.7);
    // 겨울 가로수 두 줄
    const tp = pal('#6a5a70', '#8a7078', '#7a80a8', '#a08878', '#5a6088', '#b09a90'), tk = tx_('blTrunk', ['#4a4458', '#5a5068', '#3a3a50']);
    for (const s of [-1, 1]) for (let tx = D.x - 92; tx <= D.x + 92; tx += 8.5) {
      const tz = D.z + s * 8.6 + (r() - 0.5);
      Bq.box(tk, ID, tx - 0.16, tx + 0.16, y, y + 5, tz - 0.16, tz + 0.16);
      for (let k = 0, N = LQ ? 26 : 70; k < N; k++) { const a = r() * 6.283, el = r() * 1.4, rad = 1.2 + r() * 2.2, ln = (0.45 + r() * 0.45) * BIG; L.add(tx + Math.cos(a) * Math.cos(el) * rad, y + 5.2 + Math.sin(el) * rad * 1.4, tz + Math.sin(a) * Math.cos(el) * rad, Math.cos(a), 0.3, Math.sin(a), r() - 0.5, 1, r() - 0.5, ln, ln * 0.5, strokeColor(tp, r), 0); }
    }
    // 가로등, 광고탑(모리스 기둥), 2층 승합마차
    for (const s of [-1, 1]) for (let lx = D.x - 88; lx <= D.x + 88; lx += 17) { const lz = D.z + s * 9.9; Bq.box(M.ironDark, ID, lx - 0.07, lx + 0.07, y, y + 4.2, lz - 0.07, lz + 0.07); Bq.box(M.ironDark, ID, lx - 0.24, lx + 0.24, y + 4.2, y + 4.3, lz - 0.24, lz + 0.24); add(g, new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.2, 0.95) }), lx, y + 4.55, lz); }
    const morris = tx_('morris', ['#3f6a5a', '#4f7a68', '#2f5a50', '#c8b890', '#b85a48']);
    for (const [mx, mz] of [[-52, -11.5], [-4, 11.5], [34, -11.5], [66, 11.5]]) { const col = add(g, new THREE.CylinderGeometry(0.7, 0.7, 3.2, 12), morris, D.x + mx, y + 1.6, D.z + mz); strokeMesh(col, 160, 0.35, 'v', L); add(g, new THREE.SphereGeometry(0.85, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.ironDark, D.x + mx, y + 3.2, D.z + mz); }
    const bus = tx_('omnibus', ['#b88a3a', '#c89a48', '#a87a34', '#3a4a6a']);
    for (const [ox2, oz2] of [[-38, -3.2], [22, 3.4], [58, -2.6]]) { Bq.box(bus, ID, D.x + ox2 - 2.6, D.x + ox2 + 2.6, y + 0.7, y + 2.7, D.z + oz2 - 1.0, D.z + oz2 + 1.0); Bq.box(dark, ID, D.x + ox2 - 2.2, D.x + ox2 + 2.2, y + 1.6, y + 2.3, D.z + oz2 - 1.03, D.z + oz2 + 1.03); Bq.box(bus, ID, D.x + ox2 - 2.7, D.x + ox2 + 2.7, y + 2.7, y + 2.85, D.z + oz2 - 1.1, D.z + oz2 + 1.1);
      for (let k = 0; k < 5; k++) dabPerson(L, D.x + ox2 - 2 + k, y + 2.85, D.z + oz2 + (k % 2 ? 0.4 : -0.4), 0, 1, darkP, 1.0); for (const dx of [-1.6, 1.6]) for (const sz of [-1, 1]) { const w = add(g, new THREE.CylinderGeometry(0.6, 0.6, 0.1, 12), flatM(0x3a2e2a), D.x + ox2 + dx, y + 0.6, D.z + oz2 + sz * 1.07); w.rotation.x = Math.PI / 2; } }
    // 인파와 마차: 검은 붓 터치들
    for (let k = 0, N = LQ ? 260 : 620; k < N; k++) { const side = r() < 0.8, px = D.x - 95 + r() * 190, pz = side ? D.z + (r() < 0.5 ? -1 : 1) * (10.5 + r() * 5) : D.z + (r() - 0.5) * 16; dabPerson(L, px, y, pz, 0, 1, darkP, 1.55); }
    const cab = tx_('cab', ['#2c3040', '#3a3a4c', '#22263a', '#4a4050']);
    for (let k = 0; k < 14; k++) { const cx = D.x - 90 + r() * 180, cz = D.z + (r() - 0.5) * 12; Bq.box(cab, ID, cx - 1.6, cx + 1.6, y + 0.6, y + 2.4, cz - 0.9, cz + 0.9); for (const dx of [-1, 1]) { const w = add(g, new THREE.CylinderGeometry(0.55, 0.55, 0.1, 12), flatM(0x3a2e2a), cx + dx, y + 0.55, cz + 0.95); w.rotation.x = Math.PI / 2; } dabPerson(L, cx + 2.6, y, cz, 0, 1, pal('#4a3a30', '#5a4a3a', '#3a3038'), 1.5); }
  });

  // ---------- 18. 트루빌 해변 ----------
  makeSet('trouville', (Bq, L, g) => {
    const V = TROUVILLE, y = V.y, wy = y - 0.25;
    floor(Bq, M.sand, V.x, y, V.z - 14, 42, 22);
    seaPlane(g, tx_('seaTr', T.P.seaBlue, { angle: 0, spread: 0.15 }), V.x, wy, V.z + 458);
    waterDabs(L, V.x - 50, V.x + 50, V.z + 8.5, V.z + 60, wy + 0.02, PP('seaBlue'), 22000, 'x');
    Bq.box(M.trim, ID, V.x - 42, V.x + 42, wy - 0.02, wy + 0.05, V.z + 8, V.z + 9.2);
    chair(Bq, V.x - 0.85, y, V.z - 3, Math.PI - 0.25, 'tv0'); chair(Bq, V.x + 0.95, y, V.z - 3.1, Math.PI + 0.3, 'tv1'); chair(Bq, V.x + 0.1, y, V.z - 1.9, Math.PI, null);
    // 멀리 해변 오두막 · 깃대 · 산책하는 사람들
    const hut = [['#e8e0d0', '#f4ece0'], ['#c8d8e0', '#d8e4ec'], ['#e8c8c0', '#f0d8d0']];
    for (let k = 0; k < 7; k++) { const hx = V.x - 30 + k * 6.2; Bq.box(tx_('hut' + (k % 3), hut[k % 3], {}), ID, hx - 1.3, hx + 1.3, y, y + 2.4, V.z - 30, V.z - 27.6); Bq.pyramid(M.roofSlate, ID, hx - 1.5, hx + 1.5, V.z - 30.2, V.z - 27.4, y + 2.4, y + 3.6); }
    Bq.box(M.wood, ID, V.x + 14 - 0.06, V.x + 14 + 0.06, y, y + 7, V.z - 12 - 0.06, V.z - 12 + 0.06); Bq.box(tx_('flag', ['#d83a30', '#e85040', '#c82a28']), ID, V.x + 14.06, V.x + 15.6, y + 6, y + 6.9, V.z - 12.03, V.z - 11.97);
    const walk = pal('#3a3a4a', '#f0ece4', '#5a6a8a', '#d8b8b0', '#2c2c38', '#8a6a5a');
    for (let k = 0; k < 70; k++) dabPerson(L, V.x - 40 + r() * 80, y, V.z + 2 + r() * 5.5, 0, -1, walk, 1.55);
    for (const [dx, dz, s] of [[-18, 30, 1], [10, 46, 0.8], [26, 34, 1.1]]) { const Tf = makeT(V.x + dx, wy, V.z + dz, 0.4); Bq.box(M.wood, Tf, -0.4 * s, 0.4 * s, 0, 0.5 * s, -1.6 * s, 1.6 * s); Bq.tri(M.trim, Tf(0, 0.5 * s, 1.4 * s), Tf(0, 0.5 * s, -0.4 * s), Tf(0, 4.4 * s, 0.1 * s), Tf(-5, 2, 0)); Bq.tri(M.trim, Tf(0, 0.5 * s, 1.4 * s), Tf(0, 0.5 * s, -0.4 * s), Tf(0, 4.4 * s, 0.1 * s), Tf(5, 2, 0)); }
  });

  // ---------- 공용 코드가 기대하는 것들 ----------
  W.graph = { nodes: { a: [0, -10] }, adj: { a: [] } };
  W.nearestNode = () => 'a';
  W.route = (fx, fz, tx, tz) => [[tx, tz]];
  W.zoneAt = () => ({ name: '' });
  W.cafePos = new THREE.Vector3(9999, 0, 9999);
  W.update = (dt, t, env) => {
    for (const f of W.anim) f(dt, t, env);
    winLit.color.copy(new THREE.Color(0x4a5a7c).lerp(new THREE.Color(2.2, 1.4, 0.5), Math.min(1, env.night * 1.2)));
  };
  return W;
}
