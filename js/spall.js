// Fixed-seed snow freed by a glove, a gust of downwash, or an ice fracture.
// The particles are born on the actual rough edge. Integrate linear drag
// exactly so that the live player, seeking and subframe renders agree.
export function makeSpall(R, origin, grip, lip, top) {
  const { THREE: T, mat, addMesh, lightweight } = R.O;
  let seed = 33974;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const signed = () => rand() * 2 - 1;
  const sets = [[], [], []];
  const emit = (cloud, t, x, y, z, vx, vy, vz, r, drag, life) =>
    sets[cloud ? 1 : r > 0.0058 ? 2 : 0].push([x, y, z, t, vx, vy, vz, r, drag, life, rand(), rand()]);
  const count = (n) => Math.round(n * (lightweight ? 0.46 : 1));
  // Displaced crystals. A brief wake on the right follows the low wing.
  for (const [at, n, width, pace] of [
    [105.72, 245, 0.073, 1],
    [106.04, 186, 0.084, 0.78],
    [109.018, 138, 0.34, 1.3],
    [110.235, 56, 0.15, 0.46],
  ]) {
    const gust = at > 108 && at < 110,
      where = at < 106 ? 0 : 1;
    for (let i = 0; i < count(n); i++) {
      const x = (gust ? 0.16 : grip[where].x) + width * signed();
      const t = at - 0.019 + rand() ** 1.8 * 0.157 + (gust ? 0.12 * x : 0);
      const size = rand(),
        r = 0.0008 + 0.0026 * rand() + 0.005 * size ** 8;
      emit(
        false,
        t,
        x,
        top(x) + 0.005,
        lip(x) + 0.018,
        signed() * 0.82 + (gust ? 1.48 : 0),
        pace * (0.18 + 1.68 * rand()),
        0.34 + 1.17 * rand(),
        r,
        0.45 + 3 * rand(),
        0.6 + rand() * 0.65
      );
      if (i % 11 === 0)
        emit(
          true,
          t,
          x,
          top(x),
          lip(x) + 0.018,
          (gust ? 0.84 : 0) + signed() * 0.52,
          0.24 + rand() * 0.66,
          0.23 + rand() * 0.51,
          0.035 + 0.089 * rand(),
          2.9,
          0.26 + 0.36 * rand()
        );
    }
  }
  // Release starts in an existing flaw then runs out towards both ends.
  for (let i = 0; i < count(220); i++) {
    const x = -0.17 + 0.54 * signed(),
      t = 109.75 + 0.76 * Math.abs(x + 0.17) + 0.93 * rand();
    emit(
      false,
      t,
      x,
      -0.123 + 0.018 * signed(),
      lip(x) + 0.034,
      0.16 * signed(),
      0.21 * signed(),
      0.14 + 0.62 * rand(),
      0.00085 + 0.0047 * rand() ** 2,
      1.16,
      0.52
    );
  }
  for (let i = 0; i < count(1180); i++) {
    const x = 0.49 * signed(),
      y = -0.12 + 0.14 * signed(),
      z = lip(x) + 0.043;
    const t = 110.995 + rand() ** 2 * 0.255 + Math.abs(x) * 0.09;
    const s = rand(),
      r = 0.00079 + 0.0023 * s + 0.017 * s ** 28;
    emit(
      false,
      t,
      x,
      y,
      z,
      0.11 + signed() * 1.79,
      -0.56 + signed() * 1.68,
      0.17 + rand() * 1.62,
      r,
      0.04 + 1.1 * (1 - s) ** 3,
      1.82
    );
    if (i % 15 === 0)
      emit(
        true,
        t,
        x,
        y,
        z,
        0.16 + 0.83 * signed(),
        -0.12 + 0.94 * signed(),
        0.13 + 0.47 * rand(),
        0.046 + 0.158 * rand(),
        1.42,
        0.51 + 0.6 * rand()
      );
  }
  // Powder still filtering down the cliff, some grains backlit beyond it.
  for (let i = 0; i < count(1280); i++) {
    const x = signed() * 1.4,
      t = 104.16 + rand() * 7.68;
    emit(
      false,
      t,
      x,
      0.32 + rand() * 1.62,
      0.56 * rand() - 0.13,
      0.34 + rand(),
      -0.51 - 0.82 * rand(),
      0.05 + 0.28 * rand(),
      0.00054 + 0.00224 * rand() ** 2,
      2.4 + rand() * 1.61,
      1.53
    );
  }
  function geometry(type) {
    const b = type === 1 ? new T.PlaneGeometry(2, 2) : new T.IcosahedronGeometry(1, type === 2 ? 3 : 0);
    const g = new T.InstancedBufferGeometry();
    g.setIndex(b.index);
    g.setAttribute('position', b.attributes.position);
    const data = sets[type];
    for (const [i, name] of ['aBorn', 'aLaunch', 'aSize'].entries()) {
      g.setAttribute(
        name,
        new T.InstancedBufferAttribute(
          new Float32Array(data.flatMap((row) => row.slice(i * 4, i * 4 + 4))),
          4
        )
      );
    }
    g.instanceCount = data.length;
    return g;
  }
  const motion = `
   uniform vec3 uBase;
   in vec3 position;
   in vec4 aBorn,aLaunch,aSize;
   vec3 path(float t,float g){
     float dt=(1.-exp(-aSize.x*t))/aSize.x;
     vec3 terminal=vec3(.17,-g/aSize.x,.043);
     return uBase+aBorn.xyz+terminal*t+(aLaunch.xyz-terminal)*dt;
   }
   bool outside(float t){return t<0.||t>aSize.y;}
  `;
  const uniforms = { uBase: { value: origin }, tMist: { value: R.tCloudNoise } };
  const crystals = mat({
    uniforms,
    side: T.DoubleSide,
    vertexShader:
      motion +
      `
      out vec3 vP,vN,vLocal;out float vLight;
      void main(){
       float t=uT/60.-aBorn.w;
       if(outside(t)){vValid=0.;gl_Position=vec4(3,3,3,1);return;}
       vec3 p=path(t,9.81);
       float field=smoothstep(.094,.23,distance(p,uEye));
       float r=aLaunch.w*field*smoothstep(0.,.022,t)*(1.-smoothstep(.59,1.,t/aSize.y));
       float a=t*(6.+aSize.z*19.)+aSize.w*41.,b=t*7.5+aSize.z*13.;
       vec3 q=position*vec3(.47+aSize.w,.38+.39*aSize.z,1.);
       q*=.68+.21*h1(position+aSize.z)+.37*valueNoise(position*2.7+aSize.w);
       vLocal=q+aSize.z*47.;
       q.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xy;
       q.yz=mat2(cos(b),-sin(b),sin(b),cos(b))*q.yz;
       vP=p+r*q;vN=q;vLight=aSize.z;gl_Position=projectVertex(vP);
      }`,
    fragmentShader: `
       in vec3 vP,vN,vLocal;in float vLight;
       void main(){
         vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
         float g=valueNoise(vLocal*6.),d=valueNoise(vLocal*22.);
         n=normalize(mix(n,normalize(vN),.63)+vec3(g-.5,d-.5,vLight-.5)*.51);
         float s=max(0.,dot(n,uSunDirection));
         vec3 c=(vec3(.18,.27,.39)+uS*(.06+.6*s)*(.4+.60*vLight))*(.44+.51*g+.53*d);
         o=vec4(c,1.);
       }`,
  });
  const bits = addMesh(geometry(0), crystals, 1.68);
  const chunks = addMesh(geometry(2), crystals, 1.69);
  const powder = addMesh(
    geometry(1),
    mat({
      uniforms,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader:
        motion +
        `
      out vec2 q;out vec4 vState;
      void main(){
       float t=uT/60.-aBorn.w;
       if(outside(t)){vValid=0.;gl_Position=vec4(3,3,3,1);return;}
       vec3 p=path(t,2.34);
       float t1=t/aSize.y,r=aLaunch.w*(.14+1.83*t1);
       float a=smoothstep(.0,.13,t1)*(1.-smoothstep(.17,1.,t1));
       a*=smoothstep(r+.03,r+.18,distance(p,uEye));
       q=position.xy;
       vState=vec4(t1,aSize.z*151.,a,aSize.w);
       gl_Position=projectVertex(p+transpose(mat3(uV))*vec3(q*vec2(1.34,.88)*r,0.));
      }`,
      fragmentShader: `
       uniform sampler2D tMist;
       in vec2 q; in vec4 vState;
       void main(){
         vec2 p=q*.38+vState.y+vec2(.13,-.032)*vState.x;
         vec4 n=texture(tMist,p);
         vec4 m=texture(tMist,p*2.7+.17*n.rb+.075*vState.x);
         float c=.79+.82*(n.r-.5)+.39*(m.g-.5)-dot(q,q);
         float a=.19*vState.z*max(0.,c)*(1.-smoothstep(.76,1.,dot(q,q)));
         vec3 l=mix(vec3(.31,.44,.67),vec3(1.47,1.52,1.64),n.b*.64+.36*vState.w);
         o=vec4(l*a,a);
       }`,
    }),
    2.31
  );
  bits.name = 'Gravity and wind-driven spall';
  powder.name = 'Expanding ice dust';
  chunks.visible = bits.visible = powder.visible = false;
  return (visible) => {
    chunks.visible = bits.visible = powder.visible = visible;
  };
}
