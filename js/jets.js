// Three fighter jets break the sound barrier right over the ridge. Aircraft taken from the game Sandur.
import { clampValue, smoothStep, lerpValue, curve, waveNoise } from './summit.js';
import { vapor } from './vapor.js';

/* surroundings reflected by the skin: the real landscape, rendered once on the six faces of a cube */
export function environment(R) {
  const { THREE, U, renderer, scene, camera, lightweight } = R.O,
    n = lightweight ? 128 : 256,
    c = new THREE.WebGLCubeRenderTarget(n, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
  const F = [
      [
        [0, 0, -1],
        [0, -1, 0],
        [1, 0, 0],
      ],
      [
        [0, 0, 1],
        [0, -1, 0],
        [-1, 0, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ],
      [
        [1, 0, 0],
        [0, -1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, -1, 0],
        [0, 0, -1],
      ],
    ],
    eye = R.REFERENCE_EYE.toArray(),
    g = U.uL.value.clone(),
    V = U.uV.value.clone(),
    O = U.uEye.value.clone(),
    savedViewMode = U.uFreeView.value,
    col = new THREE.Color(),
    al = renderer.getClearAlpha(),
    visibility = scene.children.map((o) => o.visible);
  renderer.getClearColor(col);
  scene.children.forEach((o) => {
    o.visible = o.renderOrder <= -8.5 && o !== R.mist;
  });
  R.O.rear.visible = true;
  U.uFreeView.value = 1;
  U.uL.value.set(1, 0, 1, g.w);
  U.uEye.value.set(...eye);
  renderer.setClearColor(new THREE.Color(0.34, 0.36, 0.4), 1);
  F.forEach(([r, u, f], i) => {
    const d = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    U.uV.value.set(...r, d(r), ...u, d(u), -f[0], -f[1], -f[2], -d(f), 0, 0, 0, 1);
    renderer.setRenderTarget(c, i);
    renderer.clear();
    renderer.render(scene, camera);
  });
  renderer.setRenderTarget(null);
  renderer.setClearColor(col, al);
  U.uL.value.copy(g);
  U.uV.value.copy(V);
  U.uEye.value.copy(O);
  U.uFreeView.value = savedViewMode;
  scene.children.forEach((o, i) => {
    o.visible = visibility[i];
  });
  return c.texture;
}

export async function fighterJets(R) {
  const {
      THREE,
      U,
      renderer,
      camera,
      lightweight,
      mat,
      addMesh,
      image,
      loadJSON,
      decodeBytes,
      u16,
      LIGHTING,
      axes,
      sunView,
      shadowMap,
      fixedAxes,
    } = R.O,
    vv = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const [J, tA, tB] = await Promise.all([
      loadJSON('fighter.json'),
      image('fighter_a.webp'),
      image('fighter_b.webp'),
    ]),
    tE = (R.tE = environment(R));
  const geo = (j) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(u16(j.p), 3, true));
    g.setAttribute('nm', new THREE.BufferAttribute(new Int8Array(decodeBytes(j.nm)), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(u16(j.uv), 2, true));
    g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j.c)), 4, true));
    g.setIndex(new THREE.BufferAttribute(j.n < 65536 ? u16(j.i) : new Uint32Array(decodeBytes(j.i)), 1));
    g.userData = { lo: vv(...j.lo), sc: vv(j.hi[0] - j.lo[0], j.hi[1] - j.lo[1], j.hi[2] - j.lo[2]) };
    return g;
  };
  const G = { body: geo(J.body), glass: geo(J.glass), distant: geo(J.distant) };

  /* ---------- trajectories, in world seconds counted from the first jet's pass ---------- */
  const FLYBY_TIME = 82.62,
    t0 = R.worldTime(FLYBY_TIME),
    V = 400,
    eye = R.REFERENCE_EYE.clone(),
    ha = vv(0.9659, 0, 0.2588),
    pe = vv(0.2588, 0, -0.9659),
    up = vv(0, 1, 0),
    A0 = eye
      .clone()
      .add(vv(Math.cos(0.21) * 0.2588, Math.sin(0.21), -Math.cos(0.21) * 0.9659).multiplyScalar(22.5));
  const approachPath = (th, dt, la, hh) => {
    const u = V * (th - dt),
      h = 46 * (1 - Math.exp(-((Math.min(u, 0) / 900) ** 2))) + 0.0002 * Math.max(u, 0) ** 2;
    return A0.clone()
      .addScaledVector(ha, u)
      .addScaledVector(pe, la * (1 + Math.max(0, -u) / 700))
      .addScaledVector(up, h + hh);
  };
  const dir = (az, el, d) => {
    az *= Math.PI / 180;
    el *= Math.PI / 180;
    return eye
      .clone()
      .add(vv(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).multiplyScalar(d));
  };
  function spline(P) {
    const n = P.length,
      h = [],
      t = P.map((p) => p[0]);
    for (let i = 0; i < n - 1; i++) h.push(t[i + 1] - t[i]);
    const M = [0, 1, 2].map((c) => {
      const y = P.map((p) => p[1].getComponent(c)),
        a = new Array(n).fill(0),
        b = new Array(n).fill(0),
        m = new Array(n).fill(0);
      for (let i = 1; i < n - 1; i++) {
        const r = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]),
          w = 2 * (h[i] + h[i - 1]) - h[i - 1] * a[i - 1];
        a[i] = h[i] / w;
        b[i] = (r - h[i - 1] * b[i - 1]) / w;
      }
      for (let i = n - 2; i > 0; i--) m[i] = b[i] - a[i] * m[i + 1];
      return { y, m };
    });
    return (x, o) => {
      let i = 0;
      while (i < n - 2 && x > t[i + 1]) i++;
      const H = h[i],
        u = (t[i + 1] - x) / H,
        v = (x - t[i]) / H;
      for (let c = 0; c < 3; c++) {
        const { y, m } = M[c];
        o.setComponent(
          c,
          u * y[i] + v * y[i + 1] + (((u ** 3 - u) * m[i] + (v ** 3 - v) * m[i + 1]) * H * H) / 6
        );
      }
      return o;
    };
  }
  const FLIGHT_PATHS = [
    {
      dt: 0,
      la: 0,
      hh: 0,
      f: 1,
      P: [
        [3, 97, 15, 1080],
        [6, 63, 25, 1750],
        [10, 30, 28, 2350],
        [15, 1, 26, 3050],
        [20, -27, 20, 4300],
        [25, -47, 13, 5900],
        [31, -58, 7, 8000],
        [40, -66, 3, 11500],
      ],
    },
    {
      dt: 0.06,
      la: 15,
      hh: 3.4,
      f: 0.55,
      P: [
        [3, 80, 27, 960],
        [6, 38, 37, 1500],
        [10, 6, 37, 2250],
        [15, -22, 29, 3400],
        [20, -42, 20, 4900],
        [25, -55, 12.5, 6700],
        [31, -63, 7, 8900],
        [40, -69, 3, 12500],
      ],
    },
    {
      dt: 0.112,
      la: 4,
      hh: 9,
      f: 0.75,
      P: [
        [3, 101, 33, 1000],
        [6, 93, 50, 1700],
        [10, 72, 57, 2450],
        [15, 32, 51, 3050],
        [20, -6, 38, 4000],
        [25, -32, 26, 5400],
        [31, -48, 16, 7400],
        [40, -58, 8, 10800],
      ],
    },
  ];
  for (const l of FLIGHT_PATHS)
    l.p = spline([
      ...[-40, -26, -16, -10, -6, -3.5, -2, -1.2, -0.7, -0.35, 0, 0.35, 0.7].map((t) => [
        t,
        approachPath(t, l.dt, l.la, l.hh),
      ]),
      ...l.P.map(([t, a, e, d]) => [t, dir(a, e, d)]),
    ]);
  const a_ = vv(),
    b_ = vv(),
    c_ = vv(),
    X = vv(),
    Y = vv(),
    Z = vv();
  function pose(l, th, m) {
    // matrix: nose towards -z, bank of a coordinated turn
    const e = 0.04;
    l.p(th, a_);
    l.p(th - e, b_);
    l.p(th + e, c_);
    Z.subVectors(b_, c_);
    const v = Z.length() / (2 * e);
    Z.normalize();
    Y.copy(c_)
      .add(b_)
      .addScaledVector(a_, -2)
      .multiplyScalar(1 / (e * e));
    Y.multiplyScalar(clampValue((Math.abs(th) - 0.5) * 2)).add(vv(0, 9.8, 0));
    if (Y.y < 0 && th > 14) Y.y = 1;
    Y.addScaledVector(Z, -Y.dot(Z)).normalize();
    const r =
      0.62 * l.f * Math.exp(-(((th - 0.02) / 0.42) ** 2)) +
      0.05 * Math.sin(th * 5 + l.dt * 60) * smoothStep(-4, -1, th) * smoothStep(2, 1, th);
    X.crossVectors(Y, Z);
    Y.multiplyScalar(Math.cos(r)).addScaledVector(pe, -Math.sin(r));
    Y.addScaledVector(Z, -Y.dot(Z)).normalize();
    X.crossVectors(Y, Z);
    m.makeBasis(X, Y, Z).setPosition(a_);
    return v;
  }

  /* ---------- skin, nozzles, canopy ---------- */
  const VS = `in vec3 position;in vec4 nm;in vec2 uv;in vec4 tint;uniform mat4 uM;uniform vec3 uLow,uScale;out vec3 vP,vN,vX;out vec2 vUv;out vec4 vC;out float vK;void main(){vX=uLow+position*uScale;vP=(uM*vec4(vX,1.)).xyz;vN=mat3(uM)*nm.xyz;vUv=uv;vC=tint;vK=nm.w*127.;gl_Position=projectVertex(vP);}`;
  const FS = `in vec3 vP,vN,vX;in vec2 vUv;in vec4 vC;in float vK;uniform sampler2D tA,tB,tJetShadow;uniform samplerCube tE;uniform mat4 uJetShadowMatrix;uniform vec4 uJ;${LIGHTING}
vec3 environmentColor(vec3 d,float r){return textureLod(tE,d,r*7.).rgb;}
float jetShadow(vec3 P,vec3 n){if(uJ.x<.5)return 1.;vec3 q=(uJetShadowMatrix*vec4(P+n*.05,1.)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.495))))return 1.;float s=0.,a=h1(vec3(gl_FragCoord.xy,uT))*6.283;for(int i=0;i<9;i++){float k=a+float(i)*2.39996,r=sqrt((float(i)+.5)/9.)*.0024;s+=texture(tJetShadow,q.xy+vec2(cos(k),sin(k))*r).r<q.z-.0022?0.:1.;}return s/9.;}
float filteredRoughness(float ro,vec3 N){vec3 x=dFdx(N),y=dFdy(N);float v=min(.6*(dot(x,x)+dot(y,y)),.22);return sqrt(sqrt(min(ro*ro*ro*ro+v,1.)));}
void main(){vec3 N=normalize(vN),v=normalize(uEye-vP);if(!gl_FrontFacing)N=-N;
if(uMode==1){vec3 f=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(f,v)<0.)f=-f;o=vec4(vec3(.62)*(uS*max(dot(f,uSunDirection),0.)+sky(f)),1.);return;}
if(vK>1.5&&vK<2.5){float r=length(vec2(abs(vX.x)-1.01,vX.y)),k=smoothstep(.55,.05,r),dp=smoothstep(8.1,6.7,vX.z),pe=.75+.25*cos(atan(vX.y,abs(vX.x)-1.01)*15.);vec3 h=mix(vec3(1.,.15,.02),vec3(1.,.66,.36),clamp(k*1.1,0.,1.));o=vec4(vec3(.012)*(1.-.5*dp)+h*dp*pe*(.06+.94*k*k)*26.*uJ.y,1.);return;}
vec3 al,m=vec3(.8,.5,0.);float me=0.;if(vK<.5){vec3 t=texture(tA,vUv).rgb;al=t*t*(.60+.38*t);m=texture(tB,vUv).rgb;
{vec3 q=vX*vec3(3.1,3.1,2.3),w=sin(q.yzx*2.3+sin(q.zxy*1.7)*1.3)+.6*sin(q.zxy*5.1+q.xyz*1.9);N=normalize(N+(w-N*dot(w,N))*.0105);}
vec2 dx=dFdx(vUv),dy=dFdy(vUv);float h0=m.b,hx=texture(tB,vUv+dx).b-h0,hy=texture(tB,vUv+dy).b-h0;vec3 px=dFdx(vP),py=dFdy(vP),r1=cross(py,N),r2=cross(N,px);float de=dot(px,r1);vec3 g=sign(de)*(hx*r1+hy*r2)*.020;N=normalize(abs(de)*N-g+N*1e-12);
bool metal=vC.a<.40&&vC.g<.42;me=metal?.85:.30;if(!metal)al*=1.62;}else{al=vC.rgb*vC.rgb;m.g=max(vC.a,.12);}
float ro=filteredRoughness(clamp(m.g*.80,.16,.95),N),nl=max(dot(N,uSunDirection),0.),nv=max(dot(N,v),.03),sh=jetShadow(vP,normalize(vN));vec3 f0=mix(vec3(.04),al,me),dc=al*(1.-me),h=normalize(v+uSunDirection);float nh=max(dot(N,h),0.),a2=ro*ro*ro*ro,d=nh*nh*(a2-1.)+1.,k=ro*ro*.5,G_=1./((nv*(1.-k)+k)*(max(nl,.01)*(1.-k)+k)*4.);vec3 F=f0+(1.-f0)*pow(1.-max(dot(v,h),0.),5.);
vec3 Rr=reflect(-v,N);vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 eb=vec2(-1.04,1.04)*a4+r.zw;float occ=clamp(pow(nv+m.r,exp2(-16.*ro-1.))-1.+m.r,0.,1.);
vec3 am=sky(N)*1.05+environmentColor(N,.95)*.35;vec3 c=(dc*nl+min(a2/(d*d)*G_,40.)*F*nl)*uS*sh+dc*am*m.r+environmentColor(normalize(mix(Rr,N,ro*ro*.6)),ro)*(f0*eb.x+eb.y)*occ;
c+=vec3(.62,1.,.36)*smoothstep(.80,.98,m.b)*.05;float br=1.-exp(-length(uEye-vP)*.00012);o=vec4(mix(c,vec3(.20,.25,.32),br),1.);}`;
  const GLASS_FRAGMENT = `in vec3 vP,vN,vX;in vec2 vUv;in vec4 vC;in float vK;uniform samplerCube tE;uniform vec4 uJ;
void main(){vec3 v=normalize(uEye-vP),N=normalize(vN);if(!gl_FrontFacing)N=-N;float nv=clamp(dot(N,v),0.,1.),F=.06+.94*pow(1.-nv,5.);vec3 Rr=reflect(-v,N),h=normalize(v+uSunDirection);float nh=max(dot(N,h),0.),a2=.0003,d=nh*nh*(a2-1.)+1.;vec3 c=textureLod(tE,Rr,.4).rgb*F*mix(vec3(1.,.80,.50),vec3(1.),F)*1.3+uS*min(a2/(d*d),300.)*.02;float a=clamp(F*.9+.22,0.,.92);if(uMode==1){c=vec3(.10,.12,.15);a=.5;}o=vec4(min(c,vec3(40.)),a);}`;
  const jetShadowSize = lightweight ? 1024 : 2048,
    FL = {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    },
    jetShadowScene = new THREE.Scene(),
    uShadowProjection = { value: new THREE.Matrix4() },
    uShadowModel = { value: new THREE.Matrix4() };
  {
    const g = G.body,
      o = new THREE.Mesh(
        g,
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          side: THREE.DoubleSide,
          uniforms: {
            uP: uShadowProjection,
            uM: uShadowModel,
            uLow: { value: g.userData.lo },
            uScale: { value: g.userData.sc },
          },
          vertexShader: `precision highp float;in vec3 position;uniform mat4 uP,uM;uniform vec3 uLow,uScale;void main(){gl_Position=uP*(uM*vec4(uLow+position*uScale,1.));}`,
          fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}`,
        })
      );
    o.frustumCulled = false;
    jetShadowScene.add(o);
  }

  /* ---------- afterburner flame ---------- */
  const gF = (() => {
    const p = [],
      id = [],
      n = 22,
      m = 14;
    for (let s = 0; s < 2; s++) {
      const o = p.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) p.push(i / n, j / m, s ? 1 : -1);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++) {
          const a = o + i * (m + 1) + j;
          id.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    g.setIndex(id);
    return g;
  })();
  const VF = `in vec3 position;uniform mat4 uM;uniform vec4 uJ;uniform float uWorldTime;out vec3 vP,vN;out vec2 vQ;void main(){float z=position.x,a=position.y*6.2832,L=(7.5+1.2*sin(uWorldTime*90.+position.z))*uJ.y,r=(.47+.05*sin(z*3.14))*(1.-.80*z*z)*(1.+.05*sin(z*40.-uWorldTime*300.));vec3 n=vec3(cos(a),sin(a),.12);vP=(uM*vec4(position.z*1.01+cos(a)*r,sin(a)*r,7.6+z*L,1.)).xyz;vN=mat3(uM)*n;vQ=vec2(z,z*L);gl_Position=projectVertex(vP);}`;
  const FF = `in vec3 vP,vN;in vec2 vQ;uniform vec4 uJ;uniform float uWorldTime;void main(){if(uMode==1)discard;vec3 v=normalize(uEye-vP);float f=abs(dot(normalize(vN),v)),z=vQ.x,d=pow(.5+.5*cos(vQ.y*5.2-.6),4.)*exp(-z*2.6);vec3 c=mix(vec3(1.,.44,.18),vec3(.38,.36,1.),smoothstep(.0,.55,z))*(1.5*exp(-z*3.2)+.16*(1.-z))+vec3(1.,.78,.58)*d*3.2;c*=pow(f,1.6)*(.85+.3*valueNoise(vec3(vQ.y*2.-uWorldTime*60.,vP.x,vP.y)))*uJ.y*uJ.z;o=vec4(c*2.2,0.);}`;

  /* ---------- trails ---------- */
  const NT = lightweight ? 110 : 200,
    vT = `in vec4 position;in vec2 uv;out vec2 vUv;out vec2 vA;void main(){vUv=uv;vA=vec2(position.w,0.);gl_Position=projectVertex(position.xyz);}`;
  const fT = `in vec2 vUv,vA;uniform vec4 uTrailParams;uniform vec2 uTrailFade;uniform float uWorldTime;void main(){if(uMode==1)discard;float v=vUv.y,ag=vA.x,q=vUv.x,n=valueNoise(vec3(q*.11,v*1.6,uTrailParams.w))*.55+valueNoise(vec3(q*.31,v*3.4,uTrailParams.w+7.))*.45,k=smoothstep(1.,.15,abs(v)+(n-.5)*.9*smoothstep(0.,3.,ag));float a=k*uTrailParams.x*smoothstep(0.,.35,ag)*exp(-ag*uTrailParams.y)*(.55+.75*n)*(1.-smoothstep(uTrailFade.x-uTrailFade.y,uTrailFade.x,ag+(n-.5)*.5));if(a<.004)discard;vec3 c=mix(uS*vec3(.33,.31,.30)*(.55+.45*v*.6+.3*n)+vec3(.17,.215,.28),vec3(.055,.06,.07),uTrailParams.z);a=min(a,.96);o=vec4(c*a,a);}`;
  function ribbon(drawOrder) {
    const g = new THREE.BufferGeometry(),
      p = new Float32Array(NT * 2 * 4),
      u = new Float32Array(NT * 2 * 2),
      id = [];
    for (let i = 0; i < NT; i++) {
      u[i * 4 + 1] = -1;
      u[i * 4 + 3] = 1;
      if (i < NT - 1) id.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(u, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(id);
    const uTrailParams = { value: new THREE.Vector4() },
      uTrailFade = { value: new THREE.Vector2(1e3, 1) },
      o = addMesh(
        g,
        mat({
          ...FL,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTrailParams, uTrailFade, uWorldTime: R.uWorldTime },
          vertexShader: vT,
          fragmentShader: fT,
        }),
        drawOrder
      );
    o.visible = false;
    return { o, g, p, u, uTrailParams, uTrailFade };
  }

  const jets = FLIGHT_PATHS.map((l, i) => {
    const shadowTarget = shadowMap(jetShadowSize, jetShadowSize),
      w = {
        uM: { value: new THREE.Matrix4() },
        uInverseModel: { value: new THREE.Matrix4() },
        uJ: { value: new THREE.Vector4(0, 1, 1, i * 3.7) },
        uJetShadowMatrix: { value: new THREE.Matrix4() },
        tJetShadow: { value: shadowTarget.depthTexture },
        tA: { value: tA },
        tB: { value: tB },
        tE: { value: tE },
        uWorldTime: R.uWorldTime,
      },
      m = (nm, o, drawOrder) => {
        const g = G[nm],
          q = addMesh(
            g,
            mat({
              side: THREE.DoubleSide,
              uniforms: { ...w, uLow: { value: g.userData.lo }, uScale: { value: g.userData.sc } },
              vertexShader: VS,
              fragmentShader: FS,
              ...o,
            }),
            drawOrder
          );
        q.visible = false;
        return q;
      };
    const j = {
      l,
      shadowTarget,
      w,
      body: m('body', {}, -3),
      distant: m('distant', {}, -3),
      glass: m('glass', { fragmentShader: GLASS_FRAGMENT, depthWrite: false, ...FL }, -2.9),
      flame: addMesh(
        gF,
        mat({
          side: THREE.DoubleSide,
          uniforms: w,
          vertexShader: VF,
          fragmentShader: FF,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          depthWrite: false,
        }),
        -2.8
      ),
    };
    j.trail = ribbon(-4);
    j.flame.visible = false;
    return j;
  });
  const vaporCloud = await vapor(R, jets),
    filmTimeAt = (u) => {
      let a = 0,
        b = 130;
      for (let i = 0; i < 26; i++) {
        const m = (a + b) / 2;
        if (R.worldTime(m) < u) a = m;
        else b = m;
      }
      return (a + b) / 2;
    }; // film time from world time
  const p0 = vv(),
    p1 = vv(),
    tg = vv(),
    vw = vv(),
    sd = vv(),
    cc = vv();
  function drawTrail(r, pos, C, a, b, trailWidth, tr, currentTime) {
    // ribbon facing the eye between times a and b, b being closest to the aircraft
    r.uTrailParams.value.set(...tr);
    r.uTrailFade.value.set(currentTime - a, Math.min(2.2, 0.45 * (b - a)));
    let L = 0; // the trail appears gradually, with no blunt end
    for (let i = 0; i < NT; i++) {
      const f = i / (NT - 1),
        t = b + (a - b) * f ** 1.9,
        ag = currentTime - t;
      pos(t, p0, ag);
      pos(t - 0.02, p1, ag + 0.02);
      tg.subVectors(p1, p0).normalize();
      if (i) L += cc.distanceTo(p0);
      cc.copy(p0);
      vw.subVectors(p0, C);
      const D = vw.length();
      vw.divideScalar(D);
      sd.crossVectors(tg, vw);
      if (sd.lengthSq() < 1e-6) sd.set(0, 1, 0);
      sd.normalize();
      const w = trailWidth(ag, D);
      for (const s of [0, 1]) {
        const k = (i * 2 + s) * 4,
          e = s ? w : -w;
        r.p[k] = p0.x + sd.x * e;
        r.p[k + 1] = p0.y + sd.y * e;
        r.p[k + 2] = p0.z + sd.z * e;
        r.p[k + 3] = ag;
        r.u[(i * 2 + s) * 2] = (t * V) / Math.max(w * 2.2, 1.5);
      }
    }
    r.g.attributes.position.needsUpdate = r.g.attributes.uv.needsUpdate = true;
    r.o.visible = true;
  }
  const mi = new THREE.Matrix4(),
    uShockwave = R.O.mPost.uniforms.uShockwave.value,
    K = U.uL.value.y,
    Ab = 2 / Math.sqrt(3 * K);
  function projectToScreen(P, o) {
    const c = o.copy(P).applyMatrix4(mi.copy(R.viewMatrix)),
      z = -c.z;
    if (z < 0.5) return false;
    const x = c.x / z,
      y = c.y / z,
      r = Math.hypot(x, y),
      b = r < 1e-4 ? 1 : ((Ab * Math.sinh(Math.asinh((3 * r) / Ab) / 3)) / r) * U.uL.value.x;
    o.set(x * b * 0.5 + 0.5, ((y * b) / U.uL.value.z) * 0.5 + 0.5, z);
    return true;
  }
  function animate(t, T, tm, freeView) {
    uShockwave.w = 0;
    const th = tm - t0,
      C = R.viewPose.p.clone(),
      jetsVisible = T > 73.5 && T < 131;
    R.theta = th;
    for (const [i, j] of jets.entries()) {
      for (const o of [j.body, j.distant, j.glass, j.flame, j.trail.o]) o.visible = false;
      j.active = false;
      if (!jetsVisible) continue;
      const l = j.l;
      pose(l, th, j.w.uM.value);
      const P = vv().setFromMatrixPosition(j.w.uM.value),
        D = P.distanceTo(C),
        closeUp = D < 330;
      j.D = D;
      j.P = P;
      j.w.uInverseModel.value.copy(j.w.uM.value).invert();
      j.body.visible = closeUp;
      j.distant.visible = !closeUp && D < 9000;
      j.glass.visible = closeUp;
      j.active = D < 700 && th > -3 && th < 3;
      j.flame.visible = th > -14 && !j.active;
      j.w.uJ.value.set(
        closeUp ? 1 : 0,
        lerpValue(0.35, 1, smoothStep(-3.4, -1.6, th)) * lerpValue(1, 0.55, smoothStep(12, 20, th)),
        1 + 2.2 * smoothStep(60, 900, D),
        i * 3.7
      );
      if (closeUp) {
        sunView(j.w.uJetShadowMatrix.value, fixedAxes, P, 11.5, 6.5, 13, 13);
        uShadowProjection.value.copy(j.w.uJetShadowMatrix.value);
        uShadowModel.value.copy(j.w.uM.value);
        renderer.setRenderTarget(j.shadowTarget);
        renderer.clear();
        renderer.render(jetShadowScene, camera);
        renderer.setRenderTarget(null);
      }
      // vapour: what the air has kept of the pass, slice by slice behind the aircraft
      if (j.active) {
        const v = j.v,
          s = th - l.dt,
          ro = (u) =>
            0.62 * l.f * Math.exp(-(((u - 0.02) / 0.42) ** 2)) +
            0.05 * Math.sin(u * 5 + l.dt * 60) * smoothStep(-4, -1, u) * smoothStep(2, 1, u);
        v.uJetZ.value = V * s;
        v.uRoll.value.set(-ro(th), 0, 0, 0);
        for (let k = 0; k < 9; k++) v.uSliceAges.value[k] = T - filmTimeAt(t0 + th - (k * 9) / V);
        v.uShockAge.value = T - filmTimeAt(t0 + th - vaporCloud.ZC / V);
        v.uCloudParams.value.set([10.2, 8.8, 9.3][i], [-66, -58, -63][i], [104, 112, 118][i], 2.2);
        v.uMaxRadius.value = Math.max(
          7.3,
          v.uCloudParams.value.x *
            1.22 *
            lerpValue(0.24, 1, smoothStep(v.uCloudParams.value.y, v.uCloudParams.value.y + 52, V * s)) +
            2.3
        );
        v.uFlame.value = j.w.uJ.value.y * lerpValue(1, 2.4, smoothStep(80, 600, D));
      }
      // smoke on approach, then white trails at altitude
      const pos = (u, o, ag) => {
        l.p(u, o);
        const k = Math.min(ag, 40);
        o.x += (1.6 * k + 0.35 * k * waveNoise(u * 1.3, 31 + i)) * 0.8;
        o.y += 0.3 * k * waveNoise(u * 1.1, 41 + i) - 0.1 * k;
        o.z -= 1.2 * k * 0.8 + 0.3 * k * waveNoise(u * 1.2, 51 + i);
      };
      if (th < 1.2)
        drawTrail(
          j.trail,
          pos,
          C,
          Math.max(th - 5, -40),
          th - 0.03,
          (ag, D_) => 0.5 + 1.1 * Math.sqrt(ag) + D_ * 0.0006,
          [0.34, 0.42, 0.85, i * 9.1],
          th
        );
      else
        drawTrail(
          j.trail,
          pos,
          C,
          2.2 + i * 0.5,
          Math.max(th - 0.12, 2.3 + i * 0.5),
          (ag, D_) => 2.6 + 3.4 * Math.sqrt(Math.max(ag, 0)) + D_ * 0.0005,
          [0.95 * smoothStep(2.4, 4.5, th) * (1 - 0.86 * smoothStep(104.88, 105.15, T)), 0.018, 0, i * 9.1],
          th
        );
    }
    vaporCloud.T = T; // the vapour is computed at render time, with the final view
    const a = T - 83.33;
    if (a > 0 && a < 0.34 && !freeView && projectToScreen(jets[0].P, cc))
      uShockwave.set(cc.x, cc.y, 0.02 + 3.6 * a, 0.034 * (1 - a / 0.34) * smoothStep(0, 0.03, a));
  }
  R.hideJets = () => {
    for (const j of jets) {
      for (const o of [j.body, j.distant, j.glass, j.flame, j.trail.o]) o.visible = false;
      j.active = false;
    }
  }; // back to the start of the film
  Object.assign(R, { jets, flybyTimeAt: (T) => R.worldTime(T) - t0, A0, ha, pe });
  return { animate };
}
