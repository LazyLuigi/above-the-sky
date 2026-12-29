// The invented part: the end of the ridge, the summit, the valley, the eagle, the fighter jets.
import { SUMMIT_START, stitchRidge } from './ridge.js';
import { makeFall } from './fall.js';
import { walk } from './walk.js';
import { fighterJets } from './jets.js';
import { raiseHand } from './raised-hand.js';
import { snow } from './snow.js';
import { eagle } from './eagle.js';
import { axeTrail } from './axe-trail.js';
/* ---------- small tools ---------- */
export const clampValue = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  smoothStep = (a, b, x) => {
    const t = clampValue((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  lerpValue = (a, b, t) => a + (b - a) * t;
export function curve(P) {
  // goes through every point without overshooting (Fritsch-Carlson); P: [t, a, b, ...]
  const n = P.length,
    m = P[0].length - 1,
    T = P.map((p) => p[0]),
    D = [];
  for (let c = 0; c < m; c++) {
    const d = [],
      s = [];
    for (let i = 0; i < n - 1; i++) s.push((P[i + 1][c + 1] - P[i][c + 1]) / (T[i + 1] - T[i]));
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) {
        d.push(0);
        continue;
      }
      const a = s[i - 1],
        b = s[i];
      if (a * b <= 0) {
        d.push(0);
        continue;
      }
      const h0 = T[i] - T[i - 1],
        h1 = T[i + 1] - T[i],
        w1 = 2 * h1 + h0,
        w2 = h1 + 2 * h0;
      d.push((w1 + w2) / (w1 / a + w2 / b));
    }
    D.push(d);
  }
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i],
      u = clampValue((t - T[i]) / h),
      r = [];
    for (let c = 0; c < m; c++) {
      const a = P[i][c + 1],
        b = P[i + 1][c + 1];
      r.push(
        (2 * u ** 3 - 3 * u * u + 1) * a +
          (u ** 3 - 2 * u * u + u) * h * D[c][i] +
          (3 * u * u - 2 * u ** 3) * b +
          (u ** 3 - u * u) * h * D[c][i + 1]
      );
    }
    return m === 1 ? r[0] : r;
  };
}
const seededRandom = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const waveNoise = (t, g) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * f * (f * (f * 6 - 15) + 10),
    a = seededRandom(i + g * 57.31),
    b = seededRandom(i + 1 + g * 57.31);
  return (a + (b - a) * u) * 2 - 1;
}; // smooth one-dimensional noise

