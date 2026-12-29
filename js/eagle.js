// The golden eagle: sculpted feather by feather, skeleton, gliding and wing beats.
import { clampValue, smoothStep, lerpValue, waveNoise } from './summit.js';
export async function eagle(R) {
  const {
      THREE,
      mat,
      addMesh,
      LIGHTING,
      lightweight,
      image,
      loadJSON,
      decodeBytes,
      u16,
      sunView,
      shadowMap,
      fixedAxes,
      renderer,
      camera,
    } = R.O,
    V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
    rad = Math.PI / 180;
  const [J, tA, tB] = await Promise.all([
    loadJSON('eagle.json'),
    image('eagle_a.webp'),
    image('eagle_b.webp'),
  ]);
  /* ---------- mesh: the right wing is mirrored to make the left one ---------- */
  const lo = J.lo,
    sc = J.hi.map((h, i) => h - lo[i]),
    A_ = J.wing,
    B_ = J.remainder,
    NV = A_.n * 2 + B_.n,
    pos = new Float32Array(NV * 3),
    nor = new Float32Array(NV * 3),
    uv = new Float32Array(NV * 2),
    bones = new Uint8Array(NV * 4),
    tn = new Uint8Array(NV * 4),
    id = new Uint32Array(
      0 +
        (() => {
          const c = (s) => decodeBytes(s.i).byteLength / 2;
          return c(A_) * 2 + c(B_);
        })()
    );
  {
    let o = 0,
      k = 0;
    for (const [s, mir] of [
      [A_, 0],
      [A_, 1],
      [B_, 0],
    ]) {
      const p = u16(s.p),
        n = new Int8Array(decodeBytes(s.nm)),
        w = u16(s.uv),
        q = new Uint8Array(decodeBytes(s.bones)),
        t = new Uint8Array(decodeBytes(s.t)),
        f = u16(s.i),
        sx = mir ? -1 : 1;
      for (let i = 0; i < s.n; i++) {
        const a = o + i;
        pos[a * 3] = sx * (lo[0] + (p[i * 3] / 65535) * sc[0]);
        pos[a * 3 + 1] = lo[1] + (p[i * 3 + 1] / 65535) * sc[1];
        pos[a * 3 + 2] = lo[2] + (p[i * 3 + 2] / 65535) * sc[2];
        let u = n[i * 2] / 127,
          v = n[i * 2 + 1] / 127,
          y = 1 - Math.abs(u) - Math.abs(v);
        if (y < 0) {
          const u0 = u;
          u = (1 - Math.abs(v)) * (u0 >= 0 ? 1 : -1);
          v = (1 - Math.abs(u0)) * (v >= 0 ? 1 : -1);
        }
        const l = Math.hypot(u, y, v);
        nor[a * 3] = (sx * u) / l;
        nor[a * 3 + 1] = y / l;
        nor[a * 3 + 2] = v / l;
        uv[a * 2] = w[i * 2] / 65535;
        uv[a * 2 + 1] = w[i * 2 + 1] / 65535;
        for (let c = 0; c < 4; c++) {
          let b = q[i * 4 + c];
          if (mir && c < 2 && b >= 1 && b <= 4) b += 8;
          bones[a * 4 + c] = b;
          tn[a * 4 + c] = t[i * 4 + c];
        }
      }
      for (let i = 0; i < f.length; i += 3) {
        id[k++] = o + f[i];
        id[k++] = o + f[i + (mir ? 2 : 1)];
        id[k++] = o + f[i + (mir ? 1 : 2)];
      }
      o += s.n;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('boneData', new THREE.BufferAttribute(bones, 4));
  g.setAttribute('tn', new THREE.BufferAttribute(tn, 4, true));
  g.setIndex(new THREE.BufferAttribute(id, 1));
  /* ---------- material ---------- */
  const uM = { value: new THREE.Matrix4() },
    uBones = { value: Array.from({ length: 13 }, () => new THREE.Matrix4()) },
    uFeatherMotion = { value: new THREE.Vector3(1, 0, 0) },
    uTailPivot = { value: V(...J.joints.TAIL) },
    shadowMapSize = lightweight ? 1024 : 2048,
    shadowTarget = shadowMap(shadowMapSize, shadowMapSize),
    uEagleShadowMatrix = { value: new THREE.Matrix4() },
    uni = {
      uM,
      uBones,
      uFeatherMotion,
      uTailPivot,
      uEagleShadowMatrix,
      tEagleShadow: { value: shadowTarget.depthTexture },
      tA: { value: tA },
      tB: { value: tB },
    };
  const SKINNING = `in vec3 position,normal;in vec2 uv;in vec4 boneData,tn;uniform mat4 uM,uBones[13];uniform vec3 uFeatherMotion,uTailPivot;
void applySkinning(out vec3 P,out vec3 N){vec3 p=position,n=normal;int a=int(boneData.x+.5),b=int(boneData.y+.5);float w=boneData.z/255.,f=boneData.w/255.;
if(b==5){if(w>.99){float t=(f*2.-1.)*(uFeatherMotion.x-1.)*.41888,c=cos(t),s=sin(t);vec3 d=p-uTailPivot;p=uTailPivot+vec3(d.x*c+d.z*s,d.y,-d.x*s+d.z*c);}}   // tail fan
else p.y+=f*(a>8?uFeatherMotion.z:uFeatherMotion.y);                                   // bending flight feathers
mat4 M=uBones[a]*(1.-w)+uBones[b]*w;P=(uM*(M*vec4(p,1.))).xyz;N=mat3(uM)*(mat3(M)*n);}
`;
  const m = mat({
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader:
      SKINNING +
      `out vec3 vP,vN;out vec2 vUv;out vec4 vT;void main(){applySkinning(vP,vN);vUv=uv;vT=tn;gl_Position=projectVertex(vP);}`,
    fragmentShader: `in vec3 vP,vN;in vec2 vUv;in vec4 vT;uniform sampler2D tA,tB,tEagleShadow;uniform mat4 uEagleShadowMatrix;${LIGHTING}
float eagleShadow(vec3 P,vec3 n){vec3 q=(uEagleShadowMatrix*vec4(P+n*.006,1.)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.497))))return 1.;float s=0.,a=h1(vec3(gl_FragCoord.xy,uT))*6.283;for(int i=0;i<12;i++){float k=a+float(i)*2.39996,r=sqrt((float(i)+.5)/12.)*.0042;s+=texture(tEagleShadow,q.xy+vec2(cos(k),sin(k))*r).r<q.z-.0022?0.:1.;}return s/12.;}
void main(){vec3 e=normalize(uEye-vP),n0=normalize(vN);bool rear=dot(n0,e)>0.;vec3 n=rear?n0:-n0;vec3 b=texture(tB,vUv).rgb,t=texture(tA,vUv).rgb;vec3 a=pow(t,vec3(2.2))*.6*(.62+.76*vT.x);
bool polished=b.b>.8&&vUv.x>.5&&vUv.y>.25&&vUv.y<.5;                // beak, eye, talons
{vec2 dx=dFdx(vUv),dy=dFdy(vUv);float h0=b.r,hx=texture(tB,vUv+dx).r-h0,hy=texture(tB,vUv+dy).r-h0;vec3 px=dFdx(vP),py=dFdy(vP),r1=cross(py,n),r2=cross(n,px);float de=dot(px,r1);vec3 g=sign(de)*(hx*r1+hy*r2)*(polished?.0003:.0013);n=normalize(abs(de)*n-g+n*1e-12);}
if(uMode==1){a=vec3(.62);n=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(n,e)<0.)n=-n;}
float ao=rear?vT.y:vT.z,oc=mix(1.,min(ao*1.9,1.),.85)*mix(1.,b.g,.75),tr=polished?0.:b.b,d=dot(n,uSunDirection),sh=eagleShadow(vP,rear?n0:-n0);if(!rear&&tr>.12)a=mix(a,vec3(dot(a,vec3(.3,.6,.1)))*vec3(1.12,1.04,.94),.45)*1.35;   // underside of the flight feathers, greyer
vec3 h=normalize(e+uSunDirection);float nh=max(dot(n,h),0.),nv=max(dot(n,e),0.);vec3 directSun=uS*sh;
float diffuseLight=d>.25?d:d>-.25?(d+.25)*(d+.25):0.;                       // down: gradual change into shade
vec3 c=a*(directSun*diffuseLight+uS*max(-d,0.)*tr*vec3(1.05,.74,.48)*.55+sky(n)*oc*1.15+uS*.075*max(.55-n.y,0.)*oc);
c+=polished?directSun*max(d,0.)*(.05*pow(nh,60.)*8.+(vUv.x>.655&&vUv.x<.765?pow(nh,420.)*3.:0.))+sky(reflect(-e,n))*.05*(.2+pow(1.-nv,4.)):directSun*max(d,0.)*(.020*pow(nh,10.)+.05*pow(1.-nv,3.)*a/max(max(a.r,a.g),.02));
// Skylight reflected by the white slope just below the bird.
if(uT>6306.)c+=a*(vec3(.44,.55,.72)+uS*.31)*oc*(.47+.53*max(0.,-n.y)) + vec3(.07,.063,.052)*tr*sh;
c+=a*sky(e)*.5*pow(1.-nv,3.)*oc;float hazeAmount=1.-exp(-length(uEye-vP)*.00012);o=vec4(mix(c,vec3(.20,.25,.32),hazeAmount),1.);}`,
  });
  const eagleMesh = addMesh(g, m, 1.6);
  eagleMesh.visible = false;
  const uShadowProjection = { value: new THREE.Matrix4() },
    eagleShadowScene = new THREE.Scene();
  {
    const o = new THREE.Mesh(
      g,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        uniforms: { ...uni, uP: uShadowProjection },
        vertexShader: `precision highp float;precision highp int;uniform mat4 uP;${SKINNING}void main(){vec3 P,N;applySkinning(P,N);gl_Position=uP*vec4(P,1.);}`,
        fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}`,
      })
    );
    o.frustumCulled = false;
    eagleShadowScene.add(o);
  }

  /* ---------- skeleton: shoulder, elbow, wrist, fingers; angles (elevation, backward sweep, twist) ---------- */
  const JOINTS = J.joints,
    M1 = new THREE.Matrix4(),
    M2 = new THREE.Matrix4(),
    Mi = new THREE.Matrix4().makeScale(-1, 1, 1),
    qe = new THREE.Quaternion(),
    qb = new THREE.Quaternion(),
    qt = new THREE.Quaternion(),
    ex = V(1, 0, 0),
    ey = V(0, 1, 0),
    ez = V(0, 0, 1),
    unitScale = V(1, 1, 1),
    p_ = V();
  const rotateAround = (r, q, P) => {
    p_.set(...P);
    const t = p_.clone().applyQuaternion(q).negate().add(p_);
    return r.compose(t, q, unitScale);
  };
  function wing(a, base) {
    M1.identity();
    [JOINTS.S, JOINTS.E, JOINTS.W, JOINTS.D].forEach((P, i) => {
      const [e, b, t] = a[i];
      qe.setFromAxisAngle(ez, e).multiply(qb.setFromAxisAngle(ey, -b)).multiply(qt.setFromAxisAngle(ex, t));
      M1.multiply(rotateAround(M2, qe, P));
      uBones.value[base + i].copy(M1);
      if (base > 8) uBones.value[base + i].premultiply(Mi).multiply(Mi);
    });
  }
  function pose({ right, left, head, tail, tailSpread, featherFlex }) {
    wing(right, 1);
    wing(left, 9);
    const [y, p, r] = head,
      O = uBones.value,
      eu = (a, b, c) =>
        qe
          .setFromAxisAngle(ey, a)
          .multiply(qb.setFromAxisAngle(ex, b))
          .multiply(qt.setFromAxisAngle(ez, c))
          .clone();
    O[0].identity();
    rotateAround(O[6], eu(y * 0.45, p * 0.4, r * 0.4), JOINTS.NECK);
    O[7].copy(O[6]).multiply(rotateAround(M2, eu(y * 0.55, p * 0.6, r * 0.6), JOINTS.HEAD));
    rotateAround(O[5], eu(...tail), JOINTS.TAIL);
    uFeatherMotion.value.set(tailSpread, ...featherFlex);
  }

  /* ---------- flight ---------- */
  const referenceEye = R.REFERENCE_EYE.clone(),
    dir = (az, el, d) =>
      V(Math.cos(el * rad) * Math.sin(az * rad), Math.sin(el * rad), -Math.cos(el * rad) * Math.cos(az * rad))
        .multiplyScalar(d)
        .add(referenceEye);
  const path = (P_) => {
    const n = P_.length,
      h = [],
      t = P_.map((q) => q[0]),
      X = P_.map((q) => dir(q[1], q[2], q[3]));
    for (let i = 0; i < n - 1; i++) h.push(t[i + 1] - t[i]);
    const M = [0, 1, 2].map((c) => {
      const y = X.map((v) => v.getComponent(c)),
        a = new Array(n).fill(0),
        b = new Array(n).fill(0),
        m_ = new Array(n).fill(0);
      for (let i = 1; i < n - 1; i++) {
        const r = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]),
          w = 2 * (h[i] + h[i - 1]) - h[i - 1] * a[i - 1];
        a[i] = h[i] / w;
        b[i] = (r - h[i - 1] * b[i - 1]) / w;
      }
      for (let i = n - 2; i > 0; i--) m_[i] = b[i] - a[i] * m_[i + 1];
      return { y, m_ };
    });
    return (x, r) => {
      let i = 0;
      while (i < n - 2 && x > t[i + 1]) i++;
      const H_ = h[i],
        u = (t[i + 1] - x) / H_,
        v = (x - t[i]) / H_;
      for (let c = 0; c < 3; c++) {
        const { y, m_ } = M[c];
        r.setComponent(
          c,
          u * y[i] + v * y[i + 1] + (((u ** 3 - u) * m_[i] + (v ** 3 - v) * m_[i + 1]) * H_ * H_) / 6
        );
      }
      return r;
    };
  };
  const keyframeSeries = (K) => (T) => {
    let i = 0;
    while (i < K.length - 2 && T > K[i + 1][0]) i++;
    return lerpValue(K[i][1], K[i + 1][1], smoothStep(K[i][0], K[i + 1][0], T));
  };
  // f: wing beats; r: bank towards the climber, in degrees; w: headwind strength; c: added heading
  // A descending glide across the cornice. The second pass uses the same
  // skinning, sun, self-shadow and individually bending primaries as the first.
  const ledgePass = {
    a: 105.1,
    b: 112.53,
    w: 0.012,
    c: (t, out) => R.ledge.flight(t, out),
    f: [
      [106.35, 107.32],
      [109.02, 110.12],
    ],
    r: keyframeSeries([
      [105, 0],
      [107, 6],
      [108.38, 11],
      [108.85, 27],
      [109.16, 42],
      [110, 18],
    ]),
  };
  const FLIGHTS = [
    {
      a: 64.0,
      b: 83.4,
      c: path([
        [63.4, 16, -17, 86],
        [64.6, 8, -13, 64],
        [66.0, 0, -8.5, 43],
        [67.2, -7, -3.6, 25],
        [68.3, -13, 0.6, 13.5],
        [69.4, -22, 4.2, 6.2],
        [70.5, -37, 6.2, 3.55],
        [71.5, -56, 5.6, 3.55],
        [72.6, -72, 1.2, 7.6],
        [74.2, -76, -5, 23],
        [76.0, -71.5, -7.5, 48],
        [78.4, -65, -7.2, 88],
        [83.4, -55, -4.5, 170],
      ]),
      f: [
        [63.9, 66.0],
        [66.3, 69.75],
        [71.15, 73.3],
        [74.0, 75.7],
        [77.0, 78.4],
      ],
      r: keyframeSeries([
        [64, 0],
        [67, 4],
        [68.6, 12],
        [70.1, 31],
        [71.3, 27],
        [72.6, 8],
        [74, -8],
        [76, 0],
      ]),
    },
    // it comes back head-on, into the wind, turns in front of the climber and leaves for the horizon
    {
      a: 116.5,
      b: 130.1,
      w: 0.1,
      c: path([
        [116.4, 16.8, 15.97, 51.5],
        [117.2, 13.8, 15.38, 44.33],
        [118.0, 9.8, 14.53, 37.45],
        [118.8, 4.8, 13.53, 30.86],
        [119.6, -1.6, 12.57, 24.54],
        [120.4, -9.5, 11.56, 18.51],
        [121.0, -17.0, 10.7, 14.41],
        [121.4, -23.8, 10.07, 11.94],
        [121.8, -31.6, 9.53, 9.56],
        [122.2, -41.4, 9.09, 7.28],
        [122.6, -60.1, 8.21, 6.97],
        [123.0, -68.3, 7.68, 9.37],
        [123.4, -71.8, 7.37, 12.11],
        [123.8, -73.6, 7.15, 15.04],
        [124.2, -74.7, 7.0, 18.13],
        [125.1, -76.0, 6.8, 25.74],
        [126.0, -76.1, 6.73, 34.24],
        [126.9, -75.7, 6.66, 43.17],
        [127.8, -75.0, 6.6, 52.4],
        [128.7, -74.1, 6.59, 61.97],
        [129.6, -73.3, 6.6, 71.81],
        [130.5, -72.4, 6.6, 81.72],
        [131.4, -71.5, 6.6, 91.7],
      ]),
      f: [
        [116.8, 118.9],
        [119.3, 121.75],
        [123.2, 125.0],
        [126.0, 127.6],
        [128.9, 130.2],
      ],
      r: keyframeSeries([
        [116, 2],
        [120.6, 4],
        [121.6, -6],
        [122.35, -36],
        [122.9, -26],
        [123.8, -8],
        [126, -4],
        [130, 3],
      ]),
    },
  ];
  const A = V(),
    B = V(),
    C = V(),
    X = V(),
    Y = V(),
    Z = V(),
    H = V();
  function animate(t, T) {
    const v =
      T >= 105.1 && R.ledge ? (T < 112.53 ? ledgePass : null) : FLIGHTS.find((q) => T >= q.a && T <= q.b);
    eagleMesh.visible = !!v;
    if (!v) return;
    const e = 0.1;
    v.c(T, A);
    v.c(T - e, B);
    v.c(T + e, C);
    Z.subVectors(B, C);
    const speed = Z.length() / (2 * e);
    Z.normalize();
    // it works its way upwind: the body points between its track and the wind
    const wind = R.uWind.value,
      cam = R.pose(t).p.clone();
    Z.multiplyScalar(-speed)
      .add(V(-wind.x * (v.w ?? 1) * 6.5, 0, -wind.z * (v.w ?? 1) * 6.5))
      .normalize()
      .multiplyScalar(-1);
    Z.y *= 0.55;
    Z.normalize();
    // it banks towards the climber, who sees its back, wings spread
    H.subVectors(cam, A);
    H.y = 0;
    H.normalize();
    const ro = (v.r(T) + 6.0 * waveNoise(T * 0.9, 81)) * rad;
    Y.set(0, Math.cos(ro), 0).addScaledVector(H, Math.sin(ro));
    Y.addScaledVector(Z, -Y.dot(Z)).normalize();
    X.crossVectors(Y, Z);
    uM.value.makeBasis(X, Y, Z).setPosition(A);
    let flapWeight = 0,
      flapPhase = 0;
    for (const [a, b] of v.f) {
      const w = smoothStep(a, a + 0.35, T) * smoothStep(b, b - 0.45, T);
      if (w > 0) {
        flapWeight = w * (0.93 + 0.09 * waveNoise(T * 1.3, 88));
        flapPhase = (T - a) * 2 * Math.PI * 2.5;
      }
    }
    A.addScaledVector(
      Y,
      0.042 * flapWeight * Math.cos(flapPhase) + (1 - flapWeight) * 0.05 * waveNoise(T * 0.8, 89)
    );
    const tg =
      0.05 * flapWeight * Math.sin(flapPhase + 0.6) + (1 - flapWeight) * 0.045 * waveNoise(T * 1.1, 90);
    Z.addScaledVector(Y, tg).normalize();
    Y.crossVectors(Z, X).normalize();
    uM.value.makeBasis(X, Y, Z).setPosition(A);
    const r = cam.sub(A),
      D = r.length(),
      tx = r.dot(X),
      ty = r.dot(Y),
      tz = r.dot(Z),
      headYaw = clampValue(-Math.atan2(tx, -tz), -1.15, 1.15),
      headPitch = clampValue(Math.atan2(ty, Math.hypot(tx, tz)), -0.6, 0.6),
      gazeWeight = smoothStep(26, 12, D);
    const s = (k) => Math.sin(flapPhase - k),
      wingFold = flapWeight * Math.pow(Math.max(0, Math.cos(flapPhase)), 1.4),
      o1 = waveNoise(T * 0.7, 84),
      o2 = waveNoise(T * 0.9, 85),
      o3 = waveNoise(T * 1.6, 83),
      glideWeight = 1 - flapWeight;
    const bySide = (q) => [
      [
        (lerpValue(9, 9, flapWeight) + 31 * flapWeight * s(0) + glideWeight * (3.4 * o1 + 3.0 * q * o2)) *
          rad,
        (-2 + 9 * wingFold + glideWeight * 3.0 * o1) * rad,
        (-3 - 9 * flapWeight * Math.cos(flapPhase) * -1 + glideWeight * 2.8 * q * o3) * rad,
      ],
      [
        (-3 + 11 * flapWeight * s(0.7) - 6 * wingFold) * rad,
        (4 - 24 * wingFold + glideWeight * 3.0 * o2) * rad,
        0,
      ],
      [
        (-3.5 + 15 * flapWeight * s(1.15) - 10 * wingFold + glideWeight * 2.6 * o3) * rad,
        (3 + 36 * wingFold + glideWeight * 4 * o1) * rad,
        (-1 + 8 * wingFold + glideWeight * 3.6 * q * o2) * rad,
      ],
      [(3 + 9 * flapWeight * s(1.5)) * rad, (2 + 10 * wingFold) * rad, 0],
    ];
    const featherBend = (q) =>
      0.014 +
      glideWeight * 0.019 * waveNoise(T * 3.1 + q, 86) -
      0.05 * flapWeight * Math.cos(flapPhase - 0.35);
    pose({
      right: bySide(1),
      left: bySide(-1),
      head: [headYaw * gazeWeight * 0.92, headPitch * gazeWeight * 0.8 + 0.04, -ro * 0.35],
      tail: [0.09 * o2, 0.07 * o1 - 0.06 * flapWeight * s(0.4), 0.24 * o2 + 0.25 * ro * glideWeight],
      tailSpread: 0.82 + 0.3 * waveNoise(T * 0.5, 87) + 0.25 * smoothStep(12, 5, D),
      featherFlex: [featherBend(0), featherBend(3)],
    });
    sunView(uEagleShadowMatrix.value, fixedAxes, A, 1.25, 1.25, 1.6, 1.6);
    uShadowProjection.value.copy(uEagleShadowMatrix.value);
    renderer.setRenderTarget(shadowTarget);
    renderer.clear();
    renderer.render(eagleShadowScene, camera);
    renderer.setRenderTarget(null);
    R.eagleDistance = D;
    (R.eaglePosition ??= V()).copy(A);
  }
  R.extendedObjects.push(eagleMesh);
  return { animate };
}
