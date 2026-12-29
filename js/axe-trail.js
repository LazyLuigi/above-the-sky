// The fall of the ice axe, simulated beforehand: a rigid body on snow that packs, gives way and is pushed to the sides.
// The patch of snow it crosses replaces the summit relief: each point takes its final height the moment the axe reaches it.
import { clampValue, smoothStep, lerpValue } from './summit.js';
export async function axeTrail(R) {
  const {
      THREE,
      U,
      lightweight,
      mat,
      addMesh,
      dataTexture,
      loadJSON,
      pixels,
      image,
      decodeBytes,
      fl,
      toHalfFloats,
      LIGHTING,
    } = R.O,
    { heightAt, summitUVAt, summitFragment, summitUniforms } = R;
  const [J, H, tIndirect] = await Promise.all([
      loadJSON('axe-trail.json'),
      pixels('axe-trail_h.png'),
      image('axe-trail_o.webp', { skipMipmaps: true }),
    ]),
    [PX, PZ, PD, NX, NZ, lo, hi] = J.patch,
    [t0, dt0] = J.t;
  // relief before and after the slide, times of passage
  const f = new Float32Array(NX * NZ * 4);
  for (let k = 0; k < NX * NZ; k++) {
    const a = k * H.stride,
      b = (k + NX * NZ) * H.stride,
      h = (o) => lo + ((hi - lo) * (H.data[o] * 256 + H.data[o + 1])) / 65535;
    f[k * 4] = h(a);
    f[k * 4 + 1] = h(b);
    f[k * 4 + 2] = (H.data[a + 2] / 255) * dt0;
    f[k * 4 + 3] = H.data[b + 2] / 255 + 84.4 - t0;
  }
  const tH_ = dataTexture(toHalfFloats(f), NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType),
    uTrailTime = { value: -9 },
    uTr = { tTrailHeight: { value: tH_ }, tTrailOcclusion: { value: tIndirect }, uTrailTime },
    L = NX * PD,
    W = NZ * PD;
  const trailHeightShader = `uniform sampler2D tTrailHeight;uniform float uTrailTime;float surfaceDisplacement(vec2 q){vec4 a=textureLod(tTrailHeight,q,0.);return mix(a.g*smoothstep(a.a-.012,a.a+.045,uTrailTime),a.r,smoothstep(a.b-.02,a.b+.07,uTrailTime));}`;
  const gridStep = lightweight ? 3 : 2,
    nx = Math.floor(NX / gridStep) + 1,
    nz = Math.floor(NZ / gridStep) + 1,
    pos = new Float32Array(nx * nz * 3),
    uv = new Float32Array(nx * nz * 2),
    id = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let j = 0, q = 0; j < nz; j++)
    for (let i = 0; i < nx; i++, q++) {
      const x = PX + (L * i) / (nx - 1),
        z = PZ + (W * j) / (nz - 1),
        [u, v] = summitUVAt(x, z);
      pos[q * 3] = x;
      pos[q * 3 + 1] = heightAt(x, z);
      pos[q * 3 + 2] = z;
      uv[q * 2] = u;
      uv[q * 2 + 1] = v;
    }
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const q = j * nx + i;
      id[k++] = q;
      id[k++] = q + nx;
      id[k++] = q + 1;
      id[k++] = q + 1;
      id[k++] = q + nx;
      id[k++] = q + nx + 1;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(id, 1));
  const part = addMesh(
    g,
    mat({
      defines: { DISTANT: 1 },
      side: THREE.DoubleSide,
      uniforms: { ...summitUniforms, ...uTr },
      vertexShader: `in vec3 position;in vec2 uv;out vec2 vUv,vT;out vec3 vP;${trailHeightShader}
void main(){vUv=uv;vT=(position.xz-vec2(${fl(PX)},${fl(PZ)}))/vec2(${fl(L)},${fl(W)});vP=position;vP.y+=surfaceDisplacement(vT);gl_Position=projectVertex(vP);}`,
      fragmentShader: summitFragment
        .replace('/*PIECE*/', 'in vec2 vT;uniform sampler2D tTrailOcclusion;' + trailHeightShader)
        .replace(
          '/*TRACE*/',
          `{vec2 e=vec2(1.)/vec2(${NX}.,${NZ}.);float hx=(surfaceDisplacement(vT+vec2(e.x,0.))-surfaceDisplacement(vT-vec2(e.x,0.)))/${fl(2 * PD)},hz=(surfaceDisplacement(vT+vec2(0.,e.y))-surfaceDisplacement(vT-vec2(0.,e.y)))/${fl(2 * PD)};vec4 a=textureLod(tTrailHeight,vT,0.);float k=smoothstep(a.b-.02,a.b+.07,uTrailTime),k1=smoothstep(a.a-.012,a.a+.045,uTrailTime);vec2 o2=texture(tTrailOcclusion,vec2(vT.x,vT.y*.5)).rg,o1=mix(vec2(1.),texture(tTrailOcclusion,vec2(vT.x,.5+vT.y*.5)).rg,k1),oo=mix(o1,o2,k);
vec3 m=normalize(n/max(n.y,.2)-vec3(hx,0.,hz));float c0=max(dot(n,uSunDirection),.10),c1=dot(m,uSunDirection);directSun*=clamp((c1+.10)/(c0+.10),0.,1.9)*(.10+.90*oo.r);ob.r*=oo.g;n=m;}`
        ),
    }),
    0
  );
  part.visible = false;
  R.extendedObjects.push(part);

  /* ---------- clumps of snow: those that stay on the sides, those that roll down the slope ---------- */
  const F = new Float32Array(decodeBytes(J.stationaryClumps)),
    nf = F.length / 4,
    B = J.rollingClumps,
    nb = B.t.length,
    CLUMP_POSITIONS = new Uint16Array(decodeBytes(B.p)),
    sampleOffsets = [];
  {
    let a = 0;
    for (const n of B.n) {
      sampleOffsets.push(a);
      a += n;
    }
  }
  const OR = J.pose.o,
    POSITION_RANGE = J.pose.e,
    N = nf + nb,
    I0 = new THREE.IcosahedronGeometry(1, 2),
    gI = new THREE.InstancedBufferGeometry(),
    iC = new Float32Array(N * 4),
    iU = new Float32Array(N * 4);
  gI.setAttribute('position', I0.attributes.position);
  gI.instanceCount = N;
  const aC = new THREE.InstancedBufferAttribute(iC, 4).setUsage(THREE.DynamicDrawUsage),
    aU = new THREE.InstancedBufferAttribute(iU, 4).setUsage(THREE.DynamicDrawUsage);
  gI.setAttribute('clumpCenterRadius', aC);
  gI.setAttribute('clumpSurfaceData', aU);
  const sampleDisplacement = (x, z, T) => {
    const a = Math.round((x - PX) / PD - 0.5),
      b = Math.round((z - PZ) / PD - 0.5);
    if (a < 0 || b < 0 || a >= NX || b >= NZ) return 0;
    const q = (b * NX + a) * 4;
    return lerpValue(f[q + 1], f[q], smoothStep(f[q + 2] - 0.02, f[q + 2] + 0.07, T - t0));
  };
  for (let i = 0; i < nf; i++) {
    const x = F[i * 4],
      z = F[i * 4 + 1],
      [u, v] = summitUVAt(x, z);
    iC[i * 4] = x;
    iC[i * 4 + 1] = heightAt(x, z) + sampleDisplacement(x, z, 200) + F[i * 4 + 2] * 0.35;
    iC[i * 4 + 2] = z;
    iU.set([u, v, i * 0.137, 0], i * 4);
  }
  const clumps = addMesh(
    gI,
    mat({
      defines: { DISTANT: 1 },
      side: THREE.FrontSide,
      uniforms: { tSunVisibility: summitUniforms.tSunVisibility, tOcclusion: summitUniforms.tOcclusion },
      vertexShader: `in vec3 position;in vec4 clumpCenterRadius,clumpSurfaceData;out vec3 vP,vN;out vec2 vUv;out float vH;vec3 bo(vec3 d,float s){return d*(1.+.34*(valueNoise(d*1.7+s*31.)-.5)+.22*(valueNoise(d*4.1+s*17.)-.5));}
void main(){float a=clumpSurfaceData.w;vec3 d=position,s=vec3(0.);d.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.yz;vec3 t=normalize(cross(position,abs(position.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(position,t);vec3 p0=bo(position,clumpSurfaceData.z),p1=bo(normalize(position+t*.12),clumpSurfaceData.z),p2=bo(normalize(position+b*.12),clumpSurfaceData.z),n=normalize(cross(p1-p0,p2-p0));if(dot(n,position)<0.)n=-n;p0.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p0.yz;n.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*n.yz;p0*=vec3(1.05,.82,1.);vN=n;vH=p0.y;vUv=clumpSurfaceData.xy;vP=clumpCenterRadius.xyz+p0*clumpCenterRadius.w;gl_Position=projectVertex(vP);}`,
      fragmentShader: `in vec3 vP,vN;in vec2 vUv;in float vH;uniform sampler2D tSunVisibility,tOcclusion;${LIGHTING}
void main(){vec3 n=normalize(vN);float directSun=texture(tSunVisibility,vUv).r;directSun=smoothstep(.10,.55,directSun);float c=max(dot(n,uSunDirection),0.),d=.5+.5*dot(n,uSunDirection),l=mix(c,d,.42)*directSun,F,V=dynamicShadow(vP,n,F);vec3 a=vec3(.95,1.0,1.07)*(.92+.14*valueNoise(vP*160.));if(uMode==1)a=vec3(.62);float b=texture(tOcclusion,vUv).g;b*=b*.5;o=vec4(a*(uS*vec3(1.09,1.,.92)*l*V+(sky(n)*1.15+uS*(b+.10*directSun)*vec3(.80,.88,1.))*smoothstep(-1.3,.4,vH)),1.);}`,
    }),
    0.02
  );
  clumps.visible = false;
  R.extendedObjects.push(clumps);

  /* ---------- pose of the ice axe ---------- */
  const P = J.pose,
    PP = new Uint16Array(decodeBytes(P.p)),
    PQ = new Int16Array(decodeBytes(P.q)),
    qa = new THREE.Quaternion(),
    qb = new THREE.Quaternion(),
    readAxePosition = (k, v) =>
      v.set(
        OR[0] + (POSITION_RANGE[0] * PP[k * 3]) / 65535,
        OR[1] + (POSITION_RANGE[1] * PP[k * 3 + 1]) / 65535,
        OR[2] + (POSITION_RANGE[2] * PP[k * 3 + 2]) / 65535
      ),
    vb = new THREE.Vector3();
  R.simulatedAxePose = (T) => {
    const x = clampValue((T - P.t0) / P.dt, 0, P.n - 1.001),
      i = Math.floor(x),
      v = readAxePosition(i, new THREE.Vector3()).lerp(readAxePosition(i + 1, vb), x - i);
    qa.fromArray(PQ, i * 4).normalize();
    qb.fromArray(PQ, i * 4 + 4).normalize();
    return { T: v, q: qa.clone().slerp(qb, x - i) };
  };
  /* ---------- spray: the snow thrown up where metal and shaft bite, in free flight until it lands ---------- */
  {
    const NG = lightweight ? 3 : 7,
      ng = nf * NG,
      G0 = new Float32Array(ng * 4),
      G1 = new Float32Array(ng * 4),
      G2 = new Float32Array(ng * 4),
      al = (i) => {
        const s = Math.sin(i * 12.9898 + 4.137) * 43758.5453;
        return s - Math.floor(s);
      },
      g3 = (i) => al(i) + al(i + 0.37) + al(i + 0.71) - 1.5;
    for (let i = 0; i < ng; i++) {
      const c = Math.floor(i / NG) * 4,
        x = F[c] + 0.012 * g3(i * 5.1),
        z = F[c + 1] + 0.012 * g3(i * 7.3),
        T = F[c + 3] + 0.02 * al(i * 3.7),
        a = R.simulatedAxePose(T - 0.035).T,
        b = R.simulatedAxePose(T + 0.012)
          .T.sub(a)
          .divideScalar(0.047),
        h = T < 86,
        e = 0.25 + 0.6 * al(i * 1.9),
        k = h ? 0.62 : 0.34,
        v = [
          b.x * e * (h ? 0.5 : 1) + k * g3(i * 2.3),
          (h ? 0.45 + 1.5 * al(i * 4.7) ** 2 : 0.12 + 0.85 * al(i * 4.7) ** 2) +
            Math.max(b.y * e, h ? 0 : -1.2),
          b.z * e * (h ? 0.5 : 1) + k * g3(i * 2.9),
        ],
        y = heightAt(x, z) + 0.012;
      let f = 0,
        X = x,
        Y = y,
        Z = z;
      for (; f < 1.3; f += 1 / 120) {
        const q = (1 - Math.exp(-1.4 * f)) / 1.4;
        X = x + v[0] * q + (0.9 * (f - q)) / 1.4;
        Y = y + v[1] * q - (9.81 * (f - q)) / 1.4;
        Z = z + v[2] * q + (0.5 * (f - q)) / 1.4;
        if (f > 0.02 && Y < heightAt(X, Z) + 0.003) break;
      }
      G0.set([x, y, z, T - t0], i * 4);
      G1.set([...v, 0.0014 + 0.004 * al(i * 6.1) ** 3], i * 4);
      G2.set([X, Y, Z, f], i * 4);
    }
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)
    );
    q.setIndex([0, 1, 2, 2, 1, 3]);
    q.instanceCount = ng;
    for (const [n, d] of [
      ['a0', G0],
      ['a1', G1],
      ['a2', G2],
    ])
      q.setAttribute(n, new THREE.InstancedBufferAttribute(d, 4));
    R.snowSpray = addMesh(
      q,
      mat({
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        depthWrite: false,
        uniforms: { uTrailTime },
        vertexShader: `in vec3 position;in vec4 a0,a1,a2;uniform float uTrailTime;out vec2 vQ,vL;out float vA;
void main(){float a=uTrailTime-a0.w;vQ=position.xy;vL=vec2(0.);vA=0.;vValid=1.;if(a<0.||a>a2.w+.6){gl_Position=vec4(2.,2.,2.,1.);return;}float b=min(a,a2.w),e=(1.-exp(-1.4*b))/1.4;vec3 g=vec3(.9,-9.81,.5),v=a1.xyz*exp(-1.4*b)+g*e,p=a0.xyz+a1.xyz*e+g*(b-e)/1.4;if(a>=a2.w){v=vec3(0.);p=a2.xyz;}
vec3 d=p-uEye;float D=length(d);d/=D;vec3 s=v-d*dot(v,d);float V=length(s);vec3 u=V>1e-3?s/V:normalize(cross(d,vec3(.01,1.,0.))),w=normalize(cross(u,d));float t=max(a1.w,D*.00045),L=t+V*.0040;vA=min(1.,a1.w/t)*min(1.,1.6*t/L)*smoothstep(a2.w+.6,a2.w+.15,a);vL=vec2(dot(uSunDirection,u),dot(uSunDirection,w));gl_Position=projectVertex(p+u*position.x*L+w*position.y*t);}`,
        fragmentShader: `in vec2 vQ,vL;in float vA;void main(){if(uMode==1)discard;float a=vA*smoothstep(1.,.55,length(vQ));if(a<.01)discard;float l=smoothstep(-.55,.75,dot(vQ,vL)+.35*length(vL));vec3 c=uS*mix(vec3(.10,.11,.13),vec3(.80,.77,.72),l)+sky(vec3(0.,1.,0.))*.75;o=vec4(c*a,a);}`,
      }),
      1.7
    );
    R.snowSpray.visible = false;
    R.extendedObjects.push(R.snowSpray);
  }
  R.simulationEnd = P.t0 + (P.n - 1) * P.dt;
  R.axeImpacts = [];
  for (let i = 0; i < nf; i += F[i * 4 + 3] < 86 ? 6 : 19)
    R.axeImpacts.push([F[i * 4 + 3], F[i * 4], 0, F[i * 4 + 1], F[i * 4 + 3] < 86 ? 1 : 0.5]);
  summitUniforms.uPatchBounds.value.set(PX, PZ, L, W);
  const patchCenter = new THREE.Vector3(PX + L * 0.45, heightAt(PX + L * 0.45, PZ + W * 0.4), PZ + W * 0.4),
    dv = new THREE.Vector3(),
    forward = new THREE.Vector3();
  function animate(t, T) {
    dv.subVectors(patchCenter, R.viewPose.p);
    forward.set(0, 0, -1).applyQuaternion(R.viewPose.q);
    const d = dv.length(),
      v =
        T > 83.79 &&
        d < 90 &&
        (d < 5 || dv.dot(forward) / d > Math.cos(1.05 + Math.asin(Math.min(1, 3.3 / d))));
    part.visible = clumps.visible = R.snowSpray.visible = v;
    summitUniforms.uPatchActive.value = v ? 1 : 0;
    uTrailTime.value = T - t0;
    if (!v) return;
    for (let i = 0; i < nf; i++)
      iC[i * 4 + 3] = F[i * 4 + 2] * smoothStep(F[i * 4 + 3], F[i * 4 + 3] + 0.06, T);
    for (let i = 0; i < nb; i++) {
      const a = T - B.t[i],
        q = (nf + i) * 4,
        n = B.n[i],
        x = a / B.dt,
        k_ = Math.floor(x);
      if (a < 0 || k_ >= n - 1) {
        iC[q + 3] = a < 0 ? 0 : iC[q + 3];
        if (a >= 0) {
          const e = (sampleOffsets[i] + n - 1) * 3;
          iC[q] = OR[0] + (POSITION_RANGE[0] * CLUMP_POSITIONS[e]) / 65535;
          iC[q + 1] = OR[1] + (POSITION_RANGE[1] * CLUMP_POSITIONS[e + 1]) / 65535;
          iC[q + 2] = OR[2] + (POSITION_RANGE[2] * CLUMP_POSITIONS[e + 2]) / 65535;
          iC[q + 3] = B.r[i] * (iC[q] > PX + L ? 0 : 1);
        }
        continue;
      }
      const e = (sampleOffsets[i] + k_) * 3,
        w = x - k_;
      let l = 0;
      for (let c = 0; c < 3; c++) {
        const s = OR[c] + (POSITION_RANGE[c] * CLUMP_POSITIONS[e + c]) / 65535,
          d = OR[c] + (POSITION_RANGE[c] * CLUMP_POSITIONS[e + 3 + c]) / 65535;
        iC[q + c] = lerpValue(s, d, w);
        l += (d - s) ** 2;
      }
      iC[q + 3] = B.r[i] * smoothStep(0, 0.04, a);
      const [u, vv_] = summitUVAt(iC[q], iC[q + 2]);
      iU[q] = u;
      iU[q + 1] = vv_;
      iU[q + 2] = i * 0.371;
      iU[q + 3] = a * 14 * (1 + (i % 3));
    }
    aC.needsUpdate = aU.needsUpdate = true;
  }
  return { animate };
}