export async function extend(O) {
  const {
    THREE,
    combineAlpha,
    S,
    U,
    CAM,
    L,
    C,
    renderer,
    scene,
    camera,
    lightweight,
    mat,
    addMesh,
    image,
    dataTexture,
    loadJSON,
    pixels,
    vv,
    fl,
    DIR,
    LIGHTING,
    ROCK_FRAGMENT,
    FADE,
    fixedAxes,
    sunView,
    groundSections,
    rocks,
    mountains,
    rear,
    continuation,
    decodeMesh,
    gridMesh,
    tGr,
    tGrain,
    GRAIN,
  } = O;
  const N0 = S.n,
    DURATION_FRAMES = 7800,
    TS = N0,
    R = { DURATION_FRAMES, TS, O }; // first frame of the second part: the same summit, seen by the last filmed frame, then modelled in detail as we get closer

  /* ---------- time: slow motion as the jets pass ---------- */
  const TR = {};
  {
    const v = curve([
        [0, 1],
        [80.95, 1],
        [81.55, 0.115],
        [83.12, 0.115],
        [83.4, 1],
        [200, 1],
      ]),
      n = DURATION_FRAMES + 1,
      a = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += v((i + (k + 0.5) / 4) / 60);
      a[i + 1] = a[i] + s / 240;
    }
    TR.a = a;
    TR.v = v;
  }
  R.worldTime = (T) => {
    const x = clampValue(T * 60, 0, DURATION_FRAMES),
      i = Math.floor(x);
    return TR.a[i] + (TR.a[i + 1] - TR.a[i]) * (x - i);
  }; // film seconds to world seconds
  R.timeScale = TR.v;

  /* ---------- end of the ridge and summit ---------- */
  const [summitData, heightPixels, summitNormals, summitSunlight, summitOcclusion] = await Promise.all([
    loadJSON('summit.json'),
    pixels('summit_h.png'),
    image('summit_n.jpg'),
    image('summit_s.webp'),
    image('summit_o.webp'),
  ]);
  // the grid follows the path: tables of z and of the axis as a function of v
  const NT = summitData.z.length - 1,
    tab = (q, v) => {
      const f = clampValue(v) * NT,
        i = Math.min(NT - 1, Math.floor(f));
      return q[i] + (q[i + 1] - q[i]) * (f - i);
    },
    Z = (v) => tab(summitData.z, v),
    XC = (v) => tab(summitData.x, v),
    iZ = (z) => {
      let a = 0,
        b = NT;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (summitData.z[m] > z) a = m;
        else b = m;
      }
      return (a + clampValue((summitData.z[a] - z) / (summitData.z[a] - summitData.z[b]))) / NT;
    },
    X = (u, v) => XC(v) + summitData.sx * Math.sinh(summitData.kx * (2 * u - 1)),
    iX = (x, v) => (Math.asinh((x - XC(v)) / summitData.sx) / summitData.kx + 1) / 2;
  const n0 = summitData.n,
    heights = new Float32Array(n0 * n0);
  for (let k = 0; k < n0 * n0; k++)
    heights[k] =
      summitData.lo +
      ((summitData.hi - summitData.lo) *
        (heightPixels.data[k * heightPixels.stride] * 256 +
          heightPixels.data[(k + n0 * n0) * heightPixels.stride])) /
        65535;
  const heightAt = (R.heightAt = (x, z) => {
    const v = iZ(z),
      a = clampValue(iX(x, v) * (n0 - 1), 0, n0 - 1.001),
      b = clampValue(v * (n0 - 1), 0, n0 - 1.001),
      i = Math.floor(a),
      j = Math.floor(b),
      f = a - i,
      g = b - j,
      k = j * n0 + i;
    return (
      (heights[k] * (1 - f) + heights[k + 1] * f) * (1 - g) +
      (heights[k + n0] * (1 - f) + heights[k + n0 + 1] * f) * g
    );
  });
  const gridStep = lightweight ? 2 : 1,
    nm = Math.floor((n0 - 1) / gridStep) + 1,
    pos = new Float32Array(nm * nm * 3),
    uv = new Float32Array(nm * nm * 2);
  for (let j = 0, q = 0; j < nm; j++)
    for (let i = 0; i < nm; i++, q++) {
      const a = Math.min(i * gridStep, n0 - 1),
        b = Math.min(j * gridStep, n0 - 1),
        u = a / (n0 - 1),
        v = b / (n0 - 1);
      pos[q * 3] = X(u, v);
      pos[q * 3 + 1] = heights[b * n0 + a];
      pos[q * 3 + 2] = Z(v);
      uv[q * 2] = u;
      uv[q * 2 + 1] = v;
    }
  const aP = new THREE.BufferAttribute(pos, 3),
    aU = new THREE.BufferAttribute(uv, 2),
    summitSections = [],
    SECTIONS_PER_AXIS = 8;
  // the patch of snow where the ice axe falls is drawn separately, finer and carved (axe-trail.js)
  const summitUniforms = (R.summitUniforms = {
      tN: { value: summitNormals },
      tSunVisibility: { value: summitSunlight },
      tOcclusion: { value: summitOcclusion },
      tGrain: { value: tGrain },
      uPoles: (R.uPoles = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }),
      uPatchBounds: { value: new THREE.Vector4() },
      uPatchActive: { value: 0 },
    }),
    summitFragment =
      (R.summitFragment = `in vec2 vUv;in vec3 vP;uniform sampler2D tN,tSunVisibility,tOcclusion;uniform vec4 uPoles[3],uPatchBounds;uniform float uPatchActive;/*PIECE*/${LIGHTING}
${GRAIN}
// shadow of the pole, its stones and the two pegs: grazing the snow, it runs north-west
float poleShadow(vec3 P){float v=1.,l=length(uSunDirection.xz);vec2 d=uSunDirection.xz/l;for(int i=0;i<3;i++){vec2 q=uPoles[i].xy-P.xz;float s=dot(q,d),e=q.x*d.y-q.y*d.x,f=fwidth(e);e=abs(e);if(s<-.1||s>9.||e>.4)continue;float h=P.y+s*uSunDirection.y/l,w=max(.0047*max(s,0.)+.0025,min(f,.08)),r=uPoles[i].w;if(s>0.)v*=1.-clamp((min(e+w,r)-max(e-w,-r))/(2.*w),0.,1.)*step(h,uPoles[i].z);if(i==0){float k=valueNoise(vec3(e*9.,1.,2.));v*=1.-.95*smoothstep(.27,.17+.03*k,e)*smoothstep(.10,.03,h-uPoles[0].z+2.73)*smoothstep(-.05,.10,s);}}return v;}
/*RIDGE*/
void main(){vec3 n=deocta(texture(tN,vUv).rg*2.-1.);vec2 ob=texture(tOcclusion,vUv).rg;float directSun=texture(tSunVisibility,vUv).r;directSun*=directSun*1.1;
/*TRACE*/
float F,V=dynamicShadow(vP,n,F)*poleShadow(vP);
float k=valueNoise(vP*vec3(7.,3.,7.))*.5+valueNoise(vP*vec3(23.,11.,23.))*.3+valueNoise(vP*vec3(71.,40.,71.))*.2;vec3 a=vec3(1.045,1.072,1.165)*(.95+.10*k);if(uMode==1)a=vec3(.62);
float nl=dot(n,uSunDirection),Vs=clamp(directSun/max(nl,.05),0.,1.15),gh=uMode==0?addGrain(vP,.15,n):0.;directSun=max(directSun+Vs*(dot(n,uSunDirection)-nl),0.);a*=1.+.10*gh;
float bo=ob.g*ob.g*.5;vec3 E=(ob.r*contact(vP)*sky(n)+uS*bo*vec3(.80,.86,.95))*(1.+.55*gh),S1=uS*vec3(1.09,1.,.92),c=a*(S1*mix(bounceLight(directSun)+vec3(.14,.17,.18)*directSun*F,vec3(directSun),V)+E);
c*=axeHole(vP)*bootImprint(vP);c+=sparkles(vP,n,directSun*V);if(uMode==1)c*=1.-.5*gridLines(vUv*${fl(n0 - 1)},${fl(gridStep)});/*SEAM*/
// The powder cloud obscures the old distant crest during the last impacts.
if(uT>6055.) c=mix(c,vec3(.47,.59,.78),smoothstep(6055.,6095.,uT)*smoothstep(3.,10.,length(uEye-vP)));
o=vec4(c,1.);}`);
  R.summitUVAt = (x, z) => {
    const v = iZ(z);
    return [iX(x, v), v];
  };
  const summitMat = mat({
    defines: { DISTANT: 1 },
    side: THREE.DoubleSide,
    uniforms: summitUniforms,
    vertexShader: `in vec3 position;in vec2 uv;out vec2 vUv;out vec3 vP;void main(){vUv=uv;vP=position;gl_Position=projectVertex(position);}`,
    // Hand over the overlapping interior to the fine lower-slope mesh.
    fragmentShader: summitFragment.replace(
      '/*TRACE*/',
      'if(uT>5840. && uT<6333.6 && vP.x>14. && vP.x<38. && vP.z>-38.)discard; if(uPatchActive>.5){vec2 q=(vP.xz-uPatchBounds.xy)/uPatchBounds.zw;if(min(min(q.x,1.-q.x)*uPatchBounds.z,min(q.y,1.-q.y)*uPatchBounds.w)>.012)discard;}'
    ),
  });
  for (let a = 0; a < SECTIONS_PER_AXIS; a++)
    for (let b = 0; b < SECTIONS_PER_AXIS; b++) {
      const i0 = Math.floor((a * (nm - 1)) / SECTIONS_PER_AXIS),
        i1 = Math.floor(((a + 1) * (nm - 1)) / SECTIONS_PER_AXIS),
        j0 = Math.max(SUMMIT_START / gridStep, Math.floor((b * (nm - 1)) / SECTIONS_PER_AXIS)),
        j1 = Math.floor(((b + 1) * (nm - 1)) / SECTIONS_PER_AXIS),
        id = new Uint32Array((i1 - i0) * (j1 - j0) * 6),
        bs = new THREE.Box3(),
        p = new THREE.Vector3();
      let k = 0;
      for (let j = j0; j < j1; j++)
        for (let i = i0; i < i1; i++) {
          const q = j * nm + i;
          id[k++] = q;
          id[k++] = q + 1;
          id[k++] = q + nm;
          id[k++] = q + 1;
          id[k++] = q + nm + 1;
          id[k++] = q + nm;
          bs.expandByPoint(p.fromArray(pos, q * 3));
          bs.expandByPoint(p.fromArray(pos, (q + nm + 1) * 3));
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', aP);
      g.setAttribute('uv', aU);
      g.setIndex(new THREE.BufferAttribute(id, 1));
      const o = addMesh(g, summitMat, 0);
      o.userData.s = bs.getBoundingSphere(new THREE.Sphere());
      o.userData.s.radius += 0.15;
      o.userData.q0 = j0 * nm + i0;
      o.userData.ni = i1 - i0;
      o.userData.nj = j1 - j0;
      summitSections.push(o);
    }
  const seam = stitchRidge(O, R, { xyz: pos, uv, stride: gridStep, count: nm, size: n0 }, summitFragment);
  groundSections.push(seam);
  // Outside the grid, keep the same distant right-hand slope throughout the ascent.
  const uSlopeOffset = { value: new THREE.Vector3() },
    distantSlope = (() => {
      const [a0, a1] = summitData.slope.a,
        ni = 56,
        nj = Math.round((a1 - a0) / 1.5) + 1,
        p = new Float32Array(ni * nj * 3),
        w = new Float32Array(ni * nj * 2),
        id = new Uint32Array((ni - 1) * (nj - 1) * 6),
        rad = Math.PI / 180,
        slopeProfile = curve([
          [12, -1.2],
          [46, -1.2],
          [52, -0.72],
          [55, -0.52],
          [60, -0.59],
          [64, -0.665],
          [72, -0.82],
          [80, -0.865],
          [90, -0.93],
          [105, -1.06],
          [125, -1.3],
          [126, -1.3],
        ]),
        LO = 4;
      let k = 0;
      for (let j = 0; j < nj; j++)
        for (let i = 0; i < ni; i++) {
          const f = a0 + ((a1 - a0) * j) / (nj - 1),
            s = Math.sin(f * rad),
            c = -Math.cos(f * rad),
            r = 4.2 + 36 * (i / (ni - 1)) ** 1.6,
            q = j * ni + i;
          const d = (r - 16) / 16,
            y = slopeProfile(f) - 0.01 * Math.max(0, 20 - f) ** 1.3;
          p[q * 3] = LO * r * s;
          p[q * 3 + 1] = LO * r * (y - 1.55 * d * d);
          p[q * 3 + 2] = LO * r * c;
          w[q * 2] = iX(9 + 0.06 * r, iZ(-13.5));
          w[q * 2 + 1] = iZ(-13.5 - 0.05 * r);
        }
      for (let j = 0; j < nj - 1; j++)
        for (let i = 0; i < ni - 1; i++) {
          const q = j * ni + i;
          id[k++] = q;
          id[k++] = q + ni;
          id[k++] = q + 1;
          id[k++] = q + 1;
          id[k++] = q + ni;
          id[k++] = q + ni + 1;
        }
      const g = new THREE.BufferGeometry(),
        aP = new THREE.BufferAttribute(p, 3);
      g.setAttribute('position', aP);
      g.setAttribute('uv', new THREE.BufferAttribute(w, 2));
      g.setIndex(new THREE.BufferAttribute(id, 1));
      return addMesh(
        g,
        mat({
          defines: { DISTANT: 1 },
          side: THREE.DoubleSide,
          uniforms: { ...summitUniforms, uSlopeOffset },
          vertexShader: `in vec3 position;in vec2 uv;uniform vec3 uSlopeOffset;out vec2 vUv;out vec3 vP;void main(){vUv=uv;vP=position+uSlopeOffset;gl_Position=projectVertex(vP);}`,
          fragmentShader: summitFragment,
        }),
        0
      );
    })();
  const terrainMeshes = [...summitSections],
    extendedObjects = [],
    hide = [...rocks],
    alwaysPresent = []; // what takes over from the video; what is there from the start

  /* ---------- wind: direction and strength, with the blast of the sonic boom ---------- */
  const uWind = { value: new THREE.Vector4(0.75, 0, -0.66, 0.4) },
    uWorldTime = { value: 0 },
    uShock = { value: 0 };

  /* ---------- prayer flags ---------- */
  {
    const tCloth = await combineAlpha('fabric.webp'),
      ground = (x, z, h) => [x, heightAt(x, z) + h, z],
      POLE_BASE = ground(6.45, -32.45, -0.35),
      poleTop = [6.4, POLE_BASE[1] + 2.98, -32.47],
      PA = ground(2.35, -34.5, -0.2),
      PB = ground(10.75, -34.0, -0.2),
      hA = [PA[0] - 0.1, PA[1] + 0.62, PA[2] - 0.06],
      hB = [PB[0] + 0.11, PB[1] + 0.62, PB[2] - 0.05];
    const F = [
      [poleTop, hA, 17, 0.46, 0],
      [[poleTop[0], poleTop[1] - 0.05, poleTop[2]], hB, 15, 0.4, 3],
    ]; // [start, end, count, sag, offset]: the pole stands behind the tip of the summit, visible as soon as the tip appears
    const GL = `uniform vec4 uFlagWind,uA[${F.length}],uB[${F.length}];uniform float uWorldTime,uFlagShock;
vec3 ropePoint(int k,float s){vec3 a=uA[k].xyz,b=uB[k].xyz;vec3 p=mix(a,b,s);float f=4.*s*(1.-s);p.y-=uA[k].w*f;float g=uFlagWind.w;p+=uFlagWind.xyz*f*(.05*g+.030*g*sin(uWorldTime*2.3+s*4.+float(k)*2.))+vec3(0,1,0)*f*.022*g*sin(uWorldTime*3.7+s*9.);return p;}
float ha(float i){return fract(sin(i*91.7)*4375.85);}`;
    const flagUniforms = {
      uFlagWind: uWind,
      uWorldTime,
      uFlagShock: uShock,
      uA: { value: F.map((f) => new THREE.Vector4(...f[0], f[3])) },
      uB: { value: F.map((f) => new THREE.Vector4(...f[1], f[2])) },
      tCloth: { value: tCloth },
    };
    const nx = 9,
      ny = 13,
      p = [],
      id = [];
    let q = 0;
    F.forEach((f, k) => {
      for (let i = 0; i < f[2]; i++) {
        for (let y = 0; y < ny; y++)
          for (let x = 0; x < nx; x++) p.push(x / (nx - 1), y / (ny - 1), i, k * 10 + ((i + f[4]) % 5));
        for (let y = 0; y < ny - 1; y++)
          for (let x = 0; x < nx - 1; x++) {
            const a = q + y * nx + x;
            id.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
          }
        q += nx * ny;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 4));
    g.setIndex(id);
    alwaysPresent.push(
      addMesh(
        g,
        mat({
          defines: { DISTANT: 1 },
          side: THREE.DoubleSide,
          alphaToCoverage: true,
          uniforms: flagUniforms,
          vertexShader: `in vec4 position;out vec2 vUv;out vec3 vP,vN;out float vC,vG;${GL}
vec3 clothPoint(int k,float i,float u,float v){float n=uB[k].w,l=distance(uA[k].xyz,uB[k].xyz),lf=.235/l,s=(i+.5)/n+(u-.5)*lf;s=clamp(s,.012,.988);vec3 r=ropePoint(k,s),T=normalize(ropePoint(k,min(s+.01,1.))-ropePoint(k,max(s-.01,0.)));
float sd=ha(i+float(k)*17.),g=uFlagWind.w*(.80+.35*sin(uWorldTime*(.9+.4*sd)+sd*40.)),a0=.25+1.05*g*(.8+.4*sd),a1=.45*g+.25*sin(uWorldTime*1.7+sd*9.)*g,ph=sd*6.28;a0=min(a0,1.75);
vec3 W=normalize(uFlagWind.xyz-T*dot(uFlagWind.xyz,T)*.75+vec3(1e-4)),D=vec3(0,-1,0);float h=.285*v,c=abs(a1)<.02?.02:a1;vec3 q=r+h/max(v,1e-3)*(D*(sin(a0+c*v)-sin(a0))/c+W*(cos(a0)-cos(a0+c*v))/c);
vec3 N=normalize(cross(T,mix(D,W,sin(a0))));float w=6.283*(1.05*v-uWorldTime*(1.6+2.2*g)+.35*u)+ph;q+=N*(.034*pow(v,.8)*(.35+g)*sin(w)+.013*v*g*sin(w*2.13+u*5.)+.012*(u-.5)*(u-.5)*sin(ph));q+=T*.020*v*g*sin(w*.7+1.3);return q;}
void main(){int k=int(position.w/10.+.01);float i=position.z,u=position.x,v=position.y;vC=mod(position.w,10.);vUv=position.xy;vP=clothPoint(k,i,u,v);vec3 a=clothPoint(k,i,u+.04,v)-clothPoint(k,i,u-.04,v),b=clothPoint(k,i,u,v+.05)-clothPoint(k,i,u,max(v-.05,0.));vN=normalize(cross(b,a));vG=v;gl_Position=projectVertex(vP);}`,
          fragmentShader: `in vec2 vUv;in vec3 vP,vN;in float vC,vG;uniform sampler2D tCloth;${LIGHTING}
void main(){vec4 t=texture(tCloth,vec2((vC+clamp(vUv.x,.004,.996))/5.,vUv.y));float al=clamp((t.a-.5)/max(fwidth(t.a),.004)+.5,0.,1.);if(al<.02)discard;vec3 a=pow(t.rgb,vec3(2.2))*.92,n=normalize(vN),v=normalize(uEye-vP);if(dot(n,v)<0.)n=-n;if(uMode==1)a=vec3(.62);
float d=dot(n,uSunDirection),tr=max(-d,0.);vec3 c=a*(uS*(max(d,0.)+.55*tr*pow(a,vec3(.35))*1.3)+.92*sky(n)+.25*sky(-n)*a);o=vec4(c,al);}`,
        }),
        1.5
      )
    );
    // the rope
    const nr = 90,
      cp = [],
      ci_ = [];
    let q2 = 0;
    F.forEach((f, k) => {
      for (let i = 0; i <= nr; i++) for (let j = 0; j < 5; j++) cp.push(i / nr, j / 5, k);
      for (let i = 0; i < nr; i++)
        for (let j = 0; j < 5; j++) {
          const a = q2 + i * 5 + j,
            b = q2 + i * 5 + ((j + 1) % 5);
          ci_.push(a, a + 5, b, b, a + 5, b + 5);
        }
      q2 += (nr + 1) * 5;
    });
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cp), 3));
    g2.setIndex(ci_);
    alwaysPresent.push(
      addMesh(
        g2,
        mat({
          defines: { DISTANT: 1 },
          side: THREE.DoubleSide,
          uniforms: flagUniforms,
          vertexShader: `in vec3 position;out vec3 vP,vN;out float vS;${GL}
void main(){int k=int(position.z+.1);float s=position.x;vec3 r=ropePoint(k,s),T=normalize(ropePoint(k,min(s+.01,1.))-ropePoint(k,max(s-.01,0.))),a=normalize(cross(T,vec3(0,1,0))),b=cross(a,T);float t=position.y*6.2832;vN=a*cos(t)+b*sin(t);vP=r+vN*.0042;vS=s*distance(uA[k].xyz,uB[k].xyz)*140.+position.y*5.;gl_Position=projectVertex(vP);}`,
          fragmentShader: `in vec3 vP,vN;in float vS;${LIGHTING}
void main(){vec3 n=normalize(vN);float k=.75+.25*sin(vS*6.283);vec3 a=vec3(.42,.36,.27)*k;o=vec4(a*(uS*max(dot(n,uSunDirection),0.)+sky(n)),1.);}`,
        }),
        1.5
      )
    );
    // the pole, a grey wooden stick, and the two pegs that hold the ropes
    const POLES = [
        [POLE_BASE, [poleTop[0] + 0.004, poleTop[1] + 0.1, poleTop[2] - 0.002], 0.0225, 0.017],
        [PA, [hA[0] - 0.012, hA[1] + 0.05, hA[2] - 0.008], 0.016, 0.0145],
        [PB, [hB[0] + 0.013, hB[1] + 0.05, hB[2] - 0.006], 0.016, 0.0145],
      ],
      mp = [],
      mi = [],
      nv_ = 26;
    let q3 = 0;
    POLES.forEach((_, k) => {
      for (let i = 0; i <= nv_; i++) for (let j = 0; j < 9; j++) mp.push(i / nv_, j / 9, k);
      for (let j = 0; j < 9; j++) mp.push(1, j / 9, k + 10);
      for (let i = 0; i <= nv_; i++)
        for (let j = 0; j < 9; j++) {
          const a = q3 + i * 9 + j,
            b = q3 + i * 9 + ((j + 1) % 9);
          mi.push(a, a + 9, b, b, a + 9, b + 9);
        }
      q3 += (nv_ + 2) * 9;
    });
    const g3 = new THREE.BufferGeometry();
    g3.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mp), 3));
    g3.setIndex(mi);
    POLES.forEach((b, k) => R.uPoles.value[k].set(b[0][0], b[0][2], b[1][1], (b[2] + b[3]) / 2 + 0.001)); // shadow cast on the snow
    alwaysPresent.push(
      addMesh(
        g3,
        mat({
          defines: { DISTANT: 1 },
          side: THREE.DoubleSide,
          uniforms: {
            ...flagUniforms,
            uP0: { value: POLES.map((b) => new THREE.Vector4(...b[0], b[2])) },
            uP1: { value: POLES.map((b) => new THREE.Vector4(...b[1], b[3])) },
          },
          vertexShader: `in vec3 position;out vec3 vP,vN;out vec2 vQ;uniform vec4 uP0[3],uP1[3];${GL}
void main(){bool isTip=position.z>9.;int k=int(mod(position.z,10.)+.1);vec3 a=uP0[k].xyz,b=uP1[k].xyz;float s=position.x,t=position.y*6.2832;vec3 T=normalize(b-a),u=normalize(cross(T,vec3(0,0,1))),w=cross(u,T);vN=isTip?T:u*cos(t)+w*sin(t);float r=mix(uP0[k].w,uP1[k].w,s)+.0016*sin(s*31.+t)+.003*exp(-pow((fract(s*4.7+.2+float(k)*.31)-.5)*9.,2.));vP=mix(a,b,s)+u*.016*sin(s*5.+float(k)*2.)*float(k==0)+(isTip?vec3(0):(u*cos(t)+w*sin(t))*r)+float(k==0)*uFlagWind.xyz*uFlagWind.w*.022*s*s*sin(uWorldTime*3.1);vQ=vec2(s*2.4+float(k)*3.1,position.y);gl_Position=projectVertex(vP);}`,
          fragmentShader: `in vec3 vP,vN;in vec2 vQ;${LIGHTING}
void main(){vec3 n=normalize(vN);float k=valueNoise(vec3(vQ.x*6.,vQ.y*38.,1.))*.6+valueNoise(vec3(vQ.x*30.,vQ.y*90.,4.))*.4,f=smoothstep(.62,.70,valueNoise(vec3(vQ.x*3.,vQ.y*30.,9.)));vec3 a=mix(vec3(.30,.27,.235),vec3(.16,.135,.11),k)*(1.-.5*f);n=normalize(n+.25*(k-.5));o=vec4(a*(uS*max(dot(n,uSunDirection),0.)+sky(n)*2.5),1.);}`,
        }),
        1.5
      )
    );
    // a few stones carried up to wedge the pole, half set in the snow
    const STONES = [
        [0.125, 0.035, 0.105, 1],
        [-0.1, 0.085, 0.1, 2],
        [0.02, 0.145, 0.085, 3],
        [-0.075, -0.105, 0.1, 4],
        [0.085, -0.115, 0.085, 5],
        [0.235, 0.115, 0.065, 6],
        [-0.215, -0.01, 0.07, 7],
        [-0.17, 0.215, 0.05, 8],
        [0.1, 0.255, 0.055, 9],
        [0.2, -0.17, 0.05, 10],
        [-0.02, -0.24, 0.06, 11],
      ],
      gp = [],
      gn = [],
      gi = [];
    for (const [dx, dz, r, g_] of STONES) {
      const I = new THREE.IcosahedronGeometry(1, 7),
        A = I.attributes.position,
        o0 = gp.length / 3,
        x = 6.45 + dx,
        z = -32.45 + dz,
        y = heightAt(x, z) + r * 0.18,
        al = (c) => seededRandom(g_ * 7.3 + c),
        ax = [...Array(7)].map((_, c) => {
          const u = al(c) * 2 - 1,
            w = al(c + 20) * 6.283,
            q = Math.sqrt(1 - u * u);
          return [q * Math.cos(w), u, q * Math.sin(w), 0.62 + 0.3 * al(c + 40)];
        }),
        ec = [1 + 0.35 * al(60), 0.62 + 0.22 * al(61), 0.85 + 0.3 * al(62)];
      for (let i = 0; i < A.count; i++) {
        const p = [A.getX(i), A.getY(i), A.getZ(i)];
        let d = 1.05;
        for (const [a, b, c, h] of ax) {
          const e = p[0] * a + p[1] * b + p[2] * c;
          if (e > 0.05) d = Math.min(d, h / e);
        }
        d *= 1 + 0.03 * Math.sin(p[0] * 9 + g_) * Math.sin(p[1] * 11 + g_ * 2) * Math.sin(p[2] * 10);
        gp.push(x + p[0] * d * r * ec[0], y + p[1] * d * r * ec[1], z + p[2] * d * r * ec[2]);
        gi.push(o0 + i);
      }
    }
    const g4 = new THREE.BufferGeometry();
    g4.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gp), 3));
    g4.setIndex(gi);
    g4.computeVertexNormals();
    alwaysPresent.push(
      addMesh(
        g4,
        mat({
          defines: { GRAIN: 1, DISTANT: 1 },
          side: THREE.DoubleSide,
          uniforms: { tGr: { value: tGr } },
          vertexShader: `in vec3 position,normal;out vec3 vP,vN;void main(){vP=position;vN=normal;gl_Position=projectVertex(position);}`,
          fragmentShader: `in vec3 vP,vN;${LIGHTING}
${ROCK_FRAGMENT.match(/#ifdef GRAIN\n([\s\S]*?)#endif/)[1]}
void main(){vec3 n=normalize(vN);if(dot(n,uEye-vP)<0.)n=-n;float k=valueNoise(vP*60.);n=normalize(n+.30*(vec3(valueNoise(vP*85.),valueNoise(vP*85.+7.),valueNoise(vP*85.+13.))-.5));float snowCover=smoothstep(.80,.90,normalize(vN).y+.55*(valueNoise(vP*19.)-.5)+.10*(k-.5));vec3 a=mix(vec3(.21,.165,.125)*(.55+.9*valueNoise(vP*31.))*(.8+.4*k),vec3(.86,.88,.90),snowCover);if(uMode==1)a=vec3(.62);o=vec4(a*(uS*(.80*max(dot(n,uSunDirection),0.)+.10*snowCover)+sky(n)*2.2),1.);}`,
        }),
        1.4
      )
    );
    R.F = F;
  }

  /* ---------- north: what the ridge was hiding, below the filmed line; nothing sticks out above ---------- */
  const layers = [],
    rad_ = Math.PI / 180;
  for (const [nm, layerOrder] of [
    ['backdrop', -8.8],
    ['right', -8.75],
    ['left', -8.45],
  ]) {
    const j = await loadJSON(nm + '.json'),
      t = await combineAlpha(nm + '.webp'),
      ds = [];
    for (let a = 0; a <= 12; a++)
      for (let e = 0; e <= 8; e++) {
        const az = lerpValue(j.az[0], j.az[1], a / 12) * rad_,
          el = lerpValue(j.el[0], j.el[1], e / 8) * rad_;
        ds.push(vv().set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)));
      }
    const layerMesh = addMesh(
      gridMesh(120, 80),
      mat({
        ...FADE,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { tM: { value: t } },
        vertexShader: `in vec3 position;out vec2 vUv;${DIR}
void main(){vUv=position.xy;gl_Position=projectVertex(${C}+dirAE(mix(${fl(j.az[0])},${fl(j.az[1])},vUv.x),mix(${fl(j.el[1])},${fl(j.el[0])},vUv.y))*2600.);}`,
        fragmentShader: `in vec2 vUv;uniform sampler2D tM;void main(){vec4 t=texture(tM,vUv);if(t.a<.004)discard;o=vec4(uMode==1?mix(vec3(.30,.36,.45),vec3(.13,.16,.21),smoothstep(-40.,12.,mix(${fl(j.el[1])},${fl(j.el[0])},vUv.y))):hdr(t.rgb)*uDistanceGain,t.a);}`,
      }),
      layerOrder
    );
    layerMesh.userData.ds = ds;
    layers.push(layerMesh);
    (nm === 'backdrop' ? alwaysPresent : terrainMeshes).push(layerMesh);
  }

  /* ---------- snow clouds: noise texture ---------- */
  const tCloudNoise = (() => {
    const n = 256,
      a = new Uint8Array(n * n * 4),
      g = [0, 1, 2, 3].map((c) => {
        const r = new Float32Array(n * n);
        let am = 0.5;
        for (let o = 0, f = 4 << (c > 1 ? 1 : 0); o < 5; o++, f *= 2, am *= 0.52) {
          const q = new Float32Array(f * f);
          for (let i = 0; i < f * f; i++) q[i] = seededRandom(i * 1.37 + c * 77.7 + o * 991.3);
          for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
              const u = (x / n) * f,
                v = (y / n) * f,
                i = Math.floor(u),
                j = Math.floor(v),
                s = u - i,
                t = v - j,
                S_ = s * s * (3 - 2 * s),
                T_ = t * t * (3 - 2 * t),
                h = (a_, b_) => q[(b_ % f) * f + (a_ % f)];
              r[y * n + x] +=
                am *
                ((h(i, j) * (1 - S_) + h(i + 1, j) * S_) * (1 - T_) +
                  (h(i, j + 1) * (1 - S_) + h(i + 1, j + 1) * S_) * T_);
            }
        }
        return r;
      });
    for (let i = 0; i < n * n; i++)
      for (let c = 0; c < 4; c++) a[i * 4 + c] = clampValue(g[c][i] * 1.25 - 0.1) * 255;
    const t = dataTexture(a, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  })();
  R.tCloudNoise = tCloudNoise;

  /* ---------- the climber's path ---------- */
  const PATH_POINTS = [
      [1.2, -10.0],
      [1.26, -11.8],
      [1.06, -13.2],
      [0.98, -14.8],
      [1.08, -16.4],
      [1.3, -18.0],
      [1.52, -19.6],
      [1.82, -21.2],
      [2.12, -22.8],
      [2.5, -24.6],
      [3.02, -26.0],
      [3.72, -27.3],
      [4.46, -28.4],
      [5.02, -29.2],
      [5.36, -29.95],
      [5.47, -30.6],
      [5.51, -31.04],
    ],
    pathDistances = [0];
  for (let i = 1; i < PATH_POINTS.length; i++)
    pathDistances.push(
      pathDistances[i - 1] +
        Math.hypot(PATH_POINTS[i][0] - PATH_POINTS[i - 1][0], PATH_POINTS[i][1] - PATH_POINTS[i - 1][1])
    );
  const path = (R.path = curve(PATH_POINTS.map((p, i) => [pathDistances[i], ...p]))),
    distanceAtZ = (z) => {
      let a = 0,
        b = pathDistances[pathDistances.length - 1];
      for (let i = 0; i < 40; i++) {
        const m = (a + b) / 2;
        if (path(m)[1] > z) a = m;
        else b = m;
      }
      return (a + b) / 2;
    };
  const startDistance = distanceAtZ(-11.8),
    endDistance = pathDistances[pathDistances.length - 1],
    K_ = (endDistance - startDistance) / 20.14,
    walkDistance = curve([
      [29.5, 0],
      [30, 0.035],
      [30.6, 0.13],
      [31.2, 0.36],
      [32, 0.84],
      [33, 1.52],
      [34, 2.25],
      [36, 3.72],
      [38, 5.24],
      [40, 6.86],
      [42, 8.44],
      [43.5, 9.6],
      [45, 10.58],
      [46.5, 11.46],
      [48, 12.5],
      [50, 14.12],
      [52, 15.76],
      [53.5, 16.95],
      [55, 18.02],
      [56, 18.68],
      [57, 19.33],
      [57.7, 19.73],
      [58.4, 20.01],
      [59.0, 20.115],
      [59.6, 20.14],
      [200, 20.14],
    ]);
  R.distanceAlongPath = (T) =>
    T <= 29.5 ? startDistance : T >= 59.6 ? endDistance : startDistance + walkDistance(T) * K_; // no stop, no jump, at the pace of the video
  /* body heading: it follows the track, then turns to the valley, then follows the jets */
  const pathHeading = (s) => {
    const [x0, z0] = path(Math.max(0, s - 0.35)),
      [x1, z1] = path(Math.min(endDistance, s + 0.75));
    return Math.atan2(x1 - x0, z0 - z1);
  };
  R.heading = (T) => {
    let c = 0;
    for (const d of [-0.6, -0.3, 0, 0.3, 0.6]) c += pathHeading(R.distanceAlongPath(T + d)) / 5;
    c *= smoothStep(30, 32, T);
    return (
      lerpValue(c, -0.95, smoothStep(58.6, 62.0, T)) +
      smoothStep(81.6, 83.6, T) * 1.75 -
      smoothStep(96, 104, T) * 1.62
    );
  };
  const smoothedGroundHeight = (x, z) => {
    let s = 0;
    for (const [a, b] of [
      [0, 0],
      [0.22, 0],
      [-0.22, 0],
      [0, 0.25],
      [0, -0.25],
      [0.1, -0.45],
      [-0.1, 0.45],
    ])
      s += heightAt(x + a, z + b);
    return s / 7;
  };

  /* ---------- gaze ---------- */
  const GAZE = curve([
    [29.96, -1.36, 6.9, 0.7],
    [30.7, 0.4, 6.6, 0.5],
    [31.8, 6.5, 6.2, 0.1],
    [32.6, 6.0, 1, -0.3],
    [33.5, 4, -19, -0.7],
    [34.5, 7, -55, -1.1],
    [35.3, 6.5, -68, -0.2],
    [36.0, 5, -65, 0.5],
    [36.9, 4.5, -36, 0.4],
    [37.9, 7.5, -3, 0.1],
    [38.9, 10.5, 4.5, -0.3],
    [40.6, 11.5, 5, 0.4],
    [41.6, 6, -8, 0.2],
    [42.6, 2, -21, 0.6],
    [43.5, -8, -14, 0.5],
    [44.3, -34, -8.5, -1.0],
    [45.2, -53, -8.5, -1.4],
    [46.5, -57, -9.5, -0.3],
    [47.5, -34, -7, 0.5],
    [48.4, 8, -1, 0.5],
    [49.6, 23, 4.5, 0.2],
    [51.2, 26, 3, -0.3],
    [52.4, 25, -14, -0.5],
    [53.5, 24, -24, 0.3],
    [54.6, 18, 2, 0.3],
    [55.4, 13, 6, -0.2],
    [56.2, 9, -36, -0.6],
    [56.8, 9, -58, 0.2],
    [57.4, 12, -44, 0.5],
    [58.3, 22, 1, 0.4],
    [59.1, 27, 11, -0.2],
    [60.1, 18, 9, -0.6],
    [61.2, -18, -2, -1.4],
    [62.4, -47, -9, -1.0],
    [63.8, -60, -12.5, 0],
    [64.6, -58, -9.5, 0.2],
    [65.2, -38, -4, -1],
    [66.0, -20, -1.5, -0.6],
    [67.6, -12, 0.5, 0.2],
    [69.4, -14, 2.2, 0.5],
    [70.8, -30, 3.8, 1.4],
    [72.0, -51, 2.5, 1.4],
    [73.6, -62, -3.5, 0.4],
    [75.6, -65, -8.5, 0],
    [78.45, -65.5, -5, 0],
    [78.9, -70, 1.5, 0.6],
    [80.4, -71.5, 3, 0],
    [81.0, -69, 4, -0.4],
    [81.7, -46, 7.5, -2.2],
    [82.4, -6, 10, -2.6],
    [83.0, 27, 11, -1.8],
    [83.36, 42, 9.5, -0.8],
    [83.58, 46, -10, 4],
    [83.88, 59, -40, 2.4],
    [84.42, 66, -51, 0.8],
    [84.8, 66, -54, 0.2],
    [85.12, 65, -51, -0.3],
    [85.62, 53, -9, -0.8],
    [86.05, 47.5, 2.5, 0.3],
    [86.7, 48, 3.5, -0.5],
    [87.7, 50, 3, 0.2],
    [88.35, 62, -22, 0.3],
    [89.05, 74, -50, -0.5],
    [90.0, 78, -50, 0.2],
    [90.8, 82, -46, 0.4],
    [91.5, 93, -44, 0.8],
    [92.15, 104, -43, 0.4],
    [92.8, 98, -30, -0.6],
    [93.6, 56, 2, -1.4],
    [94.4, 24, 19, -1],
    [96.5, 4, 25, 0.4],
    [99.5, -18, 26, 0.6],
    [102.5, -36, 21, 0],
    [105.5, -47, 12, -0.4],
    [108, -55, 2, 0],
    [110.6, -58, -8, 0.2],
    [112.2, -56, -10, 0],
    [113.4, -47, -23, -0.8],
    [115.6, -45, -24, 0.4],
    [116.9, -49, -14, 0.2],
    [118.2, -56, -3, 0.4],
    [119.7, -43, 3.5, 0.8],
    [121.2, -37, 8, 0.4],
    [122.3, -46, 9, -0.8],
    [123.4, -59, 7.4, -1.0],
    [124.8, -62.5, 6.6, -0.2],
    [126.8, -57, 8, 0.2],
    [130.1, -51, 10, 0],
  ]);
  const EXP = curve([
    [29.96, -0.731],
    [31.6, -0.74],
    [33.4, -0.7],
    [35, -0.62],
    [36.8, -0.72],
    [38.6, -0.84],
    [42, -0.84],
    [43.8, -0.76],
    [45.4, -0.52],
    [46.8, -0.5],
    [48.4, -0.74],
    [52, -0.86],
    [56, -0.84],
    [58.4, -0.72],
    [60.6, -0.62],
    [62.6, -0.44],
    [64.6, -0.38],
    [66, -0.5],
    [69, -0.6],
    [72.4, -0.5],
    [76, -0.42],
    [78.4, -0.42],
    [81, -0.5],
    [82.4, -0.72],
    [83.4, -0.86],
    [84.6, -0.84],
    [88, -0.84],
    [90, -1.12],
    [92.5, -1.05],
    [94.5, -0.75],
    [100, -0.62],
    [108, -0.45],
    [122, -0.42],
    [130, -0.5],
  ]);
  /* shake taken from the video: difference between the gaze and its moving average */
  let VF = null; // momentum of the gaze at the last frame of the video
  const TB = (() => {
    const n = N0,
      a = new Float32Array(n * 6),
      q = new THREE.Quaternion(),
      f = new THREE.Vector3(),
      d = new THREE.Vector3(),
      h = new THREE.Vector3();
    let previousAzimuth = 0;
    for (let i = 0; i < n; i++) {
      q.fromArray(CAM, i * 8).normalize();
      f.set(0, 0, -1).applyQuaternion(q);
      d.set(1, 0, 0).applyQuaternion(q);
      h.set(0, 1, 0).applyQuaternion(q);
      let az = Math.atan2(f.x, -f.z) * 57.2958;
      while (az - previousAzimuth > 180) az -= 360;
      while (az - previousAzimuth < -180) az += 360;
      previousAzimuth = az;
      a[i * 6] = az;
      a[i * 6 + 1] = Math.asin(clampValue(f.y, -1, 1)) * 57.2958;
      a[i * 6 + 2] = Math.atan2(d.y, h.y) * 57.2958;
      for (let c = 0; c < 3; c++) a[i * 6 + 3 + c] = CAM[i * 8 + 4 + c];
    }
    VF = [0, 1, 2].map((c) => ((a[(n - 1) * 6 + c] - a[(n - 4) * 6 + c]) / 3) * 60);
    const s = new Float64Array(6 * (n + 1));
    for (let i = 0; i < n; i++) for (let c = 0; c < 6; c++) s[(i + 1) * 6 + c] = s[i * 6 + c] + a[i * 6 + c];
    const r = new Float32Array(n * 6),
      w = 26;
    for (let i = 0; i < n; i++) {
      const u = Math.max(0, i - w),
        v = Math.min(n, i + w + 1);
      for (let c = 0; c < 6; c++) {
        let m = (s[v * 6 + c] - s[u * 6 + c]) / (v - u);
        if (c < 3) m = a[i * 6 + c] - m;
        else m = a[i * 6 + c] - m;
        r[i * 6 + c] = m;
      }
    }
    return r;
  })();
  const cameraShake = (t, c) => {
    const P = 800,
      a = 960,
      u = (((t - N0) % (2 * P)) + 2 * P) % (2 * P),
      k = a + (u < P ? P - u : u - P) * 1,
      i = Math.min(N0 - 32, Math.max(0, Math.floor(k))),
      f = k - Math.floor(k);
    return lerpValue(TB[i * 6 + c], TB[(i + 1) * 6 + c], f);
  };
  const shock = (R.shock = (T) =>
    T < 83.375 ? 0 : Math.exp(-(T - 83.375) * 1.15) * smoothStep(83.36, 83.42, T));
  const qz = new THREE.Quaternion(),
    qy = new THREE.Quaternion(),
    pz = new THREE.Vector3(),
    ex = new THREE.Vector3(1, 0, 0),
    ey = new THREE.Vector3(0, 1, 0),
    ez = new THREE.Vector3(0, 0, 1),
    rad = Math.PI / 180,
    lastFrameOffset = (N0 - 1) * 8;
  const stepPhase = (R.stepPhase = (T) => (R.distanceAlongPath(T) / 0.6) * Math.PI); // walking phase: half a turn per step
  R.pose = (t) => {
    const T = t / 60,
      s = R.distanceAlongPath(T),
      [x, z] = path(s),
      ma = smoothStep(30, 31.6, T) * (1 - smoothStep(57.0, 59.2, T)),
      f0 = smoothStep(30, 31.6, T),
      stridePhase = stepPhase(T),
      A = lerpValue(0.4, 1, ma),
      ds = smoothStep(58.8, 61.6, T);
    // posture: on the summit, a small side step to face the valley, then the body follows the gaze
    const lean = smoothStep(88.9, 90.4, T) * (1 - smoothStep(92.5, 94.4, T)),
      dx = -0.16 * ds + 0.05 * smoothStep(82, 84, T) - 0.05 * smoothStep(94, 98, T) + 0.3 * lean,
      dz = -0.12 * ds - 0.03 * lean,
      breathing = Math.sin(T * 2 * Math.PI * 0.27) * lerpValue(0.004, 0.009, smoothStep(58, 61, T)),
      ground = smoothedGroundHeight(x + dx - 0.3 * lean, z + dz + 0.03 * lean);
    pz.set(
      x + dx + ma * 0.03 * Math.sin(stridePhase) + 0.02 * (1 - ma) * waveNoise(T * 0.33, 1),
      ground +
        1.98 -
        0.13 * smoothStep(83.36, 83.8, T) * (1 - smoothStep(84.9, 87, T)) -
        0.09 * lean +
        ma * 0.034 * Math.cos(2 * stridePhase - 0.6) +
        breathing +
        0.01 * (1 - ma) * waveNoise(T * 0.41, 2),
      z + dz + 0.02 * (1 - ma) * waveNoise(T * 0.29, 3) + ma * 0.018 * Math.sin(2 * stridePhase)
    );
    if (f0 < 1) {
      const k = 1 - f0;
      pz.x = lerpValue(pz.x, CAM[lastFrameOffset + 4] - 0.036 * (T - 30) * k, k);
      pz.y = lerpValue(pz.y, CAM[lastFrameOffset + 5] + 0.05 * (T - 30), k);
      pz.z = lerpValue(pz.z, CAM[lastFrameOffset + 6] - 0.05 * (T - 30), k);
    }
    const e = shock(T),
      vib = (g, f) => waveNoise(T * f, g) * e,
      momentum = T < 33 ? 0.42 * (1 - Math.exp(-(T - 29.983) / 0.42)) * (1 - smoothStep(30.7, 32.2, T)) : 0,
      [az, el, ro] = GAZE(T).map((v, c) => v + VF[c] * momentum),
      rr = (c) => cameraShake(t, c) * A * f0;
    qz.setFromAxisAngle(
      ey,
      -(az + rr(0) + 0.5 * (1 - ma) * f0 * waveNoise(T * 0.37, 7) + 2.6 * vib(11, 13)) * rad
    )
      .multiply(
        qy.setFromAxisAngle(
          ex,
          (el + rr(1) + 0.35 * (1 - ma) * f0 * waveNoise(T * 0.43, 8) + 3.4 * vib(12, 15)) * rad
        )
      )
      .multiply(qy.setFromAxisAngle(ez, (ro + rr(2) * 0.8 + 2.2 * vib(13, 11)) * rad));
    pz.x += 0.02 * vib(14, 16);
    pz.y += 0.025 * vib(15, 17);
    return { q: qz, p: pz, e: EXP(T) };
  };

  /* ---------- animation ---------- */
  const modules = (R.modules = []);
  const air = (T, tm, e) => {
    uWorldTime.value = tm;
    uShock.value = e;
    const a = Math.min(1, e * 1.6),
      v = 0.34 + 0.16 * waveNoise(tm * 0.35, 21) + 0.1 * waveNoise(tm * 1.1, 22);
    uWind.value.set(lerpValue(0.75, -0.26, a), 0, lerpValue(-0.66, 0.97, a), lerpValue(v, 1.75, e));
    const w = uWind.value,
      l = Math.hypot(w.x, w.z);
    w.x /= l;
    w.z /= l;
  };
  R.updateVisibility = (t, freeView) => {
    // when roaming, the whole relief is always there
    const n = t >= TS,
      r = n || freeView;
    if (!n) {
      R.resetFall?.();
      R.hideJets?.();
      summitUniforms.uPatchActive.value = 0;
      O.mPost.uniforms.uFade.value = 1;
      O.mPost.uniforms.uShockwave.value.w = 0;
      O.rightArmUniforms.uSleeveLength.value = 1;
      if (R.upperArm) O.setVisible(R.upperArm, false);
      air(t / 60, t / 60, 0);
    }
    R.showExtension = r;
    for (const o of extendedObjects) o.visible = n;
    for (const o of terrainMeshes) o.visible = r || o.material === summitMat;
    layers[0].visible = t > 2120; // the far slope seen from the summit: from the start of the path, the main panorama already shows it better
    distantSlope.visible = !freeView && t > 862 && t < 2440;
    for (const o of hide) o.visible = !r;
  };
  R.animate = (t, freeView, climber) => {
    const T = t / 60,
      tm = R.worldTime(T),
      e = shock(T);
    U.uT.value = t;
    U.uFreeView.value = freeView && t >= TS ? 2 : freeView || t >= TS ? 1 : 0;
    {
      const v = (R.viewPose ??= { p: vv(), q: new THREE.Quaternion() });
      if (freeView) {
        v.p.copy(U.uEye.value);
        v.q.setFromRotationMatrix(inverseViewMatrix.copy(U.uV.value).invert());
      } else {
        const c = R.pose(t);
        v.p.copy(c.p);
        v.q.copy(c.q);
      }
      (R.viewMatrix ??= new THREE.Matrix4()).compose(v.p, v.q, unitScale).invert();
    }
    O.mPost.uniforms.uFade.value = freeView ? 1 : 1 - smoothStep(128.2, 129.8, T);
    U.uDistanceGain.value = lerpValue(finalDistanceGain, 0.955, smoothStep(30, 34, T));
    rear.visible = t >= TS || freeView;
    continuation.visible = false;
    U.uDynamicShadowParams.value.w =
      U.uIceAxe.value[1].w =
      U.uBoots.value[1].w =
      U.uBoots.value[3].w =
      U.uArmShadowParams.value.w =
        0;
    O.rightArmUniforms.uSleeveLength.value = 1;
    for (const l of [O.rightArm, O.leftArm, ...O.legs]) O.setVisible(l, false);
    air(T, tm, e);
    for (const m of modules) m.animate?.(t, T, tm, freeView, climber);
  };
  const finalDistanceGain = 2 ** (L.gain[L.gain.length - 1] - 0.066),
    toTarget = new THREE.Vector3(),
    inverseViewMatrix = new THREE.Matrix4(),
    unitScale = new THREE.Vector3(1, 1, 1);
  /* what is out of view is not drawn; near goes before far */
  const inView = (c, r, eye, viewAxis, m) => {
      toTarget.copy(c).sub(eye);
      const d = toTarget.length();
      return (
        d < r * 1.2 ||
        Math.acos(clampValue(toTarget.dot(viewAxis) / d, -1, 1)) < m + Math.asin(Math.min(1, r / d))
      );
    },
    cF = vv().set(6.5, 8.6, -33.4),
    closeUp = alwaysPresent.filter((o) => o.renderOrder > 0),
    visibleSections = [];
  R.sortSections = (l, eye) => {
    visibleSections.length = 0;
    for (const o of l)
      if (o.visible) {
        o.userData.d = o.userData.s.center.distanceTo(eye) - o.userData.s.radius;
        visibleSections.push(o);
      }
    visibleSections.sort((a, b) => a.userData.d - b.userData.d);
    visibleSections.forEach((o, i) => {
      o.renderOrder = i * 1e-4;
    });
  };
  R.beforeRender = (eye, viewAxis, halfFov = 1.02) => {
    uSlopeOffset.value.copy(eye);
    const f = inView(cF, 5.6, eye, viewAxis, halfFov);
    for (const o of closeUp) o.visible = f;
    for (const o of layers)
      if (o.renderOrder === -8.8 || R.showExtension)
        o.visible = o.userData.ds.some((d) => d.dot(viewAxis) > 0.36);
    for (const o of summitSections)
      o.visible = inView(o.userData.s.center, o.userData.s.radius, eye, viewAxis, halfFov + 0.03);
    R.sortSections(summitSections, eye);
    if (R.showExtension) R.adjustPuffs?.(eye, viewAxis);
  };
  R.REFERENCE_EYE = vv().set(5.35, smoothedGroundHeight(5.35, -31.16) + 1.98, -31.16); // the eye at the summit: reference for everything that flies around
  Object.assign(R, { uWind, uWorldTime, uShock, extendedObjects, smoothedGroundHeight, curve, GAZE, EXP });
  const tr = await axeTrail(R);
  modules.push(walk(R), tr, await fighterJets(R), await raiseHand(R));
  const snowflakes = snow(R);
  modules.push(snowflakes, await eagle(R));
  modules.push(makeFall(R));
  return R;
}
