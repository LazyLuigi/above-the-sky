// The same world-space events feed the hand solver and the optical response.
// No screen-space drift or history: an arbitrary shutter subsample is reversible.
import { CLUMP_TIME } from './tumble.js';
import { smoothStep } from './summit.js';
export function impactSnow(R, put, random) {
  const { THREE: T, lightweight } = R.O;
  const V = (...xyz) => new T.Vector3(...xyz);
  const it = R.tumble;
  const anchor = it.sample(CLUMP_TIME);
  const basis = (x, y, z) => V(x, y, z).applyQuaternion(anchor.q);
  // A crumbly piece of cornice clips the back of the left glove. Match
  // velocity at the chosen collision, then let its smaller pieces fan out.
  const strike = anchor.wrist1.clone().add(basis(0.05, 0.065, -0.145));
  const inc = basis(-0.52, -1.82, 2.1);
  const out = basis(0.9, -1.26, -0.78);
  const eyeV = it
    .sample(CLUMP_TIME + 0.016)
    .eye.sub(it.sample(CLUMP_TIME - 0.016).eye)
    .multiplyScalar(1 / 0.032);
  inc.add(eyeV);
  out.addScaledVector(eyeV, 0.68);
  const base = new T.IcosahedronGeometry(1, lightweight ? 2 : 5);
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', base.attributes.position);
  const dim = [],
    spin = [],
    launch = [],
    start = [];
  const shards = lightweight ? 36 : 89;
  for (let i = 0; i < shards; i++) {
    const scale = i === 0 ? 0.092 : i <= 4 ? 0.035 : 0.002 + 0.017 * random() ** 3;
    const v =
      i === 0
        ? out
        : out.clone().add(basis((random() - 0.4) * 2.65, (random() - 0.34) * 2.12, (random() - 0.54) * 2));
    dim.push(scale, random(), random(), random());
    launch.push(v.x, v.y, v.z, i === 0 ? 0 : random() * 0.035);
    spin.push(random() - 0.48, random() - 0.5, random() - 0.5, 4 + 12 * random());
    const p =
      i === 0
        ? strike
        : strike
            .clone()
            .add(basis((random() - 0.5) * 0.11, (random() - 0.5) * 0.1, (random() - 0.5) * 0.075));
    start.push(p.x, p.y, p.z, i === 0 ? 1 : 0);
  }
  for (const [name, vals] of [
    ['aSize', dim],
    ['aLaunch', launch],
    ['aSpin', spin],
    ['aStart', start],
  ]) {
    geo.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(vals), 4));
  }
  geo.instanceCount = shards;
  const block = put(
    geo,
    {
      side: T.DoubleSide,
      uniforms: { uIn: { value: inc } },
      vertexShader: `
    in vec3 position;in vec4 aStart,aSpin,aLaunch,aSize;uniform vec3 uIn;out vec3 vWorld,vBody;
    void main(){
      float t=uT/60.-${CLUMP_TIME}-aLaunch.w;
      bool core=aStart.w>.5;
      float scale=(core?1.-.56*smoothstep(-.013,.064,t):smoothstep(0.,.025,t))*aSize.x;
      scale*=smoothstep(-.61,-.41,t)*(1.-smoothstep(.24,.57,t));
      vec3 center=aStart.xyz+(t<0.?uIn:aLaunch.xyz)*t-vec3(0.,4.905*t*t,0.);
      vec3 p=position*vec3(1.09,.75,.66);
      p.y=clamp(p.y-.34*p.x,-.45,.38)+.18*p.x;
      p.x=min(p.x,.69+p.z*.48);
      // Break up the silhouette in the block's material coordinates.
      vBody=p+aSize.yzx*5.;
      p*=.55+.58*valueNoise(vBody*2.7)+.40*valueNoise(vBody*7.)+.12*valueNoise(vBody*17.);
      p.y+=.125*(valueNoise(vBody*9.)-.5);
      vec3 n=normalize(aSpin.xyz);
      float a=t*aSpin.w*(t<0.?.72:1.55)+aSize.w*6.;
      p=p*cos(a)+cross(n,p)*sin(a)+n*dot(n,p)*(1.-cos(a));
      vWorld=center+p*scale;
      gl_Position=projectVertex(vWorld);
      if(scale<.0002)gl_Position=vec4(3,3,3,1);
    }`,
      fragmentShader: `
    in vec3 vWorld,vBody;
    void main(){
      vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
      if(dot(n,uEye-vWorld)<0.)n=-n;
      float grain=valueNoise(vBody*36.);
      float ice=valueNoise(vBody*5.);
      vec3 micro=vec3(grain,ice,valueNoise(vBody*22.))-.5;
      n=normalize(n+.54*micro);
      float layer=smoothstep(.35,.68,valueNoise(vBody*vec3(3.,11.,4.)));
      float fissure=1.-smoothstep(.0,.09,abs(ice-.45));
      vec3 lit=mix(vec3(.24,.35,.51),vec3(.74,.82,.92),.5+.47*n.y);
      lit+=vec3(1.42,1.30,1.13)*max(0.,dot(uSunDirection,n));
      lit*=mix(vec3(.57,.71,.89),vec3(1.06,1.04,1.02),layer);
      lit*=.48+.65*grain+.29*ice-.14*fissure;
      o=vec4(lit,1.);
    }`,
    },
    1.71
  );
  block.name = 'Cuff strike and fracture';
  // Each finger contact emits a small expanding puff into the oncoming air.
  // Leave the oldest material behind, even if the eyes turn away from it.
  const hits = [...it.surfaceHits, { t: CLUMP_TIME, p: strike, n: basis(0, 0.37, 0.91), load: 50 }].map(
    (h) => {
      const v = it
        .sample(h.t + 0.012)
        .eye.sub(it.sample(h.t - 0.012).eye)
        .multiplyScalar(0.69 / 0.024);
      v.addScaledVector(h.n, 0.84).add(V(0.4, -0.17, 0.23));
      return { ...h, v };
    }
  );
  const jets = Array.from({ length: 6 }, () => new T.Vector4());
  const weights = new Float32Array(6);
  return {
    uniforms: { uJet: { value: jets }, uLoad: { value: weights } },
    update(t) {
      block.visible = Math.abs(t - CLUMP_TIME) < 0.62;
      weights.fill(0);
      let i = 0;
      for (const h of hits) {
        const age = t - h.t;
        if (age <= 0 || age > 0.32) continue;
        const amp = smoothStep(0, 0.043, age) * (1 - smoothStep(0.077, 0.32, age));
        const p = jets[i];
        p.set(
          h.p.x + h.v.x * age,
          h.p.y + h.v.y * age - 1.6 * age * age,
          h.p.z + h.v.z * age,
          0.044 + 1.14 * age
        );
        weights[i] = amp * (0.65 + 0.005 * h.load);
        i = (i + 1) % jets.length;
      }
    },
  };
}
