// 모네의 정원 — 소리
// 음악: 하프 아르페지오와 플루트가 떠다니는 인상주의풍 (온음음계·5음음계, 뚜렷한 박자 없이 물결처럼)
// 현장음: 그림마다 다르다 — 항구의 물결과 갈매기, 연못의 개구리, 역의 증기, 바닷가 파도, 눈밭의 고요, 대로의 마차 …
const PROFILES = {
  //          바람  잎새  잔물결 파도  증기  웅성  새   그 장면에만 나는 소리
  harbor:  { wind: .020, leaf: 0,    lap: .060, wave: 0,    hiss: 0,    crowd: 0,    bird: 0,   ev: [['gull', 9], ['horn', 38], ['creak', 13]] },
  pond:    { wind: .012, leaf: .012, lap: .022, wave: 0,    hiss: 0,    crowd: 0,    bird: .45, ev: [['frog', 11], ['plop', 17]] },
  garden:  { wind: .012, leaf: .016, lap: 0,    wave: 0,    hiss: 0,    crowd: 0,    bird: .6,  ev: [['bee', 14]] },
  meadow:  { wind: .030, leaf: .024, lap: 0,    wave: 0,    hiss: 0,    crowd: 0,    bird: .3,  ev: [['lark', 12]] },
  field:   { wind: .028, leaf: .014, lap: 0,    wave: 0,    hiss: 0,    crowd: 0,    bird: .15, ev: [['crow', 21]] },
  river:   { wind: .016, leaf: .034, lap: .040, wave: 0,    hiss: 0,    crowd: 0,    bird: .4,  ev: [['plop', 20]] },
  snow:    { wind: .034, leaf: 0,    lap: 0,    wave: 0,    hiss: 0,    crowd: 0,    bird: 0,   ev: [['magpie', 13]] },
  square:  { wind: .012, leaf: 0,    lap: 0,    wave: 0,    hiss: 0,    crowd: .020, bird: 0,   ev: [['bells', 26], ['pigeon', 12]] },
  station: { wind: .008, leaf: 0,    lap: 0,    wave: 0,    hiss: .030, crowd: .018, bird: 0,   ev: [['chuff', 16], ['whistle', 34], ['handbell', 23]] },
  sea:     { wind: .030, leaf: 0,    lap: 0,    wave: .110, hiss: 0,    crowd: 0,    bird: 0,   ev: [['gull', 8]] },
  beach:   { wind: .024, leaf: 0,    lap: 0,    wave: .065, hiss: 0,    crowd: .006, bird: 0,   ev: [['gull', 11]] },
  canal:   { wind: .008, leaf: 0,    lap: .055, wave: 0,    hiss: 0,    crowd: 0,    bird: 0,   ev: [['oar', 9], ['farbell', 30], ['gull', 24]] },
  thames:  { wind: .018, leaf: 0,    lap: .034, wave: 0,    hiss: 0,    crowd: 0,    bird: 0,   ev: [['horn', 22], ['bigben', 40], ['chuffFar', 27]] },
  city:    { wind: .010, leaf: 0,    lap: 0,    wave: 0,    hiss: 0,    crowd: .040, bird: 0,   ev: [['hooves', 8], ['handbell', 30]] },
};
const SCALES = [   // [가장 낮은 음(MIDI), 음계] — 화음이 '해결'되지 않고 색처럼 나란히 놓인다
  [49, [0, 2, 4, 7, 9]], [54, [0, 2, 4, 7, 9]], [48, [0, 2, 4, 6, 8, 10]], [49, [0, 2, 4, 7, 9]],
  [53, [0, 2, 4, 6, 7, 9, 11]], [52, [0, 2, 4, 6, 7, 11]], [45, [0, 2, 3, 7, 9, 10]], [54, [0, 2, 4, 7, 9]],
];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.t = 0; this.evT = {}; this.amb = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(c.destination);
    const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // 잔향 (현장음과 음악이 함께 쓴다)
    const rv = c.createConvolver(), il = c.sampleRate * 3.2, ib = c.createBuffer(2, il, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ib.getChannelData(ch); for (let i = 0; i < il; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / il, 2.8); }
    rv.buffer = ib; const wet = c.createGain(); wet.gain.value = 0.5; rv.connect(wet).connect(this.master);
    this.rev = rv;
    this.fx = c.createGain(); this.fx.gain.value = 1; this.fx.connect(this.master);                       // 현장음 버스
    const fxSend = c.createGain(); fxSend.gain.value = 0.35; this.fx.connect(fxSend).connect(rv);
    const loop = (type, freq, q) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random();
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.fx); s.start(0, Math.random() * 2);
      return { g, f };
    };
    this.L = { wind: loop('lowpass', 360, 0.5), leaf: loop('highpass', 3200, 0.3), lap: loop('bandpass', 900, 0.8), wave: loop('lowpass', 900, 0.4), hiss: loop('highpass', 4200, 0.4), crowd: loop('bandpass', 520, 0.7) };
    this.cur = { wind: 0, leaf: 0, lap: 0, wave: 0, hiss: 0, crowd: 0 };
    // 음악 버스: 맑고 부드럽게 (레코드 잡음·음정 흔들림 없음)
    this.music = c.createGain(); this.music.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.3;
    this.musicIn = c.createGain(); this.musicIn.connect(lp); lp.connect(this.music);
    const mSend = c.createGain(); mSend.gain.value = 0.9; lp.connect(mSend).connect(rv);
    this.music.connect(this.master);
    this.nextPhrase = c.currentTime + 1.2; this.phraseIdx = 0;
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.1); }

  // ---------- 악기 ----------
  _env(t, a, vol, dur, dest) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); g.connect(dest); return g; }
  _osc(type, f, t, dur, dest, v = 1, det = 0) { const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; if (v === 1) o.connect(dest); else { const og = c.createGain(); og.gain.value = v; o.connect(og).connect(dest); } o.start(t); o.stop(t + dur + 0.05); return o; }
  _harp(m, t, vol) {           // 뜯는 현: 빠르게 울리고 길게 사라진다
    const f = hz(m), dur = 3.2 + 60 / Math.max(40, m), g = this._env(t, 0.006, vol, dur, this.musicIn);
    this._osc('triangle', f, t, dur, g, 1); this._osc('sine', f * 2, t, dur * 0.5, g, 0.28); this._osc('sine', f * 3, t, dur * 0.25, g, 0.10);
  }
  _pad(m, t, dur, vol) {       // 멀리 깔리는 현악
    const c = this.ctx, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur * 1.4); g.connect(this.musicIn);
    this._osc('sine', hz(m), t, dur * 1.45, g, 1, -5); this._osc('triangle', hz(m), t, dur * 1.45, g, 0.3, 6);
  }
  _flute(m, t, dur, vol) {     // 숨결이 섞인 플루트
    const c = this.ctx, f = hz(m), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.16); g.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur + 0.25); g.connect(this.musicIn);
    const o = this._osc('sine', f, t, dur + 0.3, g, 1); this._osc('sine', f * 2, t, dur + 0.3, g, 0.12);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + dur * 0.6); vib.connect(vg).connect(o.detune); vib.start(t); vib.stop(t + dur + 0.4);
    const n = c.createBufferSource(); n.buffer = this.noise; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 6; const ng = c.createGain(); ng.gain.value = 0.10;
    n.connect(bf).connect(ng).connect(g); n.start(t, Math.random() * 2); n.stop(t + dur + 0.3);
  }
  _music(night) {
    const c = this.ctx;
    if (this.nextPhrase < c.currentTime - 1) this.nextPhrase = c.currentTime + 0.3;   // 탭이 쉬다 돌아왔을 때 몰아서 울리지 않게
    while (this.nextPhrase < c.currentTime + 0.5) {
      const [root0, sc] = SCALES[this.phraseIdx % SCALES.length], root = root0 - (night > 0.5 ? 5 : 0), t = this.nextPhrase, dur = night > 0.5 ? 12 : 10.5;
      const notes = []; for (let o = 0; o < 3; o++) for (const s of sc) notes.push(root + 12 + o * 12 + s);
      this._pad(root - 12, t, dur, 0.07); this._pad(root - 5, t + 0.4, dur, 0.04); this._pad(root + sc[2], t + 0.8, dur, 0.035);
      // 물결처럼 올라갔다 내려오는 하프 (박자를 조금씩 늦췄다 당겼다)
      let kt = t + 0.3;
      for (let w = 0, waves = 2 + (Math.random() < 0.4 ? 1 : 0); w < waves; w++) {
        const start = (Math.random() * 4) | 0, span = 6 + ((Math.random() * 5) | 0), step = Math.random() < 0.3 ? 2 : 1, gap = (night > 0.5 ? 0.30 : 0.24) + Math.random() * 0.06;
        const up = []; for (let i = 0; i < span; i++) { const k = start + i * step; if (k < notes.length) up.push(notes[k]); }
        const line = up.concat(up.slice(1, -1).reverse().filter((_, i) => i % 2 === 0));
        line.forEach((m, i) => { const x = i / line.length; this._harp(m, kt, (0.028 + 0.022 * Math.sin(x * Math.PI)) * (0.85 + Math.random() * 0.3)); kt += gap * (0.9 + 0.5 * x * x); });
        kt += 0.9 + Math.random() * 1.4;
      }
      // 가끔 플루트가 몇 음 얹힌다
      if (Math.random() < 0.55) {
        let ft = t + 1.5 + Math.random() * 3, k = sc.length + ((Math.random() * sc.length) | 0);
        for (let i = 0, n = 3 + ((Math.random() * 3) | 0); i < n; i++) {
          const d = i === n - 1 ? 2.4 : 0.7 + Math.random() * 0.9;
          this._flute(notes[Math.min(notes.length - 1, k)], ft, d, 0.030);
          ft += d * 0.95; k += [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0]; k = Math.max(sc.length - 1, k);
        }
      }
      this.nextPhrase += Math.max(dur, kt - t - 1); this.phraseIdx++;
    }
  }

  // ---------- 현장음 조각 ----------
  _tone(f0, f1, t, dur, vol, type = 'sine', dest = this.fx) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
  _burst(t, dur, vol, type, freq, q = 1, attack = 0.01) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); s.connect(f).connect(g).connect(this.fx); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05); return f; }
  _bellTone(f, t, vol, dur) { for (const [r, v] of [[0.5, 0.5], [1, 1], [1.19, 0.5], [1.5, 0.4], [2, 0.35], [2.74, 0.2]]) { const g = this._env(t, 0.008, vol * v, dur / Math.sqrt(r), this.fx); this._osc('sine', f * r, t, dur, g); } }
  chirp() {                    // 작은 새: 짧게 지저귄다
    const c = this.ctx, t = c.currentTime + Math.random() * 0.2, n = 2 + (Math.random() * 5) | 0, base = 2400 + Math.random() * 2000, kind = Math.random();
    for (let i = 0; i < n; i++) { const s = t + i * (0.08 + Math.random() * 0.06); if (kind < 0.5) this._tone(base, base * (1.25 + Math.random() * 0.4), s, 0.07, 0.020); else this._tone(base * 1.3, base * 0.85, s, 0.09, 0.018); }
  }
  ev(name) {
    const c = this.ctx, t = c.currentTime + 0.05, R = Math.random;
    switch (name) {
      case 'gull': { const n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const s = t + i * 0.42, f = 1250 + R() * 350; this._tone(f, f * 1.5, s, 0.14, 0.014, 'triangle'); this._tone(f * 1.5, f * 0.8, s + 0.13, 0.26, 0.016, 'triangle'); } break; }
      case 'horn': this._burst(t, 2.8, 0.0, 'lowpass', 200); this._tone(98, 96, t, 2.8, 0.022, 'triangle'); this._tone(147, 145, t, 2.8, 0.016); break;
      case 'creak': this._tone(180 + R() * 60, 140, t, 0.5, 0.008, 'sawtooth'); break;
      case 'frog': { const n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) this._tone(430, 330, t + i * 0.55 + k * 0.045, 0.04, 0.016, 'square'); break; }
      case 'plop': this._tone(520, 1300, t, 0.09, 0.022); this._burst(t, 0.12, 0.012, 'bandpass', 1800, 2); break;
      case 'bee': { const o = this._tone(190, 205, t, 1.6, 0.006, 'sawtooth'); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 7; lg.gain.value = 40; l.connect(lg).connect(o.detune); l.start(t); l.stop(t + 1.7); break; }
      case 'lark': { let s = t; for (let i = 0, n = 10 + (R() * 10 | 0); i < n; i++) { const f = 3000 + R() * 1800; this._tone(f, f * (R() < 0.5 ? 1.3 : 0.8), s, 0.06, 0.012); s += 0.07 + R() * 0.07; } break; }
      case 'crow': for (let i = 0, n = 2 + (R() * 2 | 0); i < n; i++) { this._tone(620, 480, t + i * 0.5, 0.28, 0.010, 'sawtooth'); this._burst(t + i * 0.5, 0.26, 0.008, 'bandpass', 1500, 3); } break;
      case 'magpie': for (let i = 0, n = 4 + (R() * 5 | 0); i < n; i++) this._burst(t + i * 0.085, 0.05, 0.022, 'bandpass', 2600 + R() * 500, 6, 0.004); break;
      case 'bells': for (let i = 0, n = 3 + (R() * 3 | 0); i < n; i++) this._bellTone([196, 220, 262, 294][(R() * 4) | 0], t + i * (1.1 + R() * 0.5), 0.035, 5); break;
      case 'farbell': this._bellTone(330, t, 0.014, 5); this._bellTone(392, t + 1.5, 0.012, 5); break;
      case 'bigben': [330, 262, 294, 196].forEach((f, i) => this._bellTone(f, t + i * 1.25, 0.02, 4.5)); break;
      case 'handbell': for (let i = 0; i < 4; i++) this._bellTone(1175, t + i * 0.3, 0.010, 0.9); break;
      case 'pigeon': for (let i = 0; i < 3; i++) this._tone(330, 290, t + i * 0.42, 0.3, 0.012); break;
      case 'chuff': { let s = t, gap = 0.52; for (let i = 0; i < 10; i++) { this._burst(s, 0.22, 0.055 * (1 - i * 0.04), 'bandpass', 700 + (i % 2) * 180, 0.8, 0.02); s += gap; gap *= 0.95; } break; }
      case 'chuffFar': { let s = t; for (let i = 0; i < 8; i++) { this._burst(s, 0.2, 0.014, 'bandpass', 500, 1, 0.03); s += 0.45; } break; }
      case 'whistle': this._tone(880, 870, t, 1.3, 0.014, 'square'); this._tone(1108, 1098, t, 1.3, 0.010, 'square'); this._burst(t, 1.3, 0.018, 'highpass', 3000, 0.5, 0.05); break;
      case 'oar': this._burst(t, 0.6, 0.030, 'bandpass', 700, 1.2, 0.2).frequency.exponentialRampToValueAtTime(1500, t + 0.5); this._tone(140, 120, t + 0.75, 0.12, 0.012, 'triangle'); break;
      case 'hooves': { let s = t; const vol = 0.012 + R() * 0.012; for (let i = 0, n = 6 + (R() * 8 | 0); i < n; i++) { this._burst(s, 0.05, vol, 'bandpass', 1500, 5, 0.003); this._burst(s + 0.14, 0.05, vol * 0.8, 'bandpass', 1250, 5, 0.003); s += 0.36; } this._burst(t, 3.5, 0.008, 'lowpass', 260, 0.6, 0.6); break; }
    }
  }
  bell() { if (this.ctx) this.ev('bells'); }
  step(surface) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const P = { stone: [1700, 1.5, 0.10, 0.07], wood: [700, 0.8, 0.10, 0.12], grass: [520, 0.8, 0.065, 0.08], sand: [900, 0.5, 0.06, 0.13], snow: [1300, 0.6, 0.085, 0.16] }[surface] || [520, 0.8, 0.065, 0.08];
    this._burst(t, P[3], P[2], 'bandpass', P[0], P[1], surface === 'snow' || surface === 'sand' ? 0.03 : 0.004);
    if (surface === 'snow') this._burst(t + 0.05, 0.1, 0.03, 'highpass', 3500, 0.5, 0.02);   // 눈 밟는 뽀드득
  }
  thud() { if (!this.ctx) return; this._tone(80, 55, this.ctx.currentTime, 0.18, 0.2); }
  pluck() { if (!this.ctx) return; const t = this.ctx.currentTime; this._harp(81, t, 0.06); this._harp(88, t + 0.09, 0.05); }
  update(dt, s) {
    if (!this.ctx) return;
    this.t += dt;
    const ct = this.ctx.currentTime, P = PROFILES[s.amb] || PROFILES.garden, t = this.t;
    if (s.amb !== this.amb) { this.amb = s.amb; this.evT = {}; for (const [n, every] of P.ev) this.evT[n] = t + 1.5 + Math.random() * every * 0.6; }
    // 겹쳐 깔리는 소리들: 장면이 바뀌면 천천히 넘어간다
    const k = Math.min(1, dt * 0.9), mod = { wind: 0.75 + 0.35 * Math.sin(t * 0.23) + 0.2 * Math.sin(t * 0.61), leaf: 0.55 + 0.45 * Math.sin(t * 0.31 + 1) * Math.sin(t * 0.13), lap: 0.6 + 0.4 * Math.sin(t * 1.7) * Math.sin(t * 0.43 + 2), wave: Math.pow(0.5 + 0.5 * Math.sin(t * 0.52), 2.2) * 1.2 + 0.12, hiss: 0.6 + 0.4 * Math.sin(t * 0.37), crowd: 0.7 + 0.3 * Math.sin(t * 0.9) * Math.sin(t * 0.21 + 1) };
    for (const n in this.L) { this.cur[n] += ((P[n] || 0) - this.cur[n]) * k; this.L[n].g.gain.setTargetAtTime(Math.max(0, this.cur[n] * mod[n]), ct, 0.25); }
    this.L.wind.f.frequency.setTargetAtTime(300 + 170 * Math.sin(t * 0.17), ct, 0.5);
    this.L.wave.f.frequency.setTargetAtTime(500 + 1400 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.52), 2), ct, 0.3);   // 밀려올 때 밝아지고 빠질 때 잦아든다
    this.L.crowd.f.frequency.setTargetAtTime(480 + 160 * Math.sin(t * 0.7), ct, 0.4);
    for (const [n, every] of P.ev) if (t > this.evT[n]) { this.ev(n); this.evT[n] = t + every * (0.6 + Math.random() * 0.9); }
    if (P.bird && s.day > 0.4 && Math.random() < dt * P.bird) this.chirp();
    this.music.gain.setTargetAtTime(0.62, ct, 0.6);
    this._music(s.night);
  }
}
