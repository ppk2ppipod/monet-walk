import * as THREE from 'three';
import { makeHuman } from './human.js';
import { POND, LUNCH, CAMILLE, HILL, POPPY, HAY, CATH, STATION, ETRETAT, VENICE, BLVD, TROUVILLE } from './world.js';

// 모네의 그림 속 사람들. 모든 그림이 낮 장면이라 낮·밤 일과가 같다
const P = (name, look, beh, lines, extra = {}) => ({ name, look, day: beh, night: beh, lines: { day: lines, night: lines }, ...extra });
const white = '#f4f2ee';
export const NPC_DEFS = [
  // --- 양산을 든 여인 (언덕 위) ---
  P('양산을 든 카미유', { dress: white, hat: 'bonnet', hatColor: '#f6f0dc', hair: '#4a3020', parasol: true, parasolColor: '#f0f4ec' }, { kind: 'stand', at: [HILL.x, HILL.z], face: 0.6 },
    ['바람이 참 좋지요? 양산이 날아갈 것만 같아요.', '클로드는 저더러 움직이지 말라는데, 구름은 저렇게 빨리 지나가는걸요.']),
  P('어린 장', { coat: '#f0ece0', pants: '#e8e2d2', hat: 'straw', hair: '#8a6a3a', skin: '#f0c8a8', scale: 0.62 }, { kind: 'stand', at: [HILL.x - 4.2, HILL.z - 1.8], face: 0.8 },
    ['엄마 치마가 깃발처럼 펄럭여요!']),
  // --- 양귀비 들판 ---
  P('양귀비 밭의 여인', { dress: '#4a5a7a', hat: 'straw', hatColor: '#e8d8a0', hair: '#4a3020', parasol: true, parasolColor: '#8aa0c0' }, { kind: 'patrol', path: [[POPPY.x + 16, POPPY.z + 14], [POPPY.x + 4, POPPY.z + 5], [POPPY.x - 8, POPPY.z - 5], [POPPY.x + 4, POPPY.z + 5]], wait: 3, slow: 0.55 },
    ['빨간 꽃이 끝도 없어요. 걸을 때마다 치마에 꽃물이 들 것 같아요.']),
  P('양귀비 밭의 아이', { coat: '#e8e4d8', pants: '#5a6a8a', hat: 'straw', hair: '#7a5a3a', skin: '#f0c8a8', scale: 0.6 }, { kind: 'follow', who: '양귀비 밭의 여인', off: [0.9, 0.5] },
    ['꽃을 이만큼 꺾었어요!']),
  P('언덕 위의 여인', { dress: '#3a3a4a', hat: 'bonnet', hatColor: '#e8d8c0', hair: '#3a2a20' }, { kind: 'stand', at: [POPPY.x - 18, POPPY.z - 10], face: 1.2 },
    ['아래쪽이 더 붉네요. 천천히 내려가 볼까요.']),
  // --- 수련 연못 · 일본식 다리 ---
  P('클로드 모네', { coat: '#e8e2d0', pants: '#d8d2c4', shirt: '#f6f2ea', hat: 'straw', hatColor: '#e8d49a', beard: '#f0f0ec', hair: '#e8e8e4', skin: '#e8b898' }, { kind: 'stand', at: [POND.x - 3, POND.z + 10.2], face: Math.PI },
    ['빛은 한순간도 같지 않네. 그래서 같은 연못을 수백 번 그리지.', '사물을 그리려 하지 말게. 그 위에 얹힌 빛과 공기를 그리게.', '이 연못은 내가 만든 가장 아름다운 작품이라네.']),
  P('다리 위의 여인', { dress: '#e8d8e4', hat: 'straw', hatColor: '#f0e4c0', hair: '#5a3a20', parasol: true, parasolColor: '#f4eef0' }, { kind: 'stand', at: [POND.bx, POND.z], face: Math.PI / 2, y: 1.3 },
    ['다리 위에서 보면 수련이 하늘에 떠 있는 것 같아요.']),
  // --- 지베르니의 정원 ---
  P('정원사', { coat: '#6a8a9a', pants: '#6a5a4a', hat: 'straw', hair: '#5a4a3a', skin: '#d8a078' }, { kind: 'work', area: [-27, -6, -66, -46] },
    ['주인어른은 꽃 색깔까지 일일이 정해 주십니다. 물감 짜듯이 심으라 하시지요.']),
  P('정원사', { coat: '#8a7a5a', pants: '#5a5a6a', hat: 'cap', hatColor: '#5a5a4a', hair: '#3a2a1a', skin: '#d8a078' }, { kind: 'work', area: [6, 27, -36, -20] },
    ['아이리스가 한창입니다. 저 보랏빛 좀 보세요.']),
  // --- 점심 식사 ---
  P('흙장난하는 장', { coat: '#f0ece0', pants: '#e0dcd0', hat: 'straw', hair: '#8a6a3a', skin: '#f0c8a8', scale: 0.56 }, { kind: 'stand', at: [LUNCH.x + 1.9, LUNCH.z + 3.0], face: -2.3, anim: 'ground' },
    ['나무 블록으로 탑을 쌓는 중이에요. 건드리면 안 돼요!']),
  P('산책하는 부인', { dress: '#f0ece4', hat: 'bonnet', hatColor: '#f4eee0', hair: '#4a3020' }, { kind: 'patrol', path: [[LUNCH.x - 9, LUNCH.z - 9], [LUNCH.x + 7, LUNCH.z - 10.5]], wait: 4, slow: 0.5 },
    ['점심이 길어졌네요. 볕이 좋아서 다들 일어날 줄을 몰라요.']),
  P('산책하는 부인', { dress: '#c8b8c8', hat: 'straw', hatColor: '#e8dcc0', hair: '#6a4a2a' }, { kind: 'follow', who: '산책하는 부인', off: [0.9, 0.2] },
    ['장미 향이 여기까지 나요.']),
  // --- 정원의 카미유 ---
  P('정원의 카미유', { dress: '#dce6f0', hat: 'straw', hatColor: '#f0e8d0', hair: '#4a3020' }, { kind: 'seat', seat: 'camille0' },
    ['여기 앉아 있으면 제라늄 사이로 아이가 뛰노는 게 보여요.']),
  P('굴렁쇠를 든 아이', { coat: '#e8e8f0', pants: '#6a7a9a', hat: 'straw', hair: '#8a6a3a', skin: '#f0c8a8', scale: 0.6 }, { kind: 'stand', at: [CAMILLE.x + 2.3, CAMILLE.z + 2.5], face: -0.7 },
    ['굴렁쇠 굴리는 거 보여 줄까요?']),
  P('유모', { dress: '#3a3a48', apron: true, hat: 'bonnet', hair: '#3a2a20' }, { kind: 'stand', at: [CAMILLE.x + 3.9, CAMILLE.z + 1.0], face: -1.0 },
    ['도련님, 화단은 밟지 마세요.']),
  // --- 건초더미 ---
  P('농부', { coat: '#7a8ab0', pants: '#8a7a5a', hat: 'straw', hair: '#5a4a3a', skin: '#d8a078' }, { kind: 'work', area: [HAY.x - 26, HAY.x - 15, HAY.z - 10, HAY.z + 8] },
    ['화가 양반은 해가 움직일 때마다 캔버스를 바꿔 들더이다. 건초더미 하나를 스무 번은 그렸을 거요.']),
  // --- 루앙 대성당 ---
  P('광장의 신사', { coat: '#3a3a48', coatLong: true, pants: '#3a3a48', hat: 'bowler', hair: '#2a2a2a' }, { kind: 'patrol', path: [[CATH.x - 30, CATH.z - 16], [CATH.x - 12, CATH.z + 14]], wait: 4, slow: 0.6, y: CATH.y },
    ['저 돌벽이 아침엔 푸르고 저녁엔 금빛이지요. 같은 성당이 맞나 싶을 만큼.']),
  P('광장의 부인', { dress: '#6a5a7a', hat: 'bonnet', hatColor: '#e0d8d0', hair: '#4a3020' }, { kind: 'patrol', path: [[CATH.x - 16, CATH.z - 6], [CATH.x - 38, CATH.z + 10]], wait: 5, slow: 0.55, y: CATH.y },
    ['길 건너 가게 이층에서 어떤 화가가 온종일 성당만 그리고 있대요.']),
  // --- 생 라자르 역 ---
  P('역무원', { coat: '#2a3048', coatLong: true, pants: '#2a3048', hat: 'cap', hatColor: '#2a3048', hair: '#3a2a1a', beard: '#3a2a1a' }, { kind: 'stand', at: [STATION.x + 2.6, STATION.z - 3], face: 0.3, y: STATION.y },
    ['화가 양반이 역장님을 찾아가 기차를 세우고 증기를 더 뿜어 달라 했답니다. 그림 그린다고요!']),
  P('여행객', { dress: '#5a4a5a', hat: 'bonnet', hatColor: '#d8d0c8', hair: '#4a3020' }, { kind: 'stand', at: [STATION.x - 10.6, STATION.z + 6], face: 1.2, y: STATION.y },
    ['증기 때문에 지붕이 구름 속에 떠 있는 것 같네요.']),
  // --- 에트르타 ---
  P('어부', { coat: '#4a6a8a', pants: '#6a5a4a', hat: 'cap', hatColor: '#3a4a5a', hair: '#4a3a2a', beard: '#4a3a2a', skin: '#d8a078' }, { kind: 'work', area: [ETRETAT.x - 20, ETRETAT.x - 8, ETRETAT.z + 6, ETRETAT.z + 20], y: ETRETAT.y },
    ['저 구멍 난 절벽 말이오? 코끼리가 바다에 코를 담근 것 같다고들 하지요.']),
  // --- 베니스 ---
  P('곤돌라 사공', { coat: '#f0ece4', pants: '#2a2a38', hat: 'straw', hatColor: '#e8d8a0', hair: '#2a1a10', skin: '#d8a078' }, { kind: 'stand', at: [VENICE.x - 3, VENICE.z + 8.2], face: Math.PI, y: VENICE.y },
    ['이 도시는 물 위에 뜬 빛이지요. 한 바퀴 태워 드릴까요, 시뇨레?']),
  // --- 카푸신 대로 ---
  P('발코니의 신사', { coat: '#22222c', coatLong: true, pants: '#22222c', hat: 'bowler', hair: '#2a2a2a' }, { kind: 'stand', at: [BLVD.x - 15.6, BLVD.z + 15.6], face: Math.PI + 0.3, y: BLVD.y + 10 },
    ['내려다보면 사람들이 꼭 검은 붓자국 같지 않소? 어떤 평론가는 그걸 보고 화를 냈다더군.']),
  // --- 트루빌 해변 ---
  P('해변의 카미유', { dress: white, hat: 'bonnet', hatColor: '#f0e0d8', hair: '#4a3020', parasol: true, parasolColor: '#f4f2ee' }, { kind: 'seat', seat: 'tv0' },
    ['바람에 모래가 날려요. 그림에도 모래알이 붙었을 거예요.']),
  P('부댕 부인', { dress: '#2a2a34', hat: 'bonnet', hatColor: '#2a2a34', hair: '#3a2a20', parasol: true, parasolColor: '#3a3a48' }, { kind: 'seat', seat: 'tv1' },
    ['이렇게 앉아 바다를 보는 게 제일이지요.']),
];

