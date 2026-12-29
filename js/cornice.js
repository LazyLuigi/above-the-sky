// A fracture follows the same pair of rough surfaces on the living edge
// and on the calved block. No silhouette swaps when the snow comes apart.
import { makeSpall } from './spall.js';
import { smoothStep as S, waveNoise as N } from './summit.js';
export function cornice(R, origin) {
  const { THREE: T, mat, addMesh, lightweight: lo, GRAIN, LIGHTING, tGrain, tGr } = R.O;
  const V = (...a) => new T.Vector3(...a),
    unit = V(1, 1, 1);
  const fixed = { value: new T.Matrix4().makeTranslation(...origin.toArray()) },
    moving = { value: new T.Matrix4() };
  const objects = [];
  // The wrist sits just below the roll-over. A small recess lets the
  // fingertips reach the far side of the wind crust.
  const top = (x) =>
    0.023 * N(x * 4.85, 38) +
    0.009 * N(x * 16, 94) +
    0.004 * N(x * 34, 133) +
    0.128 * S(0.31, 1.8, Math.abs(x)) * N(x * 2.7, 64);
  const lip = (x) =>
    0.027 * N(x * 7, 72) +
    0.014 * N(x * 19, 111) +
    0.004 * N(x * 56, 84) +
    0.26 * S(0.42, 1.85, Math.abs(x)) * N(x, 132);
  const grip = [0.207, -0.238].map((x) => V(x, top(x) - 0.091, lip(x) + 0.038));
  const common = { tGrain: { value: tGrain }, tGr: { value: tGr }, uGrip: { value: grip } };
  function surface(name, geometry, block, rock) {
    const uniforms = { ...common, uLocation: block ? moving : fixed, uStone: { value: +rock } };
    const mesh = addMesh(
      geometry,
      mat({
        side: T.DoubleSide,
        uniforms,
        vertexShader: `
      uniform mat4 uLocation;
      in vec3 position,normal; out vec3 vLocal,vP,vN;
      void main(){
        vP=(uLocation*vec4(position,1.)).xyz; vN=mat3(uLocation)*normal; vLocal=position;
        gl_Position=projectVertex(vP);
      }`,
        fragmentShader:
          LIGHTING +
          GRAIN +
          `
      in vec3 vLocal,vP,vN; uniform sampler2D tGr; uniform float uStone;uniform vec3 uGrip[2];
      void main(){
        vec3 p=vLocal,n=normalize(vN),eye=normalize(uEye-vP);
        vec3 face=normalize(cross(dFdx(vP),dFdy(vP)));
        if(dot(n,eye)<0.)n=-n;
        if(dot(face,eye)<0.)face=-face;
        n=normalize(mix(n,face,.24+.34*uStone));
        float t=uT/60.;
        float a=valueNoise(p*vec3(7.,4.,5.));
        float b=valueNoise(p*vec3(17.,31.,17.)+.44*a);
        float c=valueNoise(p*vec3(61.,72.,56.)+.73*b);
        float d=valueNoise(p*vec3(149.,176.,156.)+.37*c);
        float hollow=.8*a+.20*b;
        float seam=p.y+.093*p.x+.042*(a-.5)+.011*(b-.5)+.004*(c-.5);
        float ice=valueNoise(vec3(p.x*3.,seam*78.,p.z*5.));
        float furrow=1.-smoothstep(.01,.19,abs(ice+.16*(c-.5)-.27));
        float fine=addGrain(p,.23,n);
        n=normalize(n+vec3(c-.5,ice-.5,d-.5)*.24);
        float sun=max(0.,dot(n,uSunDirection));
        float light=.16+.84*shadow(tArmShadow,uArmShadow,uArmShadowParams,vP,n,.003,.006);
        float depth=smoothstep(-.31,-.02,p.y+.065*(b-.5));
        float skyVis=(.78+.22*n.y)*(.74+.28*a)*(.48+.52*depth);
        float scatter=.18+.16*depth+.18*b;
        float crust=.71+.21*b+.16*c+.18*d+.29*fine-.11*furrow;
        vec3 ambient=sky(n)*1.13+vec3(.11,.18,.27)*(.76+.36*a);
        vec3 snow=(ambient*skyVis+uS*sun*light*scatter*vec3(.86,.89,.97))*crust;
        snow+=vec3(.075,.134,.21)*smoothstep(.46,.93,ice)*(.51+.49*depth);
        snow+=sparkles(vP,n,light*sun)*.84;
        snow*=.91+.13*c+.1*d+.32*fine;
        if(uStone>.5){
          vec3 grain=texture(tGr,vec2(p.x+.41*p.z,seam*2.)*1.72).rgb;
          float strata=valueNoise(vec3(p.x*3.4,seam*24.,p.z*9.));
          float edge=clamp(.45+n.y*.57,0.,1.);
          float chalk=smoothstep(.58,.8,.29*b+.29*a+.29*edge+.13*c);
          float val=.029+.071*a+.054*b+.11*strata;
          vec3 rock=vec3(.93,.90,.86)*val*(.58+grain*1.39)*(.87+1.13*edge);
          rock*=sky(n)*2.2+uS*sun*light*(.012+.16*smoothstep(-.28,.4,p.x));
          snow=mix(rock,snow,chalk)*(.58+.42*strata)+vec3(.012,.019,.036)*(.51+edge);
        }else{
          // The load drives thin branch fractures leading to the through-cut.
          float x=p.x+(p.y+.13)*.38+.011*(b-.5);
          float line=p.y+.124-.05*x+.019*sin(x*12.)+.091*(a-.5)+.018*(b-.5)+.007*(c-.5)+.0035*(d-.5);
          line+=.027*abs(fract(x*8.3)-.47)-.019*abs(fract(x*15.1)-.37);
          float k=${block ? 'smoothstep(109.69,110.18,t)*.38+smoothstep(110.2,110.47,t)*.24+smoothstep(110.71,111.06,t)*.38' : '0.'};
          float w=abs(line)+.001*(d-.5);
          float gap=(.005+.009*max(-p.x,.0))*(c+.3)*k*k;
          float span=smoothstep(.03,.08,k*.74-abs(p.x+.168));
          float cut=(1.-smoothstep(.0006,.0012+gap,w))*span;
          snow+=vec3(.16,.18,.21)*span*(1.-smoothstep(0.,.003,abs(line-gap-.002)));
          snow*=1.-span*.3*(1.-smoothstep(0.,.015,abs(line+.008)));
          float branch=abs(x+.085+.65*line+.039*(b-.5)+.021*(c-.5));
          cut+=.83*(1.-smoothstep(.0001,.003,branch))*smoothstep(.57,.98,k)*smoothstep(-.02,.024,line);
          float pocket=1.-smoothstep(-.17,-.033,p.z);
          float slit=smoothstep(.23,.4,abs(p.x))*pocket;
          snow*=vec3(1.)-vec3(.89,.82,.78)*min(1.,cut);
          snow*=1.-.4*slit;
          snow*=.98-.15*(1.-smoothstep(0.,.013,abs(line+.014)))*k;
          for(int i=0;i<2;i++){
            float r=distance(p,uGrip[i]+vec3(0.,.045,-.031));
            float grasp=smoothstep(105.61+.32*float(i),105.73+.32*float(i),t)*(1.-smoothstep(111.35+.14*float(i),111.53+.14*float(i),t));
            snow*=1.-.64*grasp*(1.-smoothstep(.031,.094,r));
          }
        }
        float mist=smoothstep(1.3,12.,length(vP-uEye))*.73;
        o=vec4(mix(snow,vec3(.35,.47,.66),mist),1.);
      }`,
      }),
      0.073
    );
    mesh.name = name;
    mesh.visible = false;
    objects.push(mesh);
  }
  // Patch resolution increases near the hands. Weld normals along each grid.
  function grid(n, m, fn) {
    const verts = [],
      ix = [];
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const k = i + (n + 1) * j;
        verts.push(...fn(i / n, j / m));
        if (i * j) ix.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  }
  function rough(x, y, z) {
    return (
      0.0052 * N(38 * x + 22 * z + 18 * y, 171) +
      0.0031 * N(52 * x - 32 * z - 63 * y, 42) +
      0.0019 * N(126 * x + 133 * y - 98 * z, 517) +
      0.0014 * N(193 * x - 112 * y - 117 * z, 191)
    );
  }
  function cut(side, v, w) {
    return (
      side * (side > 0 ? 0.408 : 0.454) +
      (0.31 - v) * 0.071 +
      side *
        (0.028 * N(v * 5.7 + w * 2.4, 129) +
          0.012 * N(v * 13 - w * 7, 94) +
          0.004 * N(v * 47 + w * 36, 22) +
          0.078 * w)
    );
  }
  function point(x, v, w) {
    // v runs down the face, w into the cliff.
    const h =
      0.273 +
      0.045 * N(6 * x, 145) +
      0.031 * N(13 * x, 162) +
      0.217 * S(0.49, 1.84, Math.abs(x)) * (0.6 + 0.38 * N(2 * x, 31));
    const y =
      top(x) -
      h * v +
      0.037 * w +
      0.117 * S(0.48, 2.1, Math.abs(x)) * N(6.6 * x + 1.6 * w, 69) +
      0.014 * N(x * 14 + w * 8, 192) * S(0, 0.27, w);
    const z = lip(x) - w * 0.421 - 0.023 * Math.pow(1 - v, 10) - 0.101 * Math.pow(v, 4);
    const amp =
      0.018 * N(14 * x + v * 5, 213) + 0.01 * N(v * 8 - 9 * x, 73) + 0.006 * N(v * 17 + 27 * x, 100);
    return [
      x,
      y + 0.6 * rough(x, y, z) + 0.008 * N(w * 12 + x * 8, 170) * S(0, 0.2, w),
      z + amp * S(0, 0.24, v) + rough(-y, z, x) + 0.008 * N(21 * x + 17 * v, 211) * v,
    ];
  }
  for (const s of [-1, 0, 1]) {
    const len = lo ? 88 : 164,
      side = lo ? 30 : 64;
    function slice(u, v, w) {
      let x;
      if (s === 0) x = cut(-1, v, w) * (1 - u) + cut(1, v, w) * u;
      else x = cut(s, v, w) + s * (0.86 * u + 7 * u ** 3);
      return point(x, v, w);
    }
    // Shared interfaces up to the exact moment of fracture.
    const patch = (n, m, fn) =>
      surface(s ? 'Cornice shoulder' : 'Overhanging crust', grid(n, m, fn), !s, false);
    patch(len, side, (u, v) => slice(u, v, 0));
    patch(len, side, (u, w) => slice(u, 0, w));
    patch(len, side, (u, w) => slice(u, 1, w));
    patch(len, side, (u, v) => slice(u, v, 1));
    for (const k of s ? [0] : [0, 1]) patch(side, side, (v, w) => slice(k, v, w));
  }
  surface(
    'Exposed gneiss',
    grid(lo ? 178 : 338, lo ? 164 : 306, (u, v) => {
      const a = 2 * u - 1,
        x = 2.36 * a + 18 * a * a * a,
        y = 0.025 - 1.6 * v - 27 * v * v * v;
      const h = y + 0.38 * x + 0.074 * N(x * 4.5 - 2 * y, 76) + 0.14 * N(x * 2.7 + y, 78);
      const f =
        0.027 * N(h * 9, 123) +
        0.018 * N(h * 24, 72) +
        0.068 * N(13 * x - 6 * y, 233) +
        0.023 * N(h * 34 - 31 * x, 474);
      const k = 0.12 * N(2.8 * x - 1.2 * y, 76) + 0.09 * N(2.5 * x + 3 * y, 52);
      const z =
        -0.348 +
        f * 0.62 +
        k * 0.34 +
        S(0.26, 2, -y) * (0.82 * f + k) +
        S(0.61, 4, Math.abs(x)) * (0.48 * N(x * 0.66, 344) + 0.09 * y);
      return [
        x,
        y +
          top(x) +
          0.63 * rough(x, h, z) +
          S(0.43, 3, Math.abs(x)) * (0.44 * N(x * 1.1, 14) + 0.16 * N(x * 1.8, 45)),
        z + rough(x, y, z),
      ];
    }),
    false,
    true
  );
  const spall = makeSpall(R, origin, grip, lip, top);
  return {
    grip,
    update(t, pose) {
      spall(!!pose);
      for (const o of objects) o.visible = !!pose;
      if (!pose) return;
      moving.value.compose(pose.p, pose.q, unit);
    },
  };
}
