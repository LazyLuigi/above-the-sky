// Centimetre-scale deformation on a sliding shelf. Rebuild once from the same
// distal-pad trajectories as the skin, so a seek or a shutter substep is exact.
import { smoothStep as s } from './summit.js';
export function snowShelf(R, { frame, body, shape, attempts, arm, offset }) {
  const { THREE: T, mat, addMesh, dataTexture, lightweight, GRAIN, LIGHTING, tGrain } = R.O;
  const vec = (...a) => new T.Vector3(...a);
  const quat = new T.Matrix4().makeRotationFromQuaternion(frame);
  const x0 = -0.87,
    z0 = -1.42,
    w = 1.74,
    h = 5.22;
  const W = lightweight ? 384 : 704,
    H = 3 * W,
    scale = W / w,
    data = new Uint8Array(W * H * 4);
  const orient = new T.Matrix3().setFromMatrix4(quat);
  const uni = {
    uShift: { value: vec() },
    uSlope: { value: orient },
    uShow: { value: 0 },
    tGrain: { value: tGrain },
  };
  const random = (() => {
    let seed = 5971;
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  })();
  const fragments = [],
    times = [],
    velocities = [];
  function mark(x, z, depth, r, t) {
    const X = (x - x0) * scale - 0.5,
      Z = (z - z0) * scale - 0.5,
      R = r * scale;
    const k = Math.round((t - 94) * 144);
    for (let j = Math.max(0, Math.floor(Z - 2 * R)); j <= Math.min(H - 1, Z + 2 * R); j++)
      for (let i = Math.max(0, Math.floor(X - 2 * R)); i <= Math.min(W - 1, X + 2 * R); i++) {
        const d = Math.hypot(i - X, j - Z) / R;
        if (d > 1.92) continue;
        const cut = Math.round(((depth * 255) / 0.034) * (1 - s(0.29, 1.08, d))),
          ridge = Math.round(((depth * 255) / 0.034) * s(0.74, 1.29, d) * (1 - s(1.29, 1.91, d)));
        const a = 4 * (i + j * W);
        if (cut > data[a]) {
          data[a] = cut;
          data[a + 1] = k;
        }
        if (ridge > data[a + 2]) {
          data[a + 2] = ridge;
          data[a + 3] = k;
        }
      }
  }
  for (const [side, b, e] of attempts) {
    if (b === attempts[1][1]) {
      // The crust tears out around the final loaded knuckles.
      const { tips } = arm(e - 0.019, side);
      for (let i = 0; i < (lightweight ? 52 : 116); i++) {
        const p = tips[1 + (i % 4)],
          x = p.x + 0.047 * (random() - 0.5),
          z = p.z + 0.059 * (random() - 0.5);
        fragments.push(x, shape(x, z), z);
        times.push(e - 0.018 + 0.063 * random(), 0.0016 + 0.012 * random() ** 3, random(), random());
        velocities.push(0.96 * (random() - 0.6), 0.21 + 1.15 * random(), 0.22 + 1.12 * random());
      }
    }
    for (let t = b - 0.025; t < e + 0.036; t += 1 / 360) {
      const { tips } = arm(t, side);
      for (const [i, p] of tips.entries()) {
        const d = Math.min(0.033, shape(p.x, p.z) - p.y + 0.003);
        if (d < 0.0005) continue;
        const r =
          (0.0127 + 0.0023 * Math.sin(p.z * 58 + i) + 0.0013 * Math.sin(p.z * 204 + i * 4)) *
          (i === 0 ? 1.12 : i === 4 ? 0.88 : 1);
        mark(p.x, p.z, d, r, t);
        if (random() < (lightweight ? 0.37 : 0.89)) {
          const h = random(),
            k = random() < 0.5 ? -1 : 1,
            dist = r * (0.74 + 0.78 * random());
          const launch = t > b + 0.05 && t < e - 0.07 ? 0.86 : 1.44;
          fragments.push(p.x + k * dist, shape(p.x, p.z), p.z);
          times.push(t, 0.0009 + 0.007 * h ** 4, random(), random());
          velocities.push(
            (0.06 + random() * 0.42) * k,
            launch * (0.2 + random() * 0.96),
            0.11 + random() * 0.73
          );
        }
      }
    }
  }
  // The UV chart carries two independent height/time pairs for compressed ice
  // and displaced banks. The timestamps remain untouched after the grip lifts.
  const field = dataTexture(data, W, H, T.RGBAFormat, T.UnsignedByteType);
  uni.tCuts = { value: field };
  const pos = [],
    idx = [],
    nx = lightweight ? 194 : 360,
    nz = nx * 3;
  // Extend the lip around the field with a less dense, crumbling apron.
  const extend = (x) => x * (1 + 1.24 * s(0.48, 1, Math.abs(x)));
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = extend(x0 + (w * i) / nx),
        z = z0 + (h * j) / nz,
        ij = i + j * (nx + 1);
      const detail =
        0.00195 * Math.sin(71 * x + 6 * Math.cos(23 * z)) +
        0.0015 * Math.cos(84 * z + 2 * Math.cos(x * 39)) +
        0.0023 * (random() - 0.5) +
        0.0055 * Math.sin(20 * x + Math.sin(z * 12)) * Math.cos(22 * z + x * 6);
      const ex = s(0.33, 0.79, Math.abs(x));
      const ridge =
        ex *
        (0.025 * Math.cos(22 * x - 3 * z) +
          0.045 * Math.sin(z * 12 + Math.sin(22 * x)) +
          0.031 * Math.cos(x * 25 - z * 6));
      const crown = s(0.41, 1.42, -z) * (0.68 + 0.06 * Math.sin(6 * x - z) + 0.1 * Math.cos(4 * x - 2 * z));
      const bank =
        s(0.46, 1.23, Math.abs(x)) *
        (0.26 + 0.11 * Math.cos(4 * x - 2 * z) + 0.045 * Math.cos(11 * x + 12 * z));
      pos.push(x, shape(x, z) + detail + ridge - crown - bank, z);
      if (i * j) idx.push(ij - nx - 2, ij - 1, ij, ij - nx - 2, ij, ij - nx - 1);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const shared = `
   uniform vec3 uShift;uniform mat3 uSlope;uniform float uShow;uniform sampler2D tCuts;
   vec2 cut(vec2 p){
     vec2 q=(p+vec2(.87,1.42))/vec2(1.74,5.22);
     vec4 f=textureLod(tCuts,q,0.);
     return f.rb*smoothstep(vec2(-.014),vec2(.013),vec2(uT/60.-94.)-f.ga*(255./144.));
   }
   float height(vec2 p){
     vec2 c=cut(p);return .014*c.y*(1.-c.x)-.026*c.x;
   }
   float fringe(vec2 p){
     float d=min(1.59-abs(p.x),min(p.y+1.42,3.8-p.y));
     return 1.-smoothstep(.022,.31,d+.074*(valueNoise(vec3(p*8.,4.))-.5));
   }`;
  uni.uTorso = { value: vec() };
  uni.uHead = { value: vec() };
  uni.uShoulders = { value: vec() };
  const handPoints = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0));
  uni.uPads = { value: handPoints };
  const shelf = addMesh(
    geo,
    mat({
      side: T.DoubleSide,
      uniforms: uni,
      vertexShader:
        shared +
        `
   in vec3 position;out vec3 vLocal,vP;
   void main(){
     vLocal=position;vLocal.y-=1.46*(1.-uShow)+.63*fringe(position.xz);
     vP=uShift+uSlope*(vLocal+vec3(0.,height(vLocal.xz),0.));
     gl_Position=projectVertex(vP);
   }`,
      fragmentShader:
        shared +
        GRAIN +
        LIGHTING +
        `
   in vec3 vLocal,vP;uniform vec4 uPads[12];uniform vec3 uTorso,uHead,uShoulders;
   void main(){
     vec2 p=vLocal.xz;
     float b=valueNoise(vLocal*16.)*.48+valueNoise(vLocal*41.)*.30+valueNoise(vLocal*105.)*.22;
     float r=valueNoise(vLocal*218.);
     vec2 d=cut(p);
     vec2 a=vec2(.0031,0.);
     float dx=height(p+a.xy)-height(p-a.xy),dz=height(p+a.yx)-height(p-a.yx);
     vec3 n=normalize(cross(dFdx(vLocal),dFdy(vLocal)));
     if(n.y<0.)n=-n;
     n=normalize(mix(n,vec3(0.,1.,0.),.43));
     n=normalize(n+vec3(-dx,0.,-dz)*96.+vec3(b-.5,0.,r-.5)*(.15+.45*max(d.x,d.y)));
     float grain=addGrain(vLocal,.23,n);
     n=normalize(uSlope*n);
     float sun=max(0.,dot(n,uSunDirection)), ao=1.;
     float shade=shadow(tArmShadow,uArmShadow,uArmShadowParams,vP,n,.003,.008);
     vec3 v=vec3(p.x,height(p)+vLocal.y,p.y);
     vec3 localSun=transpose(uSlope)*uSunDirection;
     // Near-field ambient contact. Direct shadows come from the full skinned meshes.
     for(int i=0;i<12;i++){
       vec4 pad=uPads[i];vec3 delta=pad.xyz-v;
       ao=min(ao,.23+.77*smoothstep(pad.w*.7,pad.w*2.35,length(delta)));
     }
     // Shoulder line, collar, head and body continue the shadow below the camera.
     vec3 axis=normalize(localSun),q=uTorso-v;
     float sw=clamp(-q.x-.018,-.226,.226);
     vec3 b0=q+uShoulders*sw+vec3(0.,.066-1.13*sw*sw,-.049+1.16*sw*sw);
     float wide=length(b0-axis*max(.0,dot(axis,b0)));
     vec3 b1=uHead-v;
     vec3 dome=b1-axis*max(.0,dot(axis,b1));
     float head=length(dome*vec3(1.,.96,.965));
     vec3 b2=q+vec3(.0,-.045,clamp(-q.z+.18,.155,.73));
     float chest=length(b2-axis*max(.0,dot(axis,b2)));
     vec3 neckTop=uHead-uTorso;
     vec3 shaft=q+neckTop*clamp(-dot(q-axis*dot(q,axis),neckTop)/max(1e-4,dot(neckTop-axis*dot(neckTop,axis),neckTop)),.0,1.);
     float collar=length(shaft-axis*max(.0,dot(axis,shaft)));
     float body=min(min(smoothstep(.102,.156,head),smoothstep(.124,.190,wide)),smoothstep(.147,.234,chest));
     shade*=mix(.091,1.,min(body,smoothstep(.047,.082,collar)));
     float core=smoothstep(.025,.75,d.x*(.77+.51*r));
     float bank=d.y*(1.-d.x);
     float self=1.-.94*core;
     float lee=height(p+localSun.xz*.023)-height(p);
     self*=1.-.84*smoothstep(.003,.017,lee);
     vec3 ice=vec3(.64,.84,1.24),snow=vec3(1.,1.04,1.115);
     // Compact wind crust and broken sun streaks across the loose slide.
     float run=uT/60.-94.;
     vec3 a0=vec3(p.x*3.,p.y*2.,1.4);
     float lumps=valueNoise(a0+vec3(.4,.1,.4))+.43*valueNoise(a0*2.33)+.22*valueNoise(5.1*a0);
     float drift=valueNoise(a0*.76+vec3(.18*run,.24*run,.29))+.41*valueNoise(a0*1.72+vec3(0.,.20*run,.6));
     float cloudCover=smoothstep(.43,.92,drift+.34*(b-.5)+.46*abs(p.x)+.05*sin(p.y*18.+p.x*6.));
     float farCloud=smoothstep(.53,1.25,abs(p.x+.14*sin(p.y*8.)));
     shade*=mix(.91,.065,cloudCover)*mix(.96,.24,farCloud);
     float crags=1.-.73*smoothstep(.44,.8,abs(p.x))*smoothstep(.76,1.08,lumps);
     vec3 skyFill=sky(n)*.86+vec3(.099,.127,.175);
     skyFill*=crags*(.89+.24*lumps);
     vec3 col=mix(snow,ice,core)*((uS*vec3(1.06,1.,.925))*(sun*shade*self)+skyFill*(1.-.49*core));
     col*=ao*(.55+.55*b+.42*grain+.16*bank+.21*r)*(.64+.36*lumps)*(1.-.32*fringe(p));
     col+=sparkles(vLocal,n,sun*shade*self)*ao;
     o=vec4(col,1.);
   }`,
    }),
    0.08
  );
  shelf.name = 'Pressure and finger furrows';
  const ice = new T.InstancedBufferGeometry();
  ice.setAttribute('position', new T.IcosahedronGeometry(1, 0).attributes.position);
  for (const [k, ar, n] of [
    ['aP', fragments, 3],
    ['aTime', times, 4],
    ['aVel', velocities, 3],
  ])
    ice.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(ar), n));
  ice.instanceCount = times.length / 4;
  const spray = addMesh(
    ice,
    mat({
      uniforms: uni,
      side: T.DoubleSide,
      vertexShader: `
   in vec3 position,aP,aVel;in vec4 aTime;
   uniform mat3 uSlope;uniform vec3 uShift;out vec3 clr;
   void main(){
     float dt=uT/60.-aTime.x;
     float duration=2.*aVel.y/7.;
     if(dt<0.||dt>duration+1.25){gl_Position=vec4(3.,3.,3.,1.);vValid=0.;clr=vec3(0);return;}
     float t=min(dt,duration);
     vec3 centre=aP+aVel*t+vec3(0.,-3.5,2.1)*t*t;
     float k=1.-smoothstep(duration+.22,duration+1.25,dt);
     float ground=.006*sin(centre.x*11.+centre.z*9.)+.005*sin(centre.z*16.+centre.x*2.)+.0027*cos(centre.x*31.-centre.z*22.)+.0018*sin(centre.x*47.+centre.z*19.);
     centre.y=mix(centre.y,ground,smoothstep(.7*duration,duration,dt));
     float a=t*(4.+12.*aTime.z)+aTime.w*22.;
     vec3 p=position*vec3(.7,1.,.88);p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
     centre+=p*aTime.y*k;
     clr=mix(vec3(.14,.24,.46),vec3(1.52,1.51,1.41),clamp(.27+.67*dot(uSlope*normalize(p),uSunDirection)+.26*aTime.w,0.,1.));
     gl_Position=projectVertex(uSlope*centre+uShift);
   }`,
      fragmentShader: `in vec3 clr;void main(){o=vec4(clr,1.);}`,
    }),
    1.68
  );
  spray.name = 'Granules displaced by the glove';

  // Sink only the loose fragments that cross the solid inner band. The wings
  // keep sliding independently on either side of the hands.
  R.shelf = { uShift: uni.uShift, uSlope: uni.uSlope, uShow: uni.uShow };
  shelf.visible = spray.visible = false;
  return {
    update(t) {
      const a = s(93.55, 94.01, t) * (1 - s(95.525, 95.995, t));
      shelf.visible = spray.visible = a > 0;
      uni.uShow.value = a;
      uni.uShift.value.copy(offset(t));
      for (const p of handPoints) p.set(0, 10, 0, 0.01);
      if (a > 0) {
        const pose = body.sample(t);
        uni.uTorso.value.copy(pose.shoulder0).lerp(pose.shoulder1, 0.5);
        uni.uHead.value.copy(pose.head);
        uni.uShoulders.value.subVectors(pose.shoulder0, pose.shoulder1).normalize();
      }
    },
    hand(t, sign, pose) {
      const first = sign === 1 ? 0 : 6;
      for (let i = 0; i <= 5; i++) {
        const p = i === 5 ? pose.wrist.clone().add(pose.tips[2]).multiplyScalar(0.5) : pose.tips[i].clone();
        if (i !== 5) p.y += 0.012;
        handPoints[first + i].set(p.x, p.y, p.z, i === 5 ? 0.055 : 0.016);
      }
    },
  };
}