const tmp = new THREE.Vector3();
export class NPCs {
  constructor(scene, world) {
    this.W = world; this.list = [];
    for (const d of NPC_DEFS) {
      const h = makeHuman(d.look);
      scene.add(h.root);
      const n = { def: d, h, name: d.name, pos: new THREE.Vector3(), yaw: 0, path: [], beh: null, mode: 'idle', wait: 0, visible: false, talking: false, speed: (d.speed || 1.35), stuck: 0, seat: null, pi: 0, pace: 0.85 + Math.random() * 0.3, leg: 1, cur: 0, hesT: 5 + Math.random() * 14, hold: 0, ph: Math.random() * 9 };
      h.root.visible = false;
      this.list.push(n);
    }
    this.isNight = null;
  }
  get(name) { return this.list.find(n => n.name === name); }
  homeOf(n) {
    const b = n.def.day || n.def.night; let x = 0, z = 0;
    if (b) { const p = this.spotOf(b, n, true); x = p[0]; z = p[1]; }
    let best = this.W.doors[0], bd = 1e9;
    for (const d of this.W.doors) { const dd = Math.hypot(d.x - x, d.z - z); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }
  spotOf(b, n, noRand) {
    const W = this.W;
    switch (b.kind) {
      case 'wander': { const k = noRand ? b.nodes[0] : b.nodes[(Math.random() * b.nodes.length) | 0]; n && (n.node = k); return W.graph.nodes[k]; }
      case 'seat': { const s = W.seats[b.seat]; return [s.x, s.z]; }
      case 'work': { const [x0, x1, z0, z1] = b.area; return noRand ? [(x0 + x1) / 2, (z0 + z1) / 2] : [x0 + Math.random() * (x1 - x0), z0 + Math.random() * (z1 - z0)]; }
      case 'kneel': case 'stand': return b.at;
      case 'patrol': return b.path[0];
      case 'follow': { const t = this.get(b.who); return t ? [t.pos.x + 1, t.pos.z] : [0, 0]; }
    }
    return [0, 0];
  }
  releaseSeat(n) { if (n.seat) { n.seat.occupant = null; n.seat = null; } }
  setNight(isNight, instant) {
    if (this.isNight === isNight) return;
    this.isNight = isNight;
    for (const n of this.list) {
      const b = isNight ? n.def.night : n.def.day;
      n.talking = false;
      this.releaseSeat(n);
      n.home = n.home || this.homeOf(n);
      if (instant || !n.visible) {
        if (!b) { n.visible = false; n.beh = null; n.h.root.visible = false; continue; }
        n.beh = b; n.visible = true; n.h.root.visible = true;
        if (instant) {
          const p = this.spotOf(b, n);
          n.pos.set(p[0], 0, p[1]); n.path = []; this.arrive(n);
          if (b.kind === 'wander') n.wait = Math.random() * 3;
        } else {
          n.pos.set(n.home.x, 0, n.home.z); n.path = this.routeTo(n, b);
        }
      } else {
        if (!b) { n.beh = { kind: 'home' }; n.path = this.W.route(n.pos.x, n.pos.z, n.home.x, n.home.z).concat([[n.home.fx, n.home.fz]]); n.mode = 'walk'; }
        else { n.beh = b; n.path = this.routeTo(n, b); }
      }
    }
    // 따라다니는 NPC는 대상 옆으로
    for (const n of this.list) if (n.beh && n.beh.kind === 'follow' && instant) { const t = this.get(n.beh.who); if (t) n.pos.set(t.pos.x + 0.8, 0, t.pos.z + 0.3); }
  }
  routeTo(n, b) {
    if (b.kind === 'follow') return [];
    const p = this.spotOf(b, n);
    if (b.kind === 'seat') { const s = this.W.seats[b.seat]; return this.W.route(n.pos.x, n.pos.z, s.x + Math.sin(s.th) * 0.8, s.z + Math.cos(s.th) * 0.8).concat([[s.x, s.z]]); }
    return this.W.route(n.pos.x, n.pos.z, p[0], p[1]);
  }
  arrive(n) {
    const b = n.beh; if (!b) return;
    n.path = [];
    switch (b.kind) {
      case 'seat': { const s = this.W.seats[b.seat]; if (s.occupant && s.occupant !== n) { n.mode = 'idle'; n.wait = 3; n.beh = { kind: 'wander', nodes: PLAZA }; return; } s.occupant = n; n.seat = s; n.pos.set(s.x, 0, s.z); n.yaw = s.th; n.mode = 'sit'; n.seatH = s.y; break; }
      case 'kneel': n.pos.set(b.at[0], 0, b.at[1]); n.yaw = b.face; n.mode = 'kneel'; break;
      case 'stand': n.pos.set(b.at[0], 0, b.at[1]); n.yaw = b.face; n.mode = b.anim || 'idle'; break;
      case 'work': n.mode = 'work'; n.wait = 6 + Math.random() * 8; break;
      case 'wander': n.mode = 'idle'; n.wait = (b.pause ? b.pause[0] + Math.random() * (b.pause[1] - b.pause[0]) : 2 + Math.random() * 5) * (Math.random() < 0.2 ? 2.6 : 1.25); break;
      case 'patrol': n.mode = 'idle'; n.wait = (b.wait ?? 2) * (0.8 + Math.random() * 1.7); break;
      case 'home': n.visible = false; n.h.root.visible = false; n.beh = null; break;
    }
  }
  next(n) {
    const b = n.beh, W = this.W;
    if (b.kind === 'wander') {
      let nb = W.graph.adj[n.node].filter(k => b.nodes.includes(k));
      const fresh = nb.filter(k => k !== n.prev); if (fresh.length) nb = fresh;   // 왔던 길로 곧장 되돌아가지 않게
      n.prev = n.node;
      const k = nb.length ? nb[(Math.random() * nb.length) | 0] : b.nodes[0];
      n.node = k; n.path = [W.graph.nodes[k].slice()];
    } else if (b.kind === 'work') {
      const [x0, x1, z0, z1] = b.area;
      n.path = [[Math.max(x0, Math.min(x1, n.pos.x + (Math.random() - 0.5) * 12)), Math.max(z0, Math.min(z1, n.pos.z + (Math.random() - 0.5) * 12))]];
    } else if (b.kind === 'patrol') {
      n.pi = (n.pi + 1) % b.path.length; n.path = [b.path[n.pi]];
    }
    n.mode = 'walk'; n.leg = 0.8 + Math.random() * 0.4;   // 걸음마다 빠르기가 조금씩 다르게
  }
  update(dt, player) {
    const W = this.W;
    for (const n of this.list) {
      if (!n.visible) continue;
      const dxp = player.pos.x - n.pos.x, dzp = player.pos.z - n.pos.z, dp = Math.hypot(dxp, dzp);
      let lookYaw = 0;
      if (n.talking) {
        if (n.mode === 'walk') n.mode = 'idle';
        const want = Math.atan2(dxp, dzp);
        if (n.mode !== 'sit' && n.mode !== 'kneel') n.yaw = lerpAng(n.yaw, want, dt * 6);
        else lookYaw = angDiff(want, n.yaw);
      } else if (n.beh && n.beh.kind === 'follow') {
        const t = this.get(n.beh.who);
        if (t && t.visible) {
          const o = n.beh.off, c = Math.cos(t.yaw), s = Math.sin(t.yaw);
          const tx = t.pos.x + o[0] * c + o[1] * s, tz = t.pos.z - o[0] * s + o[1] * c;
          const d = Math.hypot(tx - n.pos.x, tz - n.pos.z);
          if (d > 0.25) { const sp = Math.min(d * 2, 2.2); n.pos.x += (tx - n.pos.x) / d * sp * dt; n.pos.z += (tz - n.pos.z) / d * sp * dt; n.yaw = lerpAng(n.yaw, Math.atan2(tx - n.pos.x, tz - n.pos.z), dt * 5); n.mode = 'walk'; n.curSpeed = sp; }
          else { n.mode = 'idle'; n.yaw = lerpAng(n.yaw, t.yaw, dt * 3); }
        }
      } else if (n.path.length) {
        const [tx, tz] = n.path[0];
        const d = Math.hypot(tx - n.pos.x, tz - n.pos.z);
        // 느긋한 걸음: 천천히 출발·정지, 사람마다·걸음마다 다른 빠르기, 가끔 멈춰 서서 둘러보기
        n.ph += dt;
        const kid = n.speed > 2, seatLeg = n.beh && n.beh.kind === 'seat';
        let want = n.speed * 0.62 * (n.beh && n.beh.slow || 1) * n.pace * n.leg * (0.9 + 0.1 * Math.sin(n.ph * 0.7));
        if (n.path.length === 1) want *= Math.min(1, 0.4 + d / 1.6);
        if (n.hold > 0) { n.hold -= dt; want = 0; lookYaw = Math.sin(n.ph * 0.8) * 0.75; }
        else if (!kid && !seatLeg && d > 2) { n.hesT -= dt; if (n.hesT <= 0) { n.hold = 1.5 + Math.random() * 3.5; n.hesT = 9 + Math.random() * 22; } }
        n.cur += (want - n.cur) * Math.min(1, dt * 1.6);
        const sp = n.cur;
        n.curSpeed = sp; n.mode = sp > 0.1 ? 'walk' : 'idle';
        if (d < 0.35) { n.path.shift(); n.stuck = 0; if (!n.path.length) this.arrive(n); }
        else {
          const ox = n.pos.x, oz = n.pos.z;
          n.pos.x += (tx - n.pos.x) / d * sp * dt; n.pos.z += (tz - n.pos.z) / d * sp * dt;
          if (!(n.beh && n.beh.kind === 'seat' && n.path.length === 1)) { const by = (n.beh && n.beh.y != null ? n.beh.y : 0) + 0.5; W.resolve(n.pos, 0.3, W.support(n.pos.x, n.pos.z, by) + 0.01); }
          // 플레이어 피하기
          if (dp < 0.75) { n.pos.x -= dxp / dp * (0.75 - dp); n.pos.z -= dzp / dp * (0.75 - dp); }
          n.yaw = lerpAng(n.yaw, Math.atan2(tx - ox, tz - oz), dt * 3.6);
          const moved = Math.hypot(n.pos.x - ox, n.pos.z - oz);
          n.stuck = moved < sp * dt * 0.3 ? n.stuck + dt : 0;
          if (n.stuck > 2.5) { n.pos.x = tx; n.pos.z = tz; n.stuck = 0; }
        }
      } else if (n.beh) {
        n.wait -= dt; n.cur = 0; n.ph += dt;
        if (n.mode === 'idle' && dp < 6) lookYaw = angDiff(Math.atan2(dxp, dzp), n.yaw);
        else if (n.mode === 'idle') lookYaw = Math.sin(n.ph * 0.45) * 0.55 + Math.sin(n.ph * 0.17 + 2) * 0.25;   // 서 있을 때도 천천히 주위를 둘러본다
        if (n.wait <= 0 && ['wander', 'work', 'patrol'].includes(n.beh.kind)) this.next(n);
      }
      const ground = n.mode === 'sit' ? 0 : W.support(n.pos.x, n.pos.z, (n.beh && n.beh.y != null ? n.beh.y : 0) + 0.5);
      n.pos.y = n.mode === 'sit' ? 0 : ground;
      n.h.root.position.set(n.pos.x, n.mode === 'sit' ? (n.seatH - 0.5) * 0 + 0 : ground, n.pos.z);
      if (n.mode === 'sit') { n.h.root.position.y = n.seatH - 0.5 - 0.02 + 0; }
      n.h.body.rotation.y = n.yaw;
      const mode = n.talking && n.mode === 'idle' ? 'talk' : n.mode;
      n.h.update(dt, { mode, speed: n.curSpeed || 1.3, lookYaw, seatH: 0.52 });
    }
  }
}
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
export function lerpAng(a, b, k) { return a + angDiff(b, a) * Math.min(1, k); }
export { angDiff };
