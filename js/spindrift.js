// Fixed-seed, analytic-time snow. The arms split the volume into two depth ranges.
// Each puff has independent advection, rotation, growth and settling.
import { impactSnow } from './impact-snow.js';
import { curve, smoothStep as s } from './summit.js';
const veil = curve([
  // front optical thickness, far optical thickness, irradiance, near grain density
  [91.6, 0, 0, 1, 0],
  [92.3, 0, 0.01, 1, 0],
  [93.05, 0, 0.02, 1, 0.05],
  [93.64, 0.015, 0.11, 1, 0.13],
  [94.115, 0.032, 0.13, 0.86, 0.37],
  [94.21, 0.105, 0.23, 0.9, 0.63],
  [94.4, 0.026, 0.057, 0.94, 0.33],
  [94.52, 0.064, 0.21, 0.89, 0.59],
  [94.71, 0.026, 0.058, 0.89, 0.43],
  [94.84, 0.086, 0.17, 0.89, 0.63],
  [95.06, 0.037, 0.086, 0.89, 0.53],
  [95.19, 0.042, 0.18, 0.89, 0.52],
  [95.36, 0.055, 0.12, 0.87, 0.53],
  [95.45, 0.132, 0.29, 0.8, 0.69],
  [95.87, 0.14, 0.95, 0.89, 1],
  [96.07, 0.42, 1.86, 1.16, 1],
  [96.22, 0.84, 3.1, 1.14, 1],
  [96.41, 0.19, 2.85, 0.89, 0.97],
  [96.51, 0.27, 2.75, 0.78, 1],
  [96.61, 0.39, 2.1, 0.74, 1],
  [96.8, 0.75, 2.55, 0.61, 0.92],
  [97.05, 0.49, 2.1, 0.45, 0.87],
  [97.42, 0.22, 1.42, 0.82, 0.82],
  [97.68, 0.115, 0.67, 0.91, 0.89],
  [97.93, 0.085, 0.38, 0.8, 1],
  [98.12, 0.34, 1.7, 1.07, 1],
  [98.43, 0.1, 0.95, 0.94, 0.82],
  [98.56, 0.14, 0.93, 0.95, 1],
  [98.69, 0.55, 2.08, 1.04, 1],
  [98.91, 0.145, 0.69, 0.97, 1],
  [99.35, 0.067, 0.25, 0.96, 0.88],
  [99.96, 0.034, 0.07, 1, 0.36],
  [100.63, 0.02, 0.03, 1, 0.28],
  [101.2, 0.036, 0.054, 0.92, 0.41],
  [101.69, 0.055, 0.18, 0.97, 0.52],
  [102.11, 0.083, 0.32, 0.94, 1],
  [102.23, 0.38, 1.12, 1, 1],
  [102.48, 0.67, 1.6, 0.81, 1],
  [102.89, 1.73, 2.4, 0.51, 0.65],
  [103.15, 0.84, 1.88, 0.75, 0.8],
  [103.48, 0.12, 0.43, 0.85, 0.8],
  [103.57, 0.09, 0.26, 0.88, 1],
  [103.9, 0.068, 0.19, 1.05, 0.9],
  [104.18, 0.21, 0.76, 0.92, 1],
  [104.42, 0.09, 0.88, 0.84, 1],
  [104.58, 0.16, 1.26, 0.83, 1],
  [104.77, 0.61, 1.41, 0.63, 0.85],
  [104.97, 2.9, 3.8, 0.89, 1],
  [105.065, 8, 7, 0.99, 1],
  [105.14, 8, 7, 0.99, 0.96],
  [105.26, 0.53, 1.12, 0.96, 0.78],
  [105.43, 0.17, 0.33, 1, 0.54],
  [105.72, 0.06, 0.12, 1, 0.32],
  [106.13, 0, 0, 1, 0],
]);
const airTime = curve([
  [90, 0],
  [94, 4],
  [97, 7],
  [98.7, 8.7],
  [99.6, 9.24],
  [100.7, 9.57],
  [101.65, 10.05],
  [102.5, 10.9],
  [106, 14.4],
]);
export function makeSpindrift(R, cam, hit) {
  const { THREE: T, mat, addMesh, lightweight } = R.O;

  let seed = 8077;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const blend = {
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  };
  const u = { uTravel: { value: 0 }, uFog: { value: new T.Vector4() }, tMist: { value: R.tCloudNoise } };
  const meshes = [];
  const put = (geo, m, order) => {
    const a = addMesh(geo, mat(m), order);
    a.visible = false;
    meshes.push(a);
    return a;
  };
  const contact = impactSnow(
    R,
    put,
    (() => {
      let k = 211;
      return () => (k = (Math.imul(1664525, k) + 1013904223) >>> 0) / 4294967296;
    })()
  );
  Object.assign(u, contact.uniforms);
  const airShader = 'uniform vec4 uFog;uniform float uTravel;uniform sampler2D tMist;\n';
  // Curved fields of suspended snow in a gravity-aligned frame. Two shells intersect
  // the rays at different radii so a roll never drags the illumination with the lens.
  for (const near of [false, true]) {
    put(
      new T.PlaneGeometry(2, 2),
      {
        ...blend,
        backdrop: true,
        depthTest: false,
        uniforms: u,
        vertexShader:
          'in vec3 position;out vec2 q;void main(){q=position.xy;vValid=1.;gl_Position=vec4(q,.5,1.);}',
        fragmentShader:
          airShader +
          `
    in vec2 q;uniform vec4 uJet[6];uniform float uLoad[6];
    void main(){
      float amount=uFog.${near ? 'x' : 'y'};
      if(amount<.003)discard;
      vec2 uv=q*vec2(1.,uL.z)/uL.x;
      vec3 d=normalize(transpose(mat3(uV))*vec3(uv*(1.+dot(uv,uv)*uL.y),-1.));
      if(uT>5727.){
        // Two thicknesses of one advected 3D field. Both sample the same
        // world velocity as the loose grains, regardless of lens rotation.
        vec3 wind=vec3(2.72,-3.78,1.43);
        vec3 p=uEye+d*${near ? '.31' : '1.74'}-wind*uTravel;
        float density=.51*valueNoise(p*1.14)+.32*valueNoise(p*3.86)+.17*valueNoise(p*11.93);
        float jet=0.;
        ${
          near
            ? `
        // Project each puff along the actual world ray. Never mirror a
        // splash on the far side of the lens when its emitter passes behind.
        for(int j=0;j<6;j++){
          if(uLoad[j]<=.0001)continue;
          vec3 center=uJet[j].xyz-uEye;
          float r=uJet[j].w;
          float t=clamp(dot(center,d),.03,.82);
          vec3 delta=(center-d*t)/r;
          float weight=smoothstep(-.075,.045,dot(center,d));
          jet+=uLoad[j]*weight*max(0.,1.22-dot(delta,delta));
        }
        `
            : ''
        }
        float coarse=.5+.5*dot(d,normalize(vec3(.74,.67,.32)));
        float scattered=clamp(.24+.20*d.y+.41*coarse+.45*(density-.5),.05,.98);
        float detail=valueNoise(p*${near ? '37.' : '19.'});
        float tau=amount*(.24+1.52*density)*(.88+.24*detail)+jet*(.29+1.33*detail);
        // Hide the cut inside the last dense puff. Use one continuous drift
        // through the whiteout even when the head emerges facing uphill.
        float cover=smoothstep(104.94,105.075,uT/60.)*(1.-smoothstep(105.124,105.28,uT/60.));
        float alpha=mix(1.-exp(-tau),1.,cover);
        vec3 col=mix(vec3(.33,.42,.56),vec3(1.48,1.54,1.61),scattered);
        col+=vec3(1.65,1.24,.78)*pow(max(0.,dot(d,uSunDirection)),6.);
        col*=uFog.z*(.69+.45*density+.20*detail);
        vec3 mist=vec3(.69,.81,1.02)*(.90+.20*valueNoise(vec3(q*3.1+vec2(-.8,1.6)*uTravel,uTravel*2.7)));
        o=vec4(mix(col,mist,cover)*alpha,alpha);
        return;
      }
      vec3 drift=vec3(.73,-.84,.52)*uTravel;
      vec3 p=d*${near ? '1.13' : '1.74'}+uEye*${near ? '.18' : '.063'}-drift*${near ? '.83' : '.33'};
      vec2 a=p.xz+vec2(.21,1.)*p.y;
      vec2 b=p.xy-vec2(.56,-.39)*p.z;
      vec4 f=texture(tMist,a*.27+vec2(.035*uTravel,1.));
      vec4 g=texture(tMist,b*.57+.24*f.rg+drift.xz*.19);
      vec4 z=texture(tMist,(p.yz-.54*p.xx)*1.44+.4*g.ba);
      float rho=f.r*.46+g.g*.34+z.b*.2;
      float att=exp(-amount*max(.37,.99+3.75*(rho-.5)));
      float cosLight=dot(d,uSunDirection);
      float sky=.52+.35*d.y+.26*cosLight+.48*(g.a-f.b);
      vec3 col=mix(vec3(.118,.207,.36),vec3(1.67,1.79,1.91),clamp(sky,0.,1.));
      col+=vec3(1.8,1.34,.72)*pow(max(0.,cosLight),5.);
      col*=uFog.z*(.85+.9*(rho-.38)+.33*(z.g-.5));
      o=vec4(col*(1.-att),1.-att);
    }`,
      },
      near ? 2.54 : 1.88
    );
  }
  // Interleaved snow-cloud blooms. Fixed world launch sites and real depth testing
  // against the crown. Each plume spreads out along the direction of gravity.
  const count = lightweight ? 140 : 265,
    params = [],
    sizes = [];
  for (let i = 0; i < count; i++) {
    let x, z, b, r, dy;
    if (i < count * 0.52) {
      x = 5.45 + rnd() * 6.6;
      z = -32 + rnd() * 3.7;
      b = 92.38 + (10.6 - x) * 0.24 + rnd() * 1.34;
      r = 0.24 + rnd() ** 2 * 0.9;
      dy = 0.04 + 0.1 * rnd();
    } else {
      b = 95.4 + rnd() * 7;
      const eye = cam(b).p;
      x = eye.x - 2 + rnd() * 5;
      z = eye.z - 2 + rnd() * 5;
      r = 1 + rnd() * 3.55;
      dy = 0.5 + rnd() * 1.8;
    }
    params.push(x, R.heightAt(x, z) + dy, z, airTime(b));
    sizes.push(r, rnd(), rnd(), rnd());
  }
  const quad = (p, sz) => {
    const base = new T.PlaneGeometry(2, 2),
      g = new T.InstancedBufferGeometry();
    g.setIndex(base.index);
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(p), 4));
    g.setAttribute('aInfo', new T.InstancedBufferAttribute(new Float32Array(sz), 4));
    g.instanceCount = p.length / 4;
    return g;
  };
  put(
    quad(params, sizes),
    {
      ...blend,
      uniforms: u,
      vertexShader:
        airShader +
        `
   in vec3 position;in vec4 aSeed,aInfo;out vec2 q;out vec4 age;
   void main(){
     float t=clamp(uTravel-aSeed.w,0.,3.2);
     float rise=1.-exp(-t*2.);
     vec3 centre=aSeed.xyz+vec3(t*(.58+1.5*aInfo.z),rise*(.42+.69*aInfo.w)-t*t*.61,t*(.23+.82*aInfo.y));
     float size=aInfo.x*(.10+rise*1.35+t*.36);
     float vis=smoothstep(.04,.31,t)*(1.-smoothstep(1.13,2.88,t));
     vis*=smoothstep(size*.32,size*.93+.36,distance(uEye,centre));
     q=position.xy;
     age=vec4(vis,aInfo.y*83.,t,clamp(.5+.28*dot(normalize(uEye-centre),-uSunDirection),0.,1.));
     vec3 w=centre+transpose(mat3(uV))*vec3(q*vec2(1.38,.88)*size,0.);
     gl_Position=projectVertex(w);
     if(vis<=.001)gl_Position=vec4(3,3,3,1);
   }`,
      fragmentShader:
        airShader +
        `
   in vec2 q;in vec4 age;
   void main(){
     vec2 a=q*.39+age.y+vec2(.14,-.066)*age.z;
     vec4 n=texture(tMist,a);
     vec4 g=texture(tMist,a*2.35+.17*n.rg+vec2(-.37,.104)*age.z);
     float dens=(1.-dot(q,q))*.90+(n.b-.5)*.81+(g.r-.5)*.45;
     float k=age.x*.55*smoothstep(.12,1.3,dens);
     vec3 c=mix(vec3(.19,.28,.46),vec3(1.73,1.74,1.72),clamp(age.w-.21*dens+.16*q.y+.38*(n.g-g.r),0.,1.));
     o=vec4(c*k,k);
   }`,
    },
    1.76
  );
  // Purge loose snow along the crack, then tumble through a local ballistic field.
  const P = [],
    A = [];
  for (let i = 0; i < (lightweight ? 1140 : 3300); i++) {
    const h = i % 4 === 0,
      r = rnd();
    if (h) {
      const x = 5.6 + rnd() * 4.25,
        z = -31.88 + rnd() * 2.9;
      P.push(x, R.heightAt(x, z) + 0.02, z, airTime(92.1 + (10 - x) * 0.32 + rnd() * 1.46));
    } else P.push(rnd() * 5.4, rnd() * 5.4, rnd() * 5.4, -1);
    A.push(0.0023 + 0.012 * r ** 4 + 0.041 * r ** 38, rnd(), rnd(), rnd());
  }
  put(
    quad(P, A),
    {
      ...blend,
      uniforms: u,
      vertexShader:
        airShader +
        `
  in vec3 position;in vec4 aSeed,aInfo;out vec2 v;out vec4 info;
  void main(){
    float t=uTravel-aSeed.w;vec3 p;float weight=1.;
    if(aSeed.w>0.){
      float a=clamp(t,0.,1.4);
      p=aSeed.xyz+vec3(.3+1.9*aInfo.y,1.3+2.2*aInfo.w-4.9*a,-.8+2.5*aInfo.z)*a;
      weight=smoothstep(.0,.06,t)*(1.-smoothstep(.45,1.1,a));
    }else{
      vec3 velocity=vec3(1.5+2.6*aInfo.y,-2.4-aInfo.w*3.,.4+2.1*aInfo.z);
      vec3 delta=mod(aSeed.xyz+uTravel*velocity-uEye+2.7,5.4)-2.7;
      p=uEye+delta;weight=(1.-smoothstep(1.65,2.65,length(delta)))*min(1.,uFog.a*1.6);
    }
    float d=distance(uEye,p);weight*=smoothstep(.11,.38,d);
    float phase=aInfo.y*38.+uTravel*(1.+5.*aInfo.w);
    v=position.xy;vec2 q=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*v;
    float size=aInfo.x*(.55+.45*weight);
    p+=transpose(mat3(uV))*vec3(q*size*vec2(1.,.51+.65*aInfo.w),0.);
    info=vec4(weight,phase,clamp(.65+.4*aInfo.z+.33*sin(phase),.15,1.),size/d);
    gl_Position=projectVertex(p);
    if(weight<.003)gl_Position=vec4(3,3,3,1);
  }`,
      fragmentShader: `in vec2 v;in vec4 info;
    void main(){
      float d=length(v)+.103*sin(v.x*6.+info.y)*sin(v.y*7.+info.y);
      float alpha=info.x*(1.-smoothstep(.31,.91,d))*mix(.92,.44,smoothstep(.02,.05,info.w));
      vec3 c=mix(vec3(.16,.27,.47),vec3(2.1,2.1,2.2),info.z*(1.-d*.44));
      o=vec4(c*alpha,alpha);
    }`,
    },
    2.4
  );
  const chunks = makeDebris(R, cam, airTime, put, u, rnd);
  return (t) => {
    const live = t >= 91.7 && t < 106.13;
    for (const a of meshes) a.visible = live;
    if (!live) return;
    contact.update(t);
    u.uTravel.value = airTime(t);
    u.uFog.value.set(...veil(t));
    chunks.value = hit(t);
  };
}

