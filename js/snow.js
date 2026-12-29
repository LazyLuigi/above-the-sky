// Blown snow: dust in the air, gust, blast of the sonic boom, distant avalanche.
import { clampValue, smoothStep, lerpValue, curve, waveNoise } from './summit.js';
export function snow(R) {
  const { THREE, U, lightweight, mat, addMesh, LIGHTING } = R.O,
    vv = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
    al = (i) => {
      const s = Math.sin(i * 78.233 + 12.9898) * 43758.5453;
      return s - Math.floor(s);
    };
  const FL = {
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
  };
  /* strength of the blast and distance travelled by the air, tabulated */
  const blastStrength = (T) =>
    (T < 83.36
      ? 0
      : 26 * Math.exp(-(T - 83.36) * 2.1) * smoothStep(83.34, 83.42, T) +
        9 * Math.exp(-(T - 83.36) * 0.55) * smoothStep(83.4, 84.2, T) +
        9 * Math.exp(-(((T - 85.52) / 0.5) ** 2))) +
    3.4 * Math.exp(-(((T - 40.6) / 0.95) ** 2)) +
    2.4 * Math.exp(-(((T - 54.2) / 0.9) ** 2));
  const dN = clampValue(1),
    n = 7801,
    DX = new Float64Array(n + 1),
    DZ = new Float64Array(n + 1),
    VX = new Float64Array(n + 1),
    VZ = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const T = i / 60,
      s = blastStrength(T),
      k = R.timeScale(T),
      a = 1.5 + 0.6 * waveNoise(T * 0.3, 71),
      b = clampValue(s / 6),
      dx = lerpValue(0.78, T > 60 ? -0.42 : 0.8, b),
      dz = lerpValue(-0.62, T > 60 ? 0.9 : -0.6, b),
      v = a + s;
    VX[i] = dx * v * k;
    VZ[i] = dz * v * k;
    DX[i + 1] = DX[i] + VX[i] / 60;
    DZ[i + 1] = DZ[i] + VZ[i] / 60;
  }

  /* ---------- floating grains: a box that follows the eye, stretched by their speed ---------- */
  const FLAKE_COUNT = lightweight ? 2600 : 6000,
    uD = { value: vv() },
    uW = { value: vv() },
    uFlakeDensity = { value: 0 };
  {
    const p = new Float32Array(FLAKE_COUNT * 4 * 4),
      c = new Float32Array(FLAKE_COUNT * 4 * 2),
      id = new Uint32Array(FLAKE_COUNT * 6);
    for (let i = 0; i < FLAKE_COUNT; i++)
      for (let k = 0; k < 4; k++) {
        const o = i * 4 + k;
        p[o * 4] = al(i * 3 + 1);
        p[o * 4 + 1] = al(i * 3 + 2);
        p[o * 4 + 2] = al(i * 3 + 3);
        p[o * 4 + 3] = (i + 0.5) / FLAKE_COUNT;
        c[o * 2] = k & 1 ? 1 : -1;
        c[o * 2 + 1] = k & 2 ? 1 : -1;
      }
    for (let i = 0; i < FLAKE_COUNT; i++)
      id.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 4));
    g.setAttribute('uv', new THREE.BufferAttribute(c, 2));
    g.setIndex(new THREE.BufferAttribute(id, 1));
    R.grains = addMesh(
      g,
      mat({
        ...FL,
        side: THREE.DoubleSide,
        uniforms: { uD, uW, uFlakeDensity, uWorldTime: R.uWorldTime },
        vertexShader: `in vec4 position;in vec2 uv;uniform vec3 uD,uW;uniform float uFlakeDensity,uWorldTime;out vec2 vQ;out float vA;
void main(){float h=position.w,r=h1(vec3(h*917.,3.,7.)),f=.55+.9*r;vec3 B=vec3(13.,7.5,13.),p=position.xyz*B+uD*f;p+=.35*vec3(sin(uWorldTime*(1.3+r)+h*60.),.8*sin(uWorldTime*(1.1+r)+h*91.),cos(uWorldTime*(1.2+r)+h*33.));p.y-=uWorldTime*.22*f;p=uEye+mod(p-uEye,B)-B*.5;p.y+=.3;
vec3 v=uW*f,d=p-uEye;float D=length(d);d/=D;vec3 s=v-d*dot(v,d);float V=length(s);vec3 a=V>1e-3?s/V:vec3(0,1,0),b=normalize(cross(a,d));float t=mix(.0013,.0042,pow(h1(vec3(h*517.,1.,2.)),6.))*(1.+.10*D),L=t+V*.0085;t=max(t,D*.00055);
vA=(h1(vec3(h*331.,5.,1.))<uFlakeDensity?1.:0.)*smoothstep(.55,1.5,D)*smoothstep(6.6,4.2,D)*min(1.,t/L*3.2)*min(1.,.0016/max(D*.00055,.0016)*2.);vQ=uv;if(vA<.003){gl_Position=vec4(2.,2.,2.,1.);vValid=1.;return;}gl_Position=projectVertex(p+a*uv.x*L*1.4+b*uv.y*t*1.4);}`,
        fragmentShader: `in vec2 vQ;in float vA;void main(){float a=vA*smoothstep(1.,.1,length(vQ))*.85;if(a<.01||uMode==1)discard;o=vec4((uS*.42+vec3(.16,.20,.27))*a,a);}`,
      }),
      2.6
    );
    R.extendedObjects.push(R.grains);
  }

  /* ---------- puffs: large shreds of powder ---------- */
  const NB = lightweight ? 90 : 170,
    NAV = lightweight ? 150 : 330,
    NT = NB + NAV,
    gp = new Float32Array(NT * 4 * 4),
    gc = new Float32Array(NT * 4 * 4),
    gB = new THREE.BufferGeometry(),
    idx = new Uint16Array(NT * 6);
  for (let i = 0; i < NT; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  gB.setAttribute('position', new THREE.BufferAttribute(gp, 4).setUsage(THREE.DynamicDrawUsage));
  gB.setAttribute('uv', new THREE.BufferAttribute(gc, 4).setUsage(THREE.DynamicDrawUsage));
  gB.setIndex(new THREE.BufferAttribute(idx, 1));
  const puffMaterial = mat({
    ...FL,
    side: THREE.DoubleSide,
    uniforms: { tB: { value: R.tCloudNoise } },
    vertexShader: `in vec4 position,uv;out vec4 vQ;out vec3 vP;out float vA;void main(){vQ=uv;vA=position.w;vP=position.xyz;gl_Position=projectVertex(position.xyz);}`,
    fragmentShader: `in vec4 vQ;in vec3 vP;in float vA;uniform sampler2D tB;void main(){if(uMode==1)discard;float g=fract(vQ.z),r=length(vQ.xy);if(r>1.)discard;vec2 q=vQ.xy*.16+vec2(g*7.31,g*3.77);vec4 a=texture(tB,q+vQ.w*.02),b=texture(tB,q*2.7+a.rg*.10-vQ.w*.05);float n=a.r*.45+b.g*.35+b.b*.20,k=smoothstep(.20+.38*r*r,.78,n+.22*(1.-r))*smoothstep(1.,.55,r);float A=k*vA;if(A<.004)discard;
float D=length(vP-uEye);A*=smoothstep(.35,1.6,D);float lo=step(40.,D),h=smoothstep(-160.,40.,vP.y+vP.x*.0);vec3 c=mix(uS*(.24+.30*(n-.3))+vec3(.21,.26,.34),mix(vec3(.20,.245,.315),uS*.30+vec3(.18,.22,.28),h)*(.72+.75*(n-.2)),lo);o=vec4(c*A,A);}`,
  });
  R.puffs = addMesh(gB, puffMaterial, 1.8);
  R.extendedObjects.push(R.puffs);
  const PUFFS = Array.from({ length: NB }, (_, i) => {
    const r = (k) => al(i * 7.13 + k * 31.7),
      a = i < NB * 0.72;
    if (a) {
      const x = 3.2 + 8.5 * r(1),
        z = -37.1 + 8.5 * r(2);
      return {
        t: (i % 3 ? 83.36 + 0.5 * r(3) ** 1.6 : 85.04 + 0.8 * r(3)) + Math.hypot(x - 5.35, z + 31.16) * 0.012,
        x,
        z,
        h: 0.05 + 1.3 * r(4) ** 2,
        lifetime: 1.0 + 2.6 * r(5),
        v: 0.28 + 0.5 * r(6),
        m: 1.4 + 2.8 * r(7),
        s: 0.7 + 0.9 * r(8),
        g: r(9),
        a: (0.55 + 0.45 * r(10)) * (i % 3 ? 0.62 : 0.9),
        wx: -0.42 + 0.5 * (r(11) - 0.5),
        wz: 0.9,
      };
    }
    // powder torn off the ridge by a gust, ahead of him, during the climb
    const g_ = i % 5 < 3,
      u = r(2),
      z = g_ ? -29 + 7 * u : -31.6 + 1.6 * u,
      x = R.heightAt ? (g_ ? 2.4 + (-23 - z) * 0.55 : 5.2) + 1.6 * (r(1) - 0.35) : 0;
    return {
      t: (g_ ? 40.0 : 53.6) + 1.5 * r(3),
      x,
      z,
      h: 0.02 + 0.35 * r(4),
      lifetime: 0.9 + 1.1 * r(5),
      v: 0.55 + 0.5 * r(6),
      m: 0.12 + 0.22 * r(7),
      s: 0.16 + 0.26 * r(8),
      g: r(9),
      a: g_ ? 0.13 + 0.1 * r(10) : 0.07,
      wx: 0.85,
      wz: -0.45,
    };
  });
  // small puffs where the ice axe hits and ploughs
  for (const [i, [t, x, , z, f]] of (R.axeImpacts ?? []).entries())
    for (let k = 0; k < 3; k++) {
      const r = (c) => al(i * 3.17 + k * 41.3 + c * 9.1 + 77);
      PUFFS.push({
        t: t + 0.03 * k,
        x: x + 0.16 * (r(1) - 0.5),
        z: z + 0.16 * (r(2) - 0.5),
        h: 0.02,
        lifetime: 0.55 + 0.8 * r(3),
        v: 0.2 + 0.2 * r(4),
        m: 0.22 + 0.4 * r(5),
        s: 0.05 + 0.1 * r(6) * f,
        g: r(7),
        a: (0.42 + 0.45 * r(8)) * f,
        wx: 0.75 + 0.7 * (r(9) - 0.5),
        wz: 0.25 + 0.8 * (r(10) - 0.5),
      });
    }
  /* avalanche triggered by the boom, on the great face opposite: path in azimuth and height, 2.4 km away */
  const rad = Math.PI / 180,
    referenceEye = R.REFERENCE_EYE.clone(),
    dirA = (az, el, d, o) =>
      o
        .set(
          Math.cos(el * rad) * Math.sin(az * rad),
          Math.sin(el * rad),
          -Math.cos(el * rad) * Math.cos(az * rad)
        )
        .multiplyScalar(d)
        .add(referenceEye),
    T1 = 93.5;
  const AVALANCHE_PATHS = [
      {
        d: 0,
        v: 1,
        w: 1.5,
        p: curve([
          [0, -31.6, 4.4],
          [0.25, -32.6, 0.6],
          [0.5, -34.6, -3.6],
          [0.75, -36.0, -8.2],
          [1, -38.4, -12.6],
          [1.2, -41, -14.2],
        ]),
      },
      {
        d: 1.5,
        v: 0.88,
        w: 0.9,
        p: curve([
          [0, -29.4, 3.0],
          [0.3, -30.6, -1.4],
          [0.6, -33.6, -6.4],
          [1, -36.2, -12.4],
          [1.2, -36.6, -14.0],
        ]),
      },
      {
        d: 2.6,
        v: 0.8,
        w: 0.7,
        p: curve([
          [0, -34.4, 2.2],
          [0.35, -35.6, -2.6],
          [0.7, -38.2, -7.6],
          [1, -40.6, -12.4],
          [1.2, -43.4, -13.6],
        ]),
      },
    ],
    FR = curve([
      [0, 0],
      [1.2, 0.02],
      [3, 0.11],
      [6, 0.36],
      [9, 0.64],
      [12, 0.88],
      [14.5, 1.0],
      [19, 1.1],
      [30, 1.18],
    ]);
  const AV = Array.from({ length: NAV }, (_, i) => {
    const r = (k) => al(i * 5.77 + k * 17.3 + 400);
    return {
      k: i % 9 < 5 ? 0 : i % 9 < 7 ? 1 : 2,
      f: 1 - r(1) ** 1.5,
      l: r(2) + r(6) - 1,
      g: r(3),
      s: 0.55 + 0.9 * r(4),
      r: r(5),
      n: i,
    };
  });
  const c0 = vv(),
    rightDir = vv(),
    upDir = vv(),
    dv = vv();
  function puffs(T, tm, C, cam) {
    puffMaterial.depthTest = T > 91; // up close, the powder wraps everything: no sharp edge against the snow
    rightDir.set(1, 0, 0).applyQuaternion(cam.q);
    upDir.set(0, 1, 0).applyQuaternion(cam.q);
    dv.set(0, 0, -1).applyQuaternion(cam.q);
    const L = [];
    for (const b of PUFFS) {
      const a = T - b.t;
      if (a < 0 || a > b.lifetime) continue;
      const i = Math.min(n - 1, Math.floor(T * 60)),
        i0 = Math.floor(b.t * 60),
        dx = DX[i] - DX[i0],
        dz = DZ[i] - DZ[i0],
        d = Math.hypot(dx, dz) * b.v,
        u = a / b.lifetime,
        y0 = (b.y0 ??= R.heightAt(b.x, b.z));
      const x = b.x + b.wx * d,
        z = b.z + b.wz * d,
        ym = R.heightAt(x, z);
      L.push([
        x,
        Math.max(y0 + b.h + b.m * a * 0.55, Math.min(ym, y0 + 2) + Math.min(0.3, b.s * 0.7)),
        z,
        b.s * (0.9 + 2.3 * Math.sqrt(a)),
        b.a * smoothStep(0, 0.06, u) * (1 - u) ** 1.3 * (T < 60 ? 1 : 0.92),
        b.g + (b.g > 0.5 ? 0 : 0),
        a,
        1,
      ]);
    }
    if (T > T1 && T < 128)
      for (const q of AV) {
        const c = AVALANCHE_PATHS[q.k],
          a = T - T1 - c.d;
        if (a <= 0) continue;
        const fr = FR(a * c.v),
          f = q.f * fr,
          re = q.f,
          [az, el] = c.p(f),
          pose = smoothStep(0.98, 1.14, f),
          la =
            (0.1 + 1.25 * f ** 0.8 + 1.9 * pose) * c.w * q.l +
            0.16 * Math.sin(f * 23 + q.k * 2) +
            0.1 * waveNoise(a * 0.5 + q.n, 91),
          driftTime = Math.max(0, a - 13),
          sz =
            (0.1 +
              0.34 * Math.sqrt(f) * (0.55 + 0.45 * re) +
              0.3 * pose * smoothStep(0, 9, a - 12) +
              0.012 * driftTime) *
            q.s;
        dirA(az + la - 0.1 * driftTime * q.r, el + sz * 0.45 + 0.03 * driftTime * q.r, 2350, c0);
        L.push([
          c0.x,
          c0.y,
          c0.z,
          sz * rad * 2350,
          (0.2 + 0.62 * re * re) *
            smoothStep(0, 0.02, f) *
            smoothStep(0, 0.9, a) *
            (1 - smoothStep(17, 33, a)) *
            (0.6 + 0.4 * q.r) *
            (1 - 0.55 * smoothStep(0, 0.5, 1 - re) * smoothStep(5, 14, a)),
          q.g,
          a * 0.35 + q.r * 9,
          0,
        ]);
      }
    for (const l of L) l.D = (l[0] - C.x) ** 2 + (l[1] - C.y) ** 2 + (l[2] - C.z) ** 2;
    L.sort((a, b) => b.D - a.D);
    const m = Math.min(L.length, NT);
    for (let i = 0; i < m; i++) {
      const l = L[i],
        pr = smoothStep(0.35, 0.95, ((l[0] - C.x) * dv.x + (l[1] - C.y) * dv.y + (l[2] - C.z) * dv.z) / l[3]),
        an = l[5] * 6.28 + l[6] * 0.12 * (l[5] - 0.5),
        ca = Math.cos(an) * l[3],
        sa = Math.sin(an) * l[3];
      for (let k = 0; k < 4; k++) {
        const u = k & 1 ? 1 : -1,
          v = k & 2 ? 1 : -1,
          x = u * ca - v * sa,
          y = u * sa + v * ca,
          o = (i * 4 + k) * 4;
        gp[o] = l[0] + rightDir.x * x + upDir.x * y;
        gp[o + 1] = l[1] + rightDir.y * x + upDir.y * y;
        gp[o + 2] = l[2] + rightDir.z * x + upDir.z * y;
        gp[o + 3] = l[4] * pr;
        gc[o] = u;
        gc[o + 1] = v;
        gc[o + 2] = l[5];
        gc[o + 3] = l[6];
      }
    }
    gB.setDrawRange(0, m * 6);
    gB.attributes.position.needsUpdate = gB.attributes.uv.needsUpdate = true;
    R.puffs.visible = m > 0;
    nb = m;
    for (let i = 0; i < m; i++) force[i] = gp[i * 16 + 3];
  }
  // with the final view (tall screen, head turned): a shred that spills out of the lens fades as a whole instead of being cut off
  let nb = 0;
  const force = new Float32Array(NT);
  function adjustPuffs(eye, viewAxis) {
    if (!R.puffs.visible) return;
    let c = false;
    for (let i = 0; i < nb; i++) {
      let m = 1;
      for (let k = 0; k < 4; k++) {
        const o = (i * 4 + k) * 4,
          x = gp[o] - eye.x,
          y = gp[o + 1] - eye.y,
          z = gp[o + 2] - eye.z;
        m = Math.min(
          m,
          (x * viewAxis.x + y * viewAxis.y + z * viewAxis.z) / Math.max(1e-3, Math.hypot(x, y, z))
        );
      }
      const a = force[i] * smoothStep(0.19, 0.4, m);
      if (Math.abs(a - gp[i * 16 + 3]) > 1e-4) {
        c = true;
        for (let k = 0; k < 4; k++) gp[(i * 4 + k) * 4 + 3] = a;
      }
    }
    if (c) gB.attributes.position.needsUpdate = true;
  }

  /* ---------- veil: the powder passing right by the eye ---------- */
  const uVeil = { value: new THREE.Vector4() },
    uVeilDrift = { value: new THREE.Vector4() };
  R.veil = addMesh(
    new THREE.PlaneGeometry(2, 2),
    mat({
      ...FL,
      backdrop: true,
      depthTest: false,
      uniforms: { uVeil, uVeilDrift, tB: { value: R.tCloudNoise } },
      vertexShader: `in vec3 position;out vec2 vQ;void main(){vValid=1.;vQ=position.xy;gl_Position=vec4(position.xy,.5,1.);}`,
      fragmentShader: `in vec2 vQ;uniform vec4 uVeil,uVeilDrift;uniform sampler2D tB;void main(){if(uMode==1||uVeil.x<.003)discard;vec2 q=vec2(vQ.x,vQ.y*uL.z);vec2 e=normalize(uVeilDrift.xy+1e-4),r=vec2(dot(q,e),dot(q,vec2(-e.y,e.x)));vec4 a=texture(tB,r*vec2(.13,.27)-vec2(uVeilDrift.z*.21,0.)),b=texture(tB,r*vec2(.31,.90)-vec2(uVeilDrift.z*.63,.3)+a.rg*.07),c=texture(tB,r*vec2(.8,2.9)-vec2(uVeilDrift.z*1.5,.7)+b.rg*.05);float n=a.r*.42+b.g*.34+c.b*.24,k=clamp(uVeil.x*1.5-.72+(n-.40)*1.7*(1.-uVeil.y),0.,1.)*min(uVeil.x*1.6,1.);k=mix(k,1.,uVeil.y);if(k<.004)discard;vec3 h=(uS*(.21+.20*(n-.4))+vec3(.24,.29,.37))*uVeil.z;o=vec4(h*k,k);}`,
    }),
    1.9
  );
  R.extendedObjects.push(R.veil);
  const e0 = vv();
  function animate(t, T, tm, freeView) {
    const cam = R.viewPose,
      C = cam.p.clone(),
      i = clampValue(Math.floor(T * 60), 0, n - 1),
      f = T * 60 - i;
    uD.value.set(lerpValue(DX[i], DX[i + 1], f) % 1300, 0, lerpValue(DZ[i], DZ[i + 1], f) % 1300);
    uW.value.set(VX[i], 0, VZ[i]);
    const s = blastStrength(T),
      e = R.shock(T);
    uFlakeDensity.value =
      T < 62
        ? 0.055 * smoothStep(30, 33, T) +
          0.16 * Math.exp(-(((T - 40.8) / 1.1) ** 2)) +
          0.12 * Math.exp(-(((T - 54.4) / 1) ** 2))
        : lerpValue(0.055, 1, clampValue(e * 1.5)) +
          0.3 * Math.exp(-(((T - 86) / 3) ** 2)) * (T > 83.4 ? 1 : 0);
    puffs(T, tm, C, cam);
    // veil: in shreds, in the blast of the sonic boom
    const b =
      T < 83.36
        ? 0
        : smoothStep(83.36, 83.47, T) *
          (0.92 * Math.exp(-(T - 83.44) * 5.2) +
            0.3 * Math.exp(-(T - 83.44) * 0.9) +
            0.42 * Math.exp(-(((T - 85.52) / 0.45) ** 2))) *
          (1 - smoothStep(86.5, 89, T));
    uVeil.value.set(b, 0, 1, 0);
    e0.set(VX[i], 0, VZ[i]).applyQuaternion(cam.q.clone().invert());
    const pr = Math.abs(e0.z);
    uVeilDrift.value.set(
      e0.x + (T > 60 ? -0.35 : 0.4) * pr,
      0.1 * pr,
      ((T > 60 ? DZ[i] - DX[i] : DX[i]) % 1000) * 0.16,
      0
    );
    R.veil.visible = uVeil.value.x > 0.003;
  }
  R.adjustPuffs = adjustPuffs;
  return { animate, blastStrength };
}
