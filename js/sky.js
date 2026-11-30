import * as THREE from 'three';
import { strokeAtlas } from './textures.js';

// 모네의 하늘: 소용돌이도 동심원도 없다. 색이 부드럽게 번지고, 구름은 흰빛과 연보라 그늘로 흩어지며,
// 해는 안개 속에 번진 둥근 빛이다. 그 위에 짧은 색점이 얹혀 붓으로 찍은 결만 살짝 남는다.
const SKY_GLSL = `
  uniform float uTime, uNight, uDusk; uniform vec3 uSun, uMoon, uHorizon;
  float hash3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*noise3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
  float cloudN(vec3 d){ return fbm(vec3(d.x*2.6+uTime*0.004, d.y*7.0, d.z*2.6)*1.25); }
  // disc: 해·달의 둥근 원반까지 그릴지 (색점은 원반을 그리지 않고 비켜 준다)
  vec3 skyCol(vec3 d, float n, float disc){
    float el=max(d.y,0.0), t=pow(1.0-el,2.4);
    vec3 z=mix(mix(vec3(0.48,0.67,0.90),vec3(0.50,0.50,0.76),uDusk),vec3(0.07,0.10,0.28),uNight);
    vec3 h=mix(mix(vec3(0.90,0.92,0.92),vec3(1.0,0.72,0.44),uDusk),vec3(0.26,0.30,0.50),uNight);
    vec3 col=mix(z,h,t);
    // 석양: 해 쪽 하늘이 주황·노랑으로 타오르고, 위로 갈수록 분홍을 거쳐 보랏빛 푸름으로 식는다
    float side=0.5+0.5*dot(normalize(d.xz+vec2(1e-4)), normalize(uSun.xz+vec2(1e-4)));
    float low=exp(-el*el/0.07), mid=exp(-pow(el-0.30,2.0)/0.03);
    col=mix(col, vec3(1.0,0.58,0.26), uDusk*low*(0.25+0.6*side*side)*(1.0-uNight*0.5));
    col=mix(col, vec3(0.96,0.56,0.58), uDusk*mid*0.30*(0.4+0.6*side));
    vec3 lit=mix(mix(vec3(1.0,0.98,0.94),vec3(1.0,0.70,0.46),uDusk),vec3(0.36,0.40,0.60),uNight);
    vec3 shd=mix(mix(vec3(0.76,0.78,0.91),vec3(0.64,0.46,0.66),uDusk),vec3(0.15,0.17,0.36),uNight);
    float c=smoothstep(0.40,0.70,n)*(0.35+0.65*smoothstep(0.0,0.25,el));
    col=mix(col, mix(shd,lit,smoothstep(0.50,0.80,n)), c*0.78);
    float sv=1.0-uNight, sa=acos(clamp(dot(d,uSun),-1.0,1.0));
    vec3 sc=mix(vec3(1.0,0.95,0.80),vec3(1.0,0.56,0.30),uDusk);
    col+=sc*exp(-sa*sa/0.11)*0.20*sv; col=mix(col, vec3(1.0,0.80,0.38), uDusk*exp(-sa*sa/0.30)*0.50*sv);
    col=mix(col, sc, exp(-sa*sa/0.014)*0.55*sv);
    col=mix(col, mix(vec3(1.0,0.97,0.88),vec3(1.0,0.40,0.16),clamp(uDusk*2.4,0.0,1.0)), smoothstep(0.052,0.040,sa)*sv*disc);
    float ma=acos(clamp(dot(d,uMoon),-1.0,1.0));
    col+=vec3(0.85,0.85,0.70)*exp(-ma*ma/0.03)*0.22*uNight;
    col=mix(col, vec3(1.0,0.96,0.80), smoothstep(0.050,0.040,ma)*uNight*disc);
    return mix(uHorizon, col, smoothstep(-0.02,0.16,d.y));
  }`;

export function makeSky() {
  const stars = []; for (let i = 0; i < 14; i++) stars.push(new THREE.Vector4(0, 1, 0, 1));   // (공용 코드가 참조하는 자리만 남김)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uNight: { value: 0 }, uDusk: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0.6, 0.55, -0.6).normalize() },
      uHorizon: { value: new THREE.Color() }, uStars: { value: stars },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: SKY_GLSL + `
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec3 col=skyCol(d, cloudN(d), 1.0);
        gl_FragColor=vec4(pow(col,vec3(2.2)),1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  return { mesh, mat };
}

// ---------- 하늘 색점: 하늘 색 그대로를 조금씩 다른 빛깔로 찍어 붓결만 남긴다 ----------
export function makeSkyStrokes(U, count = 13000, big = 1) {
  const { alpha } = strokeAtlas();
  const dir = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const y = -0.04 + Math.random() * 1.04, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
    dir.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    seed.set([Math.random(), Math.random(), (Math.random() * 4) | 0, Math.random()], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: U.uTime, uNight: U.uNight, uDusk: U.uDusk, uSun: U.uSun, uMoon: U.uMoon, uHorizon: U.uHorizon, tAlpha: { value: alpha }, uBig: { value: big } },
    vertexShader: SKY_GLSL + `
      uniform float uBig;
      attribute vec3 aDir; attribute vec4 aSeed;
      varying vec2 vUv; varying vec3 vCol;
      vec3 rotA(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a)); }
      void main(){
        vec3 p0=rotA(aDir, vec3(0.0,1.0,0.0), uTime*0.0015*(0.4+aDir.y));          // 아주 천천히 흐른다
        vec3 T=normalize(cross(vec3(0.0,1.0,0.0),p0)+vec3(1e-4,0.0,0.0));
        T=normalize(rotA(T,p0,(aSeed.w-0.5)*1.5));                                  // 대체로 가로, 제각각 기울어진 색점
        vec3 B=cross(p0,T);
        float len=0.046*(0.7+0.6*aSeed.y)*uBig, wid=0.034*(0.75+0.5*aSeed.x)*uBig;
        float sa=acos(clamp(dot(p0,uSun),-1.0,1.0)), ma=acos(clamp(dot(p0,uMoon),-1.0,1.0));
        float sc=smoothstep(-0.05,0.04,p0.y)*smoothstep(0.05,0.10,mix(sa,ma,uNight));   // 해·달 원반은 비워 둔다
        vec3 col=skyCol(p0, cloudN(p0)+(aSeed.x-0.5)*0.10, 0.0);
        col*=0.955+0.09*aSeed.y;
        // 섞지 않고 나란히 찍은 색: 분홍·연보라·연노랑 점이 드문드문
        vec3 fl=aSeed.w<0.34?vec3(1.0,0.80,0.84):aSeed.w<0.67?vec3(0.74,0.74,0.94):vec3(1.0,0.94,0.72);
        col=mix(col, mix(fl, fl*0.45, uNight), step(0.80,aSeed.x)*0.20);
        vCol=col;
        vec3 wp=cameraPosition+(p0+(T*position.x*len+B*position.y*wid)*sc)*(455.0+30.0*aSeed.w);
        vUv=vec2((uv.x+aSeed.z)*0.25, uv.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tAlpha; varying vec2 vUv; varying vec3 vCol;
      void main(){
        float h=texture2D(tAlpha,vUv).g;
        if(h<0.4) discard;
        gl_FragColor=vec4(pow(max(vCol*(0.97+0.05*h),0.0),vec3(2.2)),1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -0.5;
  return mesh;
}
