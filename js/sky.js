import * as THREE from 'three';
import { strokeAtlas } from './textures.js';

// 고흐식 소용돌이 하늘 (낮/노을/별밤)
export function makeSky() {
  const stars = [];
  const sd = [[0.35, 0.55, -0.75, 1.3], [-0.25, 0.7, -0.65, 1.0], [0.75, 0.45, -0.45, 1.1], [-0.7, 0.5, -0.5, 0.9], [0.1, 0.8, -0.55, 0.8],
    [0.55, 0.6, 0.55, 1.0], [-0.5, 0.62, 0.6, 1.1], [0.0, 0.45, 0.9, 0.9], [-0.85, 0.35, 0.1, 0.8], [0.9, 0.3, 0.1, 0.9], [0.25, 0.92, 0.2, 0.7], [-0.3, 0.88, -0.2, 0.8],
    [0.62, 0.25, -0.75, 0.7], [-0.55, 0.28, -0.8, 0.75]];
  for (const s of sd) stars.push(new THREE.Vector4(...new THREE.Vector3(s[0], s[1], s[2]).normalize().toArray(), s[3]));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uNight: { value: 0 }, uDusk: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0.6, 0.55, -0.6).normalize() },
      uHorizon: { value: new THREE.Color() }, uStars: { value: stars },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime, uNight, uDusk; uniform vec3 uSun, uMoon, uHorizon; uniform vec4 uStars[14];
      varying vec3 vDir;
      float hash3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*noise3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
      vec3 rotA(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a)); }
      vec3 sw(vec3 d, vec3 c, float s, float w){ float an=acos(clamp(dot(d,c),-1.0,1.0)); return rotA(d,c,s*exp(-an*an/(w*w))); }
      float pattern(vec3 d, float ph){
        vec3 q=d;
        vec3 pq=vec3(q.x*2.2,q.y*5.5,q.z*2.2);
        return fbm(pq*1.4);
      }
      vec3 pal(float f, vec3 a, vec3 b, vec3 c, vec3 d){ f=clamp(f,0.0,1.0); return f<0.33? mix(a,b,f/0.33) : f<0.66 ? mix(b,c,(f-0.33)/0.33) : mix(c,d,(f-0.66)/0.34); }
      void main(){
        vec3 d=normalize(vDir);
        float el=d.y;
        // 흐르는 소용돌이 (flow-map 2위상)
        float T=uTime*0.05; float p1=fract(T), p2=fract(T+0.5);
        float w1=1.0-abs(2.0*p1-1.0);
        float f=mix(pattern(d,p2*1.5), pattern(d,p1*1.5), w1);
        float bands=f*11.0+el*5.0;
        float bf=fract(bands);
        float edge=smoothstep(0.0,0.12,bf)*smoothstep(1.0,0.82,bf);
        float dash=noise3(d*vec3(22.0,70.0,22.0)+f*10.0);
        float tone=f+ (dash-0.5)*0.25 + el*0.25;
        // 낮
        vec3 day=pal(tone, vec3(0.50,0.68,0.90), vec3(0.66,0.80,0.94), vec3(0.86,0.90,0.96), vec3(0.99,0.96,0.90));
        // 노을 (노랑·초록·주황)
        vec3 dusk=pal(tone, vec3(0.52,0.56,0.78), vec3(0.78,0.70,0.80), vec3(0.98,0.80,0.62), vec3(0.99,0.62,0.42));
        dusk=mix(dusk, vec3(0.92,0.86,0.45), smoothstep(0.35,0.0,el)*0.6);
        // 밤 (울트라마린 + 연노랑 붓터치)
        vec3 night=pal(tone, vec3(0.04,0.07,0.28), vec3(0.10,0.22,0.58), vec3(0.32,0.52,0.86), vec3(0.75,0.82,0.62));
        vec3 col=mix(day,dusk,uDusk);
        col=mix(col,night,uNight);
        col*=0.94+0.07*edge;
        col=mix(col, col*1.18+0.03, smoothstep(0.62,0.8,dash)*0.6);   // 굵은 붓 터치가 드문드문 밝게
        // 해
        float sa=acos(clamp(dot(d,uSun),-1.0,1.0));
        float sunVis=(1.0-uNight);
        float rings=(0.5+0.5*cos(sa*90.0 - uTime*0.8))*smoothstep(0.45,0.05,sa);
        col=mix(col, mix(vec3(1.0,0.92,0.55),vec3(1.0,0.7,0.3),uDusk), rings*0.35*sunVis);
        col=mix(col, vec3(1.0,0.95,0.6), smoothstep(0.085,0.06,sa)*sunVis);
        // 달 (초승달 + 후광)
        float ma=acos(clamp(dot(d,uMoon),-1.0,1.0));
        float mr=(0.5+0.5*cos(ma*75.0))*smoothstep(0.32,0.06,ma);
        col=mix(col, vec3(1.0,0.82,0.35), mr*0.45*uNight);
        float disk=smoothstep(0.07,0.062,ma);
        vec3 mo=normalize(uMoon+vec3(0.035,0.025,0.0));
        float cut=smoothstep(0.066,0.058,acos(clamp(dot(d,mo),-1.0,1.0)));
        col=mix(col, vec3(1.0,0.85,0.3), disk*(1.0-cut)*uNight);
        col=mix(col, vec3(0.98,0.72,0.25), disk*cut*uNight*0.5);
        // 별
        for(int i=0;i<14;i++){
          vec3 s=uStars[i].xyz; float sz=uStars[i].w;
          float a=acos(clamp(dot(d,s),-1.0,1.0)) + (noise3(d*60.0)-0.5)*0.004;
          float core=smoothstep(0.016*sz,0.004*sz,a);
          float ring=(0.5+0.5*cos(a*260.0/sz - uTime*0.6))*smoothstep(0.075*sz,0.01,a);
          float tw=0.8+0.2*sin(uTime*2.0+float(i)*1.7);
          col=mix(col, vec3(0.95,0.95,0.55), ring*0.5*uNight*tw);
          col=mix(col, vec3(1.0,1.0,0.85), core*uNight);
        }
        // 작은 별 점
        float sp=step(0.9975, hash3(floor(d*150.0)))*uNight*smoothstep(0.0,0.2,el);
        col=mix(col, vec3(1.0,0.97,0.75), sp*0.0);
        // 지평선
        col=mix(uHorizon, col, smoothstep(-0.02,0.16,el));
        gl_FragColor=vec4(pow(col,vec3(2.2)),1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  return { mesh, mat };
}

// ---------- 하늘 붓자국: 돔 위를 소용돌이 따라 흐르는 실제 물감 조각 ----------
export function makeSkyStrokes(U, count = 13000, big = 1) {
  const { alpha, normal } = strokeAtlas();
  const dir = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const y = -0.04 + Math.random() * 1.04, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    dir.set([x, y, z], i * 3);
    // 가까운 붓자국끼리 밝기가 비슷하도록 (구름 덩어리처럼) + 약간의 흩어짐
    let tone = 0.5 + 0.22 * Math.sin(x * 5.0 + y * 3.0 + 1.0) + 0.18 * Math.sin(z * 7.0 - y * 4.0) + 0.12 * Math.sin(x * 11.0 + z * 9.0) + (Math.random() - 0.5) * 0.32;
    seed.set([Math.min(1, Math.max(0, tone)), Math.random(), (Math.random() * 4) | 0, Math.random()], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: U.uTime, uNight: U.uNight, uDusk: U.uDusk, uSun: U.uSun, uMoon: U.uMoon, uHorizon: U.uHorizon, uStars: U.uStars, tAlpha: { value: alpha }, tNormal: { value: normal }, uBig: { value: big } },
    vertexShader: `
      uniform float uBig;
      attribute vec3 aDir; attribute vec4 aSeed;
      uniform float uTime, uNight; uniform vec3 uSun, uMoon; uniform vec4 uStars[14];
      varying vec2 vUv; varying float vTone, vHalo, vRing, vEl, vSeed; varying vec3 vHaloCol;
      vec3 rotA(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a)); }
      vec3 sw(vec3 d, vec3 c, float s, float w){ float an=acos(clamp(dot(d,c),-1.0,1.0)); return rotA(d,c,s*exp(-an*an/(w*w))); }
      // 시간 t에서의 붓자국 위치: 소용돌이 중심들 둘레를 돌고, 전체가 천천히 옆으로 흐른다
      vec3 flow(vec3 d, float t){
        return rotA(d, vec3(0.0,1.0,0.0), t*0.006*(0.4+d.y));
      }
      void halo(vec3 p, vec3 c, float R, float core, vec3 colr, float k, inout vec3 T, inout float sc){
        float a=acos(clamp(dot(p,c),-1.0,1.0));
        if(a<R){
          float w=smoothstep(R,R*0.55,a)*k;
          vec3 Tc=normalize(cross(c,p));
          T=normalize(mix(T,Tc,w));
          if(w>vHalo){ vHalo=w; vRing=a/R; vHaloCol=colr; }
        }
      }
      void main(){
        float t=uTime+aSeed.w*3.0;
        vec3 p0=flow(aDir,t), p1=flow(aDir,t+3.0);
        vec3 T=p1-p0; T=length(T)>1e-5?normalize(T):normalize(cross(vec3(0.0,1.0,0.0),p0));
        T=normalize(T+cross(p0,T)*(aSeed.w-0.5)*1.2);   // 붓 터치 방향을 제각각 조금씩 틀어 준다
        float sc=1.0; vHalo=0.0; vRing=0.0; vHaloCol=vec3(1.0);
        for(int i=0;i<14;i++) halo(p0, uStars[i].xyz, 0.125*uStars[i].w, 0.014*uStars[i].w, vec3(0.98,0.95,0.55), uNight, T, sc);
        halo(p0, uMoon, 0.30, 0.072, vec3(1.0,0.80,0.32), uNight, T, sc);
        halo(p0, uSun, 0.42, 0.085, vec3(1.0,0.90,0.50), 1.0-uNight, T, sc);
        T=normalize(T-p0*dot(T,p0));
        vec3 B=cross(p0,T);
        float len=0.05*(0.65+0.7*aSeed.y)*uBig, wid=0.026*(0.8+0.5*aSeed.y)*uBig;
        sc*=smoothstep(-0.05,0.04,p0.y);
        float R=455.0+30.0*aSeed.w;
        vec3 wp=cameraPosition+(p0+(T*position.x*len+B*position.y*wid)*sc)*R;
        vUv=vec2((uv.x+aSeed.z)*0.25, uv.y); vTone=aSeed.x; vEl=p0.y; vSeed=aSeed.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tAlpha, tNormal; uniform float uNight, uDusk; uniform vec3 uHorizon;
      varying vec2 vUv; varying float vTone, vHalo, vRing, vEl, vSeed; varying vec3 vHaloCol;
      vec3 pal(float f, vec3 a, vec3 b, vec3 c, vec3 d){ f=clamp(f,0.0,1.0); return f<0.33? mix(a,b,f/0.33) : f<0.66 ? mix(b,c,(f-0.33)/0.33) : mix(c,d,(f-0.66)/0.34); }
      void main(){
        float h=texture2D(tAlpha,vUv).g;
        if(h<0.4) discard;
        float tone=vTone+vEl*0.22;
        vec3 day=pal(tone, vec3(0.50,0.68,0.90), vec3(0.66,0.80,0.94), vec3(0.86,0.90,0.96), vec3(0.99,0.96,0.90));
        vec3 dusk=pal(tone, vec3(0.52,0.56,0.78), vec3(0.78,0.70,0.80), vec3(0.98,0.80,0.62), vec3(0.99,0.62,0.42));
        dusk=mix(dusk, vec3(0.93,0.86,0.45), smoothstep(0.35,0.0,vEl)*0.6);
        vec3 night=pal(tone, vec3(0.03,0.06,0.27), vec3(0.09,0.20,0.56), vec3(0.28,0.48,0.84), vec3(0.74,0.83,0.66));
        vec3 col=mix(mix(day,dusk,uDusk),night,uNight);
        // 별·달·해 둘레: 노란 동심원 후광
        float ring=0.5+0.5*cos(vRing*26.0);
        vec3 hc=mix(vHaloCol, vec3(1.0,1.0,0.86), max(ring*0.5, smoothstep(0.3,0.05,vRing)));
        hc=mix(hc, col, smoothstep(0.55,1.0,vRing)*0.7);
        col=mix(col,hc,clamp(vHalo*1.15,0.0,1.0));
        // 물감 두께에 걸리는 빛
        vec3 n=texture2D(tNormal,vUv).xyz*2.0-1.0;
        float br=smoothstep(0.38,0.95,h);
        col*=0.60+0.50*br+0.30*dot(n.xy,vec2(0.55,0.75));
        col*=0.93+0.14*vSeed;
        col=mix(uHorizon,col,smoothstep(-0.02,0.14,vEl));
        gl_FragColor=vec4(pow(max(col,0.0),vec3(2.2)),1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -0.5;
  return mesh;
}