// Eject small blocks at the fracture and in the wake. During the airborne beat,
// off-axis fragments cross the image, separating the drop from the distant peaks.
function makeDebris(R, cam, clock, put, u, rnd) {
  const { THREE: T, lightweight } = R.O;
  const p = [],
    a = [],
    v = [];
  const add = (x, y, z, t, r, dx, dy, dz, life) => {
    p.push(x, y, z, clock(t));
    a.push(r, rnd(), rnd(), rnd());
    v.push(dx, dy, dz, life);
  };
  const N = lightweight ? 430 : 970;
  for (let i = 0; i < N; i++) {
    const k = rnd();
    const x = 5.33 + 5.25 * rnd(),
      z = -31.8 + 3.1 * rnd(),
      t = 92.27 + (10 - x) * 0.29 + 0.92 * rnd();
    add(
      x,
      R.heightAt(x, z) - 0.06,
      z,
      t,
      0.004 + 0.074 * k ** 7,
      0.33 + 2.6 * rnd(),
      1.42 + 3.05 * rnd(),
      2 * rnd() - 1,
      1.24
    );
  }
  for (let i = 0; i < N * 0.72; i++) {
    const t = i % 3 === 0 ? 95.11 + rnd() * 0.18 : 94.4 + rnd() * 1.47;
    const c = cam(t),
      side = rnd() < 0.54 && i % 3 !== 0 ? 1 : -1;
    const o = new T.Vector3(side * (0.1 + 0.15 * rnd()), -0.13, -0.41 - 0.19 * rnd())
      .applyQuaternion(c.q)
      .add(c.p);
    if (t > 95.47)
      add(
        o.x,
        o.y,
        o.z,
        t,
        0.001 + 0.012 * rnd() ** 3,
        1.12 * (rnd() - 0.2),
        0.42 + 1.7 * rnd(),
        1.7 * (rnd() - 0.5),
        0.42
      );
  }
  for (let i = 0; i < N * 1.26; i++) {
    const t = 95.45 + 9.65 * rnd(),
      c = cam(t),
      d = 0.39 + 4.88 * rnd(),
      k = rnd();
    const o = new T.Vector3((rnd() - 0.5) * d * 2.7, (rnd() - 0.35) * d * 1.68, -d)
      .applyQuaternion(c.q)
      .add(c.p);
    const vy = 1.5 + 3.4 * rnd();
    // Place the top of a ballistic arc relative to the moving camera and back-solve launch.
    const age = 0.24 + rnd() * 0.41,
      dx = 2.4 + 2.7 * rnd(),
      dz = 0.4 + 2.3 * rnd();
    const vy0 = vy - 2;
    p.push(o.x - dx * age, o.y - vy0 * age + 4.905 * age * age, o.z - dz * age, clock(t) - age);
    a.push(Math.min(d * 0.047, 0.004 + 0.12 * k ** 7), rnd(), rnd(), rnd());
    v.push(dx, vy0, dz, age + 0.6);
  }
  // Crust broken away from the simulated contact patches.
  for (const h of R.tumble.surfaceHits) {
    for (let i = 0; i < (lightweight ? 12 : 34); i++) {
      const vel = h.n.clone().multiplyScalar(0.1 + rnd() * 1.23);
      add(
        h.p.x,
        h.p.y,
        h.p.z,
        h.t + rnd() * 0.021,
        0.0015 + 0.01 * rnd() ** 4,
        vel.x + 1.6 * (rnd() - 0.5),
        vel.y + 1.45 * rnd(),
        vel.z + 1.55 * (rnd() - 0.5),
        0.18 + 0.26 * rnd()
      );
    }
  }
  const g = new T.InstancedBufferGeometry(),
    b = new T.IcosahedronGeometry(1, 1);
  g.setAttribute('position', b.attributes.position);
  for (const [name, array] of [
    ['aP', p],
    ['aN', a],
    ['aV', v],
  ])
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(array), 4));
  g.instanceCount = p.length / 4;
  const shock = { value: 0 };
  put(
    g,
    {
      side: T.DoubleSide,
      uniforms: { ...u, uImpact: shock },
      vertexShader: `
   in vec3 position;in vec4 aP,aV,aN;out vec3 vWorld,vLocal;out float amt;
   uniform float uTravel,uImpact;
   void main(){
     float t=clamp(uTravel-aP.w,0.,aV.w);
     float k=smoothstep(.0,.06,t)*(1.-smoothstep(aV.w*.67,aV.w,t));
     if(k<.005){gl_Position=vec4(3,3,3,1);vValid=0.;vLocal=vWorld=vec3(0);amt=0.;return;}
     vec3 center=aP.xyz+aV.xyz*t-vec3(0.,4.905*t*t,0.);
     k*=smoothstep(.31,.68,distance(center,uEye));
     float w=(t*8.+.14*uImpact)*(aN.y+.65)+aN.z*19.;
     vec3 p=position*vec3(.48+.48*aN.z,.37+.40*aN.w,1.);
     p.z=clamp(p.z+.23*p.x,-.62,.76);
     p*=.47+.71*valueNoise(p*2.5+aN.y*39.)+.28*valueNoise(p*6.+aN.z*21.);
     p.xy=mat2(cos(w),sin(w),-sin(w),cos(w))*p.xy;
     w*=1.47;p.yz=mat2(cos(w),sin(w),-sin(w),cos(w))*p.yz;
     vWorld=center+p*aN.x*k; vLocal=p;amt=aN.y;
     gl_Position=projectVertex(vWorld);
   }`,
      fragmentShader: `in vec3 vWorld,vLocal;in float amt;uniform vec4 uFog;
     void main(){
       vec3 n=normalize(mix(normalize(vLocal),normalize(cross(dFdx(vWorld),dFdy(vWorld))),.58));
       float a=clamp(.26+.68*dot(n,uSunDirection)+.15*valueNoise(vLocal*13.),0.,1.);
       vec3 c=mix(vec3(.12,.20,.37),vec3(2.01,1.95,1.89),a);
       c=mix(c,vec3(.74,.87,1.),1.-exp(-.26*uFog.y*distance(uEye,vWorld)));
       o=vec4(c*(.75+amt*.24)*(.70+.62*valueNoise(vLocal*12.)),1.);
     }`,
    },
    1.66
  );
  return shock;
}
