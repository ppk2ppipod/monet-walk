import * as THREE from 'three';

// 화면 전체를 고흐 유화처럼.
// 붓결은 "화면"이 아니라 3D 표면(월드 좌표)에 붙어 있다 → 카메라가 움직여도 막처럼 떠 보이지 않는다.
// 시간에 따라 떨리는 효과, 화면 고정 캔버스 무늬는 쓰지 않는다.
export function makePost(opt = {}) {
  const mat = new THREE.ShaderMaterial({
    defines: opt.lite ? { LITE: 1 } : {},
    depthTest: false, depthWrite: false,
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 900 }, uNight: { value: 0 }, uStroke: { value: 7 }, uKuwa: { value: 1.3 },
      uCanvas: { value: 1 }, uPr: { value: 1 }, tOld: { value: null }, uPaint: { value: 1 }, uPaintMode: { value: 0 }, uPaintSeed: { value: 0 }, uScan: { value: 0 },
      uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
    fragmentShader: `
      uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform float uTime,uNear,uFar,uNight,uStroke,uKuwa;
      uniform mat4 uInvProj, uCamW; uniform vec3 uCamPos; uniform float uCanvas, uPr, uScan;
      float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      varying vec2 vUv;
      float h3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      uniform sampler2D tOld; uniform float uPaint;
      // 그림 전환: 이전 그림 위에 새 그림을 굵은 붓으로 한 줄씩 칠해 나간다 (1 = 새 그림이 다 칠해짐)
      uniform float uPaintMode, uPaintSeed;
      // 그림 전환 (모두 붓으로 덧칠하는 방식, 매번 무작위로 하나)
      float paintMask(vec2 uv){
        if(uPaint>=1.0) return 1.0;
        float asp=uRes.x/uRes.y, sd=uPaintSeed;
        vec2 p=vec2(uv.x*asp, 1.0-uv.y);
        if(uPaintMode<0.5){
          // 0) 굵은 붓으로 한 줄씩, 좌우 번갈아
          float a=mix(-0.3,0.3,fract(sd*7.3)); vec2 q=vec2(p.x*cos(a)+p.y*sin(a), -p.x*sin(a)+p.y*cos(a));
          float rows=4.0+floor(fract(sd*3.1)*3.0);
          float ry=(q.y+0.35)*rows+sin(q.x*3.3+sd*9.0)*0.16+vn2(vec2(q.x*2.0,q.y*7.0)+sd)*0.3;
          float row=floor(ry);
          float x=clamp((q.x+0.3)/(asp+0.6),0.0,1.0);
          if(mod(row,2.0)>0.5) x=1.0-x;
          float start=(row+1.0)/(rows*1.6+3.0)*0.9+h2(vec2(row,3.7+sd))*0.05;
          float rag=vn2(vec2(q.x*2.2,ry*46.0))*0.16+vn2(vec2(q.x*8.0,ry*17.0))*0.06;
          return step(x+rag,(uPaint*1.75-start)*1.5);
        } else if(uPaintMode<1.5){
          // 1) 소용돌이: 한 점에서 나선으로 감아 나가며 칠한다
          vec2 c=vec2(asp*mix(0.3,0.7,fract(sd*5.7)), mix(0.35,0.65,fract(sd*9.1)));
          vec2 dd=p-c; float r=length(dd), an=atan(dd.y,dd.x)/6.2832+0.5;
          float turns=r*2.6+an; float arm=floor(turns), fa=fract(turns);
          float s=(arm+fa)/ (2.6*1.3+1.0);
          float rag=vn2(vec2(turns*30.0, r*3.0)+sd)*0.07+vn2(vec2(an*40.0,r*20.0))*0.03;
          return step(s+rag, uPaint*1.25);
        } else if(uPaintMode<2.5){
          // 2) 점점이 찍는 터치: 물감 덩이가 여기저기 찍히며 번져 화면을 메운다
          float m=0.0;
          for(int L=0;L<2;L++){
            float sc=L==0?5.0:8.0; vec2 g=p*sc+float(L)*3.7+sd; vec2 gi=floor(g), gf=fract(g);
            for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
              vec2 o=vec2(float(i),float(j)); vec2 id=gi+o;
              vec2 ctr=o+vec2(h2(id),h2(id+7.7))-gf;
              float st=h2(id+13.1)*0.62;
              float an=atan(ctr.y,ctr.x);
              float rad=(uPaint-st)*2.6*(1.0+0.25*sin(an*5.0+h2(id)*6.0)+0.35*vn2(vec2(an*3.0,h2(id)*9.0)+gf*4.0));
              m=max(m, step(length(ctr), rad));
            }
          }
          return m;
        } else if(uPaintMode<3.5){
          // 3) 위에서 아래로 긋는 세로 붓질 (줄마다 속도가 다르다)
          float cols=11.0+floor(fract(sd*4.3)*8.0);
          float cx=p.x/asp*cols+vn2(vec2(p.y*3.0,sd))*0.5; float col=floor(cx);
          float st=h2(vec2(col,sd+1.3))*0.5, sp=0.9+h2(vec2(col,sd+5.1))*0.9;
          float rag=vn2(vec2(cx*40.0,p.y*2.5))*0.14+vn2(vec2(cx*13.0,p.y*9.0))*0.05;
          return step(p.y+rag, (uPaint*1.55-st)*sp*1.5);
        }
        // 4) 엇갈린 대각선: 한쪽 대각선 붓질이 먼저 지나가고, 반대쪽이 남은 자리를 메운다
        float a=0.75; vec2 qa=vec2(p.x*cos(a)+p.y*sin(a), -p.x*sin(a)+p.y*cos(a)), qb=vec2(p.x*cos(-a)+p.y*sin(-a), -p.x*sin(-a)+p.y*cos(-a));
        float ba=floor(qa.y*7.0+vn2(qa*vec2(2.5,6.0)+sd)*1.1+sin(qa.x*4.0)*0.2), bb=floor(qb.y*7.0+vn2(qb*vec2(2.5,6.0)+sd+4.0)*1.1+sin(qb.x*4.0)*0.2);
        float ra=vn2(vec2(qa.x*2.5,qa.y*70.0))*0.2+vn2(vec2(qa.x*9.0,qa.y*25.0))*0.07, rb2=vn2(vec2(qb.x*2.5,qb.y*70.0))*0.2+vn2(vec2(qb.x*9.0,qb.y*25.0))*0.07;
        float xa=clamp((qa.x+0.2)/(asp+0.9),0.0,1.0), xb=clamp((qb.x+0.9)/(asp+1.1),0.0,1.0);
        float ma=step(0.42,h2(vec2(ba,sd)))*step(xa+ra,(uPaint*2.3-h2(vec2(ba,sd+2.0))*0.35)*1.2);
        float mb=step(xb+rb2,((uPaint-0.42)*2.4-h2(vec2(bb,sd+6.0))*0.3)*1.2);
        return max(ma,mb);
      }
      vec3 S(vec2 uv){ vec3 c=texture2D(tColor,uv).rgb; if(uPaint<1.0) c=mix(texture2D(tOld,uv).rgb, c, paintMask(uv)); return pow(aces(c*1.05), vec3(1.0/2.2)); }
      float lum(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
      float lin(vec2 uv){ float d=texture2D(tDepth,uv).x; float z=d*2.0-1.0; return (2.0*uNear*uFar)/(uFar+uNear-z*(uFar-uNear)); }
      const int R=3;
      vec3 kuwahara(vec2 uv, vec2 st){
        vec3 m0=vec3(0),m1=vec3(0),m2=vec3(0),m3=vec3(0),s0=vec3(0),s1=vec3(0),s2=vec3(0),s3=vec3(0);
        for(int j=0;j<=R;j++) for(int i=0;i<=R;i++){
          vec2 o=vec2(float(i),float(j))*st; vec3 c;
          c=S(uv+vec2(-o.x,-o.y)); m0+=c; s0+=c*c;
          c=S(uv+vec2( o.x,-o.y)); m1+=c; s1+=c*c;
          c=S(uv+vec2( o.x, o.y)); m2+=c; s2+=c*c;
          c=S(uv+vec2(-o.x, o.y)); m3+=c; s3+=c*c;
        }
        float n=float((R+1)*(R+1));
        m0/=n; m1/=n; m2/=n; m3/=n;
        vec3 v0=abs(s0/n-m0*m0), v1=abs(s1/n-m1*m1), v2=abs(s2/n-m2*m2), v3=abs(s3/n-m3*m3);
        float w0=1.0/(1e-5+pow(v0.r+v0.g+v0.b,2.0)), w1=1.0/(1e-5+pow(v1.r+v1.g+v1.b,2.0));
        float w2=1.0/(1e-5+pow(v2.r+v2.g+v2.b,2.0)), w3=1.0/(1e-5+pow(v3.r+v3.g+v3.b,2.0));
        return (m0*w0+m1*w1+m2*w2+m3*w3)/(w0+w1+w2+w3);
      }
      // 월드에 고정된 붓결: 정해진 몇 방향으로 길쭉한 3D 노이즈를 섞는다 (위치에 따라 좌표를 회전시키지 않음 → 동심원 무늬 없음)
      float an(vec3 p, vec3 st){ vec3 q=p*st; return n3(q)*0.8+n3(q*1.9+3.1)*0.2; }
      float strokeN(vec3 P, float s, vec3 N){
        vec3 p=P/s;
        float w=smoothstep(0.35,0.65,n3(P*0.05+11.0));
        float g=mix(an(p,vec3(0.28,0.7,1.0)), an(p+7.3,vec3(1.0,0.7,0.28)), w);          // 바닥: 두 방향의 붓결이 번갈아
        float v=mix(an(p,vec3(1.0,0.28,1.0)), an(p+3.1,vec3(0.28,1.0,0.28)), w*0.6);     // 벽: 세로 붓결 위주
        return mix(v,g,smoothstep(0.45,0.8,abs(N.y)));
      }
      void main(){
        // 붓자국은 이제 3D 세계에 실제로 붙어 있다. 여기서는 색 보정과 옅은 윤곽선만.
        vec2 px=1.0/uRes; vec2 uv=vUv;
        // 픽셀의 세계 위치 (물감 얼룩을 세계에 고정하는 데 쓴다. 윤곽은 흔들지 않는다)
        float d0=texture2D(tDepth,uv).x;
        vec4 v0=uInvProj*vec4(uv*2.0-1.0, d0*2.0-1.0, 1.0); v0/=v0.w;
        vec3 wp=(uCamW*v0).xyz; float dist=-v0.z;
        float kr=clamp(uCanvas,0.0,1.5);
        float blot=0.5;
        if(dist<420.0){
          blot=n3(wp*0.9)*0.6+n3(wp*3.1+9.0)*0.4;                 // 물감이 고르지 않게 발린 얼룩
        }
        vec3 col=S(uv);
        col*=1.0+(blot-0.5)*0.14*kr;
        // 너무 날카로운 경계를 살짝 풀어 준다 (물감이 번진 정도)
        float k=clamp(uCanvas,0.0,1.5);
        vec2 o=px*1.2*uPr;
        #ifndef LITE
        vec3 soft=(S(uv+o)+S(uv-o)+S(uv+vec2(o.x,-o.y))+S(uv+vec2(-o.x,o.y)))*0.25;
        col=mix(col,soft,0.35);
        #endif
        // 모네: 윤곽선은 없다. 멀수록 푸르스름한 공기에 잠기고, 밝은 빛이 번져 형태의 가장자리가 녹는다.
        float dC=lin(uv);
        vec3 hz=mix(vec3(0.82,0.84,0.93),vec3(0.20,0.22,0.40),uNight);
        col=mix(col,hz,0.26*smoothstep(14.0,160.0,dC)*step(dC,420.0));
        #ifndef LITE
        vec3 gl=vec3(0.0), av=vec3(0.0);
        for(int i=0;i<8;i++){ float a=float(i)*0.7854+0.3; vec2 q=vec2(cos(a),sin(a))*px*uPr; vec3 s1=S(uv+q*7.0), s2=S(uv+q*18.0); gl+=s1*s1+s2*s2; av+=s1; }
        gl/=16.0; av/=8.0;
        col=mix(col,av,0.06);
        col=1.0-(1.0-col)*(1.0-gl*0.20);
        #endif
        float L=lum(col);
        col=mix(vec3(L),col,1.18-0.12*k);
        col+=vec3(0.045,0.03,-0.03)*smoothstep(0.5,1.0,L);
        col+=vec3(0.025,0.0,0.085)*(1.0-smoothstep(0.0,0.5,L));
        // ---- 캔버스 재질 (완전히 고정: 시간에 따라 변하지 않는다) ----
        vec2 fc=vUv*uRes/uPr;                       // 화면 픽셀 기준 → 해상도가 달라도 같은 굵기
        float irr=vn2(fc*0.045)*1.6;                 // 실 굵기의 불규칙함
        float tx=sin((fc.x+irr)*1.95), ty=sin((fc.y+irr*0.7)*1.95);
        float weave=tx*ty;                           // 씨실·날실이 엇갈리는 올
        float thread=0.5*(abs(tx)+abs(ty))-0.64;     // 실의 볼록함
        float grain=h2(floor(fc*1.0))-0.5;           // 물감·천의 미세한 입자
        float tex=weave*0.55+thread*0.5+grain*0.35;
        col*=1.0+tex*0.07*k;
        col+=tex*0.012*k;
        // ---- 그런지: 오래된 그림 표면의 얼룩 · 누렇게 뜬 자리 · 물감 갈라짐 · 티끌 (모두 고정) ----
        float stain=vn2(fc*0.006+3.0)*0.6+vn2(fc*0.021+7.0)*0.4;
        col*=1.0-smoothstep(0.48,0.82,stain)*0.03*k;
        col=mix(col, col*vec3(1.06,0.98,0.82), smoothstep(0.35,0.75,vn2(fc*0.0045+13.0))*0.0);
        #ifndef LITE
        vec2 cp=fc*0.075+vec2(vn2(fc*0.02),vn2(fc*0.02+9.0))*1.2; vec2 ci=floor(cp), cf=fract(cp); float d1=9.0, d2=9.0;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=vec2(h2(ci+g),h2(ci+g+17.3)); float dd=length(g+o-cf); if(dd<d1){ d2=d1; d1=dd; } else if(dd<d2) d2=dd; }
        float crack=1.0-smoothstep(0.0,0.035,d2-d1);
        float cmask=smoothstep(0.55,0.8,vn2(fc*0.006+21.0));
        col*=1.0-crack*cmask*0.0;
        #endif
        col*=1.0-step(0.9968,h2(floor(fc*0.5)))*0.0;                       // 티끌
        float edgeWear=smoothstep(0.34,0.5,max(abs(vUv.x-0.5),abs(vUv.y-0.5))+vn2(fc*0.02)*0.05);
        col=mix(col, col*vec3(0.8,0.75,0.64), edgeWear*0.0);              // 가장자리 닳음
        // ---- 스캔라인 (N 키, 선택) ----
        col*=1.0-uScan*(0.16*(0.5+0.5*sin(fc.y*2.094))+0.03*sin(fc.y*0.05));
        // ---- 오래된 유화의 색감: 검정이 살짝 뜨고, 누런 바니시가 얹힌다 ----
        col=col*(0.94-0.06*k)+0.05+0.03*k;
        col*=vec3(1.0,0.995,0.98);
        vec2 vv=vUv-0.5; col*=1.0-dot(vv,vv)*0.16;
        gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return { scene, cam, mat };
}
