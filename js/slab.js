// The crown breaks across the axe trail. Each column has an undeformed
// material coordinate and a moving position. All clocks are film seconds.
export function makeSlab(R) {
  const { THREE, scene, addMesh, mat } = R.O;
  const { heightAt, summitUVAt, summitUniforms } = R;
  const clamp = (t) => Math.max(0, Math.min(1, t));
  let seed = 7942413;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const smooth = (a, b, t) => {
    const x = clamp((t - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  const source = new Set(
    scene.children
      .map((o) => o.material)
      .filter((m) => m?.uniforms?.uPatchActive === summitUniforms.uPatchActive)
  );
  const axe = [...source].find((m) => m.uniforms.tTrailHeight);
  if (!axe) throw new Error('Install the slab after the ice axe terrain patch');
  const cover = { value: 0 };
  const cut = `
    uniform float uBreak;
    float bed(vec2 p){
      vec2 e=min(p-vec2(3.82,-32.22),vec2(15.8,-23.9)-p);
      float rim=min(e.x,e.y);
      return uBreak*smoothstep(.04,.66,rim+.09*(valueNoise(vec3(p*8.,2.))-.5));
    }
  `;
  // The original geometry doubles as the darker, compacted slip bed.
  // Leave the outside perimeter intact. Moving plates hide it before release.
  const trailShader = axe.fragmentShader;
  for (const m of source) {
    if (!m.vertexShader.includes('gl_Position=projectVertex(')) continue;
    m.uniforms.uBreak = cover;
    m.vertexShader = m.vertexShader.replace('void main(){', cut + 'void main(){').replace(
      /gl_Position=projectVertex\((position|vP)\);/,
      `
        if(uBreak>.0) vP.y-=bed(vP.xz)*(.35+.07*valueNoise(vP*5.)+.022*valueNoise(vP*28.));
        gl_Position=projectVertex(vP);`
    );
    m.fragmentShader = m.fragmentShader.replace('void main(){', cut + 'void main(){').replace(
      'o=vec4(c,1.);',
      `
        if(uBreak>.0){
          float r=bed(vP.xz), l=dot(c,vec3(.21,.72,.07));
          float k=valueNoise(vP*vec3(3.,16.,5.))+.4*valueNoise(vP*46.);
          c=mix(c,mix(vec3(.066,.14,.255),vec3(.47,.59,.78),smoothstep(93.3,95.4,uT/60.))*(.42+.69*k)*(.68+.49*min(l,1.)),r);
        } o=vec4(c,1.);`
    );
    m.needsUpdate = true;
  }
  // Alternate broad unsupported shelves with pockets of crushed snow.
  // Noise warps shared points, giving both sides of each fault the same teeth.
  const sites = [
    [7.35, -30.39],
    [8.55, -30.61],
    [6.26, -30.94],
    [5.3, -30.7],
    [6.86, -31.54],
    [7.92, -31.95],
    [7.75, -29.47],
    [6.17, -29.64],
    [8.87, -29.4],
    [9.56, -31.17],
    [9.83, -30.38],
    [5.56, -31.81],
    [6.84, -30.01],
  ];
  for (let i = 0; i < 330; i++) {
    const x = 3.92 + 11.7 * rand(),
      z = -32.17 + 8.17 * rand();
    const d = Math.hypot(x - 7.9, z + 30.5);
    if (d < 1.24 || sites.some(([a, b]) => Math.hypot(a - x, b - z) < 0.65 + 0.57 * smooth(1, 6, d)))
      continue;
    sites.push([x, z]);
  }
  for (const [x, z, r] of [
    [7.04, -29.87, 0.42],
    [8.22, -31.61, 0.39],
    [5.15, -30.85, 0.56],
    [9.75, -29, 0.58],
    [7.52, -28.12, 0.53],
  ]) {
    for (let i = 0; i < 8; i++) {
      const a = x + r * (rand() * 2 - 1),
        b = z + r * (rand() * 2 - 1);
      if (sites.every(([u, v]) => Math.hypot(a - u, b - v) > 0.21)) sites.push([a, b]);
    }
  }
  // The down-slope sheet initially moves as a single mass. Classify the
  // shared edges before warping so both banks agree on the crown.
  const downhill = (x, z) => x > 6.7 && z > -31.5;
  const pos = [],
    uv = [],
    data = [],
    indices = [],
    pieces = [];
  function point(x, z, id, edge, depth, crown = 0) {
    const border = Math.min(x - 3.82, 15.8 - x, z + 32.22, -23.9 - z);
    const f = smooth(0, 0.35, border);
    const X =
      x +
      f *
        (0.069 * Math.sin(z * 6 + x * 1.6) +
          0.024 * Math.sin(z * 22 - x * 3) +
          0.008 * Math.sin(z * 79 + x * 12));
    const Z =
      z +
      f *
        (0.053 * Math.cos(x * 7 + z * 2) +
          0.019 * Math.sin(x * 25 - z * 6) +
          0.009 * Math.cos(x * 62 + z * 9));
    const top = heightAt(X, Z);
    pos.push(X, top - depth * (0.36 + 0.043 * Math.sin(X * 8 + Z * 4)), Z);
    const u = summitUVAt(X, Z);
    uv.push(u[0], u[1]);
    data.push(id, edge, depth, crown);
    return pos.length / 3 - 1;
  }
  for (const [cx, cz] of sites) {
    let poly = [
      [3.82, -32.22],
      [15.8, -32.22],
      [15.8, -23.9],
      [3.82, -23.9],
    ];
    for (const [x, z] of sites) {
      if (cx === x && cz === z) continue;
      const inside = ([u, v]) => (x - cx) * (x + cx - 2 * u) + (z - cz) * (z + cz - 2 * v);
      let a = poly[poly.length - 1],
        s = inside(a);
      const next = [];
      for (const b of poly) {
        const t = inside(b);
        if (s > 0 !== t > 0) {
          const f = s / (s - t);
          next.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        }
        if (t > 0) next.push(b);
        a = b;
        s = t;
      }
      poly = next;
    }
    const id = pieces.length;
    const distance = Math.hypot(cx - 7.95, cz + 30.5);
    const outside = poly.some(([x, z]) => x < 3.83 || x > 15.79 || z < -32.21 || z > -23.91);
    const radius = Math.max(...poly.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    const pivot = new THREE.Vector3(cx, heightAt(cx, cz), cz);
    const sheet = downhill(cx, cz);
    pieces.push({
      pivot,
      outside,
      sheet,
      start: 92.94 + clamp((8.4 - cx) / 3.35) * 1.12 + 0.16 * rand(),
      speed: 1.04 + rand() * 0.61 + 0.18 * (cx - 7.8),
      drift: 0.22 + 0.51 * rand(),
      tilt: rand() - 0.5,
      roll: rand() - 0.5,
      spin: (rand() - 0.5) * (0.24 + 0.2 / Math.max(radius, 0.3)),
      hop: rand() * 0.113,
      distance,
    });
    // A dense shared rim plus rings conforming to the original heightfield.
    const border = [];
    let a = poly[poly.length - 1];
    for (const b of poly) {
      // The midpoint of a Voronoi edge is equidistant from its two sites.
      const mx = (a[0] + b[0]) * 0.5,
        mz = (a[1] + b[1]) * 0.5;
      const r2 = (cx - mx) ** 2 + (cz - mz) ** 2;
      const fault = sites.some(
        ([x, z]) => downhill(x, z) !== sheet && Math.abs((x - mx) ** 2 + (z - mz) ** 2 - r2) < 1e-7
      );
      const crown = fault ? (sheet ? 1 : -1) : 0;
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (R.O.lightweight ? 0.054 : 0.031));
      for (let j = 0; j < n; j++)
        border.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, crown]);
      a = b;
    }
    const rings = Math.max(2, Math.ceil(radius / (R.O.lightweight ? 0.069 : 0.042)));
    const center = point(cx, cz, id, radius, 0),
      count = border.length;
    let prev = 0;
    for (let k = 1; k <= rings; k++) {
      const f = k / rings,
        base = pos.length / 3;
      for (let j = 0; j < count; j++) {
        const [x, z, crown] = border[j],
          h = (j + 1) % count;
        point(cx + (x - cx) * f, cz + (z - cz) * f, id, (1 - f) * Math.hypot(x - cx, z - cz), 0, crown);
        if (k === 1) indices.push(center, base + h, base + j);
        else indices.push(prev + j, prev + h, base + j, base + j, prev + h, base + h);
      }
      prev = base;
    }
    for (let d = 0; d <= 4; d++) {
      const base = pos.length / 3;
      for (let j = 0; j < count; j++) {
        const [x, z, crown] = border[j],
          h = (j + 1) % count;
        point(x, z, id, -1, d * 0.25, crown);
        if (d > 0) indices.push(prev + j, prev + h, base + j, base + j, prev + h, base + h);
      }
      prev = base;
    }
    const bottom = point(cx, cz, id, -1, 1);
    for (let j = 0; j < count; j++) indices.push(bottom, prev + j, prev + ((j + 1) % count));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('plate', new THREE.Float32BufferAttribute(data, 4));
  g.setIndex(indices);
  const transforms = new Float32Array(pieces.length * 16);
  const motion = R.O.dataTexture(transforms, 4, pieces.length, THREE.RGBAFormat, THREE.FloatType, false);
  // Reuse the full snow shader, including microfacets and the exact axe mark.
  const deform = axe.vertexShader.slice(
    axe.vertexShader.indexOf('uniform sampler2D tTrailHeight;'),
    axe.vertexShader.indexOf('void main(){')
  );

  const vertexShader = `
    in vec3 position;in vec2 uv;in vec4 plate;
    out vec2 vUv,vT;out vec3 vP,vRest,vEdge;
    flat out mat3 vTurn;uniform sampler2D tPieces;
    uniform vec4 uPatchBounds;uniform vec3 uShift;uniform mat3 uSlope;uniform float uShow;
    ${deform}
    void main(){
      int j=int(plate.x+.5);
      mat4 pose=mat4(texelFetch(tPieces,ivec2(0,j),0),texelFetch(tPieces,ivec2(1,j),0),
                     texelFetch(tPieces,ivec2(2,j),0),texelFetch(tPieces,ivec2(3,j),0));
      vTurn=mat3(pose);vUv=uv;vEdge=plate.yzw;
      vRest=position;vT=(position.xz-uPatchBounds.xy)/uPatchBounds.zw;
      if(all(greaterThan(vT,vec2(.0)))&&all(lessThan(vT,vec2(1.))))
        vRest.y+=surfaceDisplacement(vT)*(1.-plate.z);
      vP=(pose*vec4(vRest,1.)).xyz;
      vec3 local=transpose(uSlope)*(vP-uShift);
      float side=abs(local.x)+.051*(valueNoise(vRest*13.)-.5);
      float belt=(1.-smoothstep(.63,1.15,side))*smoothstep(-1.55,-1.15,local.z)*(1.-smoothstep(3.55,3.98,local.z));
      vP-=uSlope[1]*uShow*belt*max(0.,local.y+.155);
      gl_Position=projectVertex(vP);
    }`;
  const fragmentShader = trailShader
    .slice(trailShader.indexOf('in vec2 vUv;in vec3 vP;'))
    .replace(
      'void main(){',
      `
      in vec3 vRest,vEdge;flat in mat3 vTurn;
      void main(){
        float T=uT/60.;
        float rough=valueNoise(vRest*47.)+.46*valueNoise(vRest*142.)-.73;
        float age=T-91.80-.335*length((vRest.xz-vec2(7.95,-30.50))*vec2(1.,.79));
        float crown=abs(vEdge.z);
        float crack=smoothstep(-.02,.09,age+.06*rough-.38*(1.-crown));
        float release=smoothstep(92.95,93.62,T);
        if(vEdge.x<-.5){
          vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
          if(dot(n,uEye-vP)<0.)n=-n;
          float d=vEdge.y,k=valueNoise(vRest*vec3(15.,43.,15.));
          float pack=d+.13*(valueNoise(vec3(vRest.xz*4.,1.))-.5)+.028*rough;
          float layer=2.*valueNoise(vec3(vRest.xz*6.,pack*14.))-1.;
          n=normalize(n+vec3(rough,.43*layer,k-.5)*.49);
          float grain=addGrain(vRest,.31,n);
          vec3 blue=vec3(.084,.165,.29)*(.67+.6*k+.23*layer+.32*rough);
          float l=max(dot(n,uSunDirection),0.);
          float rim=1.-smoothstep(.0,.13+.14*k,d);
          vec3 lit=sky(n)*.9+uS*(.16+.38*l)*(.5+.47*k+.33*rough);
          float crust=1.-smoothstep(.10,.38,pack);
          vec3 face=mix(blue,lit,clamp(.43*rim+.26*crust+.26*release+.18*release*l,.0,1.));
          o=vec4(face*(1.+.45*grain)*(1.-.6*d),1.);return;
        }
    `
    )
    .replace(
      '{vec2 e=vec2(1.)/vec2(',
      'if(all(greaterThan(vT,vec2(0.))) && all(lessThan(vT,vec2(1.)))){vec2 e=vec2(1.)/vec2('
    )
    .replace(
      'float F,V=dynamicShadow',
      `
      n=normalize(vTurn*n);
      float tip=clamp(7.*abs(vTurn[0].y),0.,1.);
      directSun=mix(directSun,max(dot(n,uSunDirection),0.),max(release*.87,.68*tip));
      float F,V=dynamicShadow`
    )
    .replace('addGrain(vP,.15,n)', 'addGrain(vRest,.15,n)')
    .replace(
      'o=vec4(c,1.);',
      `
      float edge=vEdge.x+.008*rough;
      float fissure=mix(.002,.013,crown)*(.48+smoothstep(.03,.56,age));
      float line=1.-smoothstep(fissure*.18,fissure+.0035,edge);
      float frost=1.-smoothstep(.0,fissure*3.1,edge);
      float shadow=max(vEdge.z,0.)*(1.-smoothstep(.0,.105+.036*rough,edge));
      c*=1.-crack*(frost*.28+shadow)*vec3(.58,.47,.29);
      c=mix(c,vec3(.058,.107,.18)*(.84+.44*rough),line*crack*(.17+.59*crown)*(1.-.77*release));
      o=vec4(c,1.);`
    );
  const mesh = addMesh(
    g,
    mat({
      side: THREE.DoubleSide,
      defines: { DISTANT: 1 },
      uniforms: { ...axe.uniforms, ...R.shelf, tPieces: { value: motion } },
      vertexShader,
      fragmentShader,
    }),
    0.06
  );
  mesh.name = 'Breaking cornice';
  mesh.visible = false;
  // Once loose, the grains raised by the axe must ride their parent blocks.
  const granular = scene.children.find((o) => o.geometry?.attributes.clumpCenterRadius);
  let anchor;
  if (granular) {
    const material = granular.material;
    material.uniforms.tPieces = { value: motion };
    material.uniforms.uBreak = cover;
    const count = granular.geometry.attributes.clumpCenterRadius.count;
    anchor = new Float32Array(count * 2).fill(NaN);
    granular.geometry.setAttribute(
      'parentPlate',
      new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
    );
    material.vertexShader = material.vertexShader
      .replace(
        'void main(){',
        'in float parentPlate; uniform float uBreak; uniform sampler2D tPieces;void main(){'
      )
      .replace(
        'gl_Position=projectVertex(vP);',
        `
        if(uBreak>.0){
          int j=int(parentPlate+.5);
          mat4 pose=mat4(texelFetch(tPieces,ivec2(0,j),0),texelFetch(tPieces,ivec2(1,j),0),
                         texelFetch(tPieces,ivec2(2,j),0),texelFetch(tPieces,ivec2(3,j),0));
          vP=(pose*vec4(vP,1.)).xyz;
          vN=mat3(pose)*vN;
        }
        gl_Position=projectVertex(vP);`
      );
    material.needsUpdate = true;
  }
  const M = new THREE.Matrix4(),
    euler = new THREE.Euler(),
    center = new THREE.Vector3(),
    dst = new THREE.Vector3();
  return function update(T) {
    const live = T >= 91.79 && T < 97.4;
    mesh.visible = live;
    cover.value = live ? 1 : 0;
    if (!live) return;
    if (granular && granular.visible) {
      const { clumpCenterRadius: centers, parentPlate: parents } = granular.geometry.attributes;
      for (let j = 0; j < centers.count; j++) {
        const x = centers.getX(j),
          z = centers.getZ(j);
        if (anchor[j * 2] === x && anchor[j * 2 + 1] === z) continue;
        anchor[j * 2] = x;
        anchor[j * 2 + 1] = z;
        let nearest = Infinity,
          idx = 0;
        for (let i = 0; i < sites.length; i++) {
          const [u, v] = sites[i],
            s = (u - x) ** 2 + (v - z) ** 2;
          if (s < nearest) {
            nearest = s;
            idx = i;
          }
        }
        parents.setX(j, idx);
      }
      parents.needsUpdate = true;
    }
    // Let the accelerating debris take over before the first hand contact.
    const breakup = smooth(92.93, 94.03, T);
    for (let i = 0; i < pieces.length; i++) {
      const b = pieces[i],
        p = b.pivot;
      const dt = b.outside ? 0 : Math.max(0, T - b.start);
      const open = b.outside
        ? 0
        : smooth(91.8 + 0.335 * b.distance, 92.45 + 0.335 * b.distance, T) * (0.09 + 0.91 * breakup);
      const reach = b.outside ? 0 : (1 - smooth(1.7, 3.8, Math.abs(p.z + 30.5))) * (1 - breakup);
      const front = T - 0.105 * Math.abs(p.z + 30.5);
      const slip = b.sheet
        ? reach * (0.27 * smooth(92.19, 92.48, front) + 0.73 * smooth(92.51, 93.15, front))
        : 0;
      const heel = b.sheet ? 0 : reach * smooth(5.43, 6.17, p.x) * smooth(92.91, 93.32, front);
      const run = Math.min(dt * dt * b.speed, 13),
        shear = smooth(0, 0.48, dt);
      const x = p.x + run + 0.041 * open * (p.x - 7.95) + 0.12 * shear * b.tilt + 0.245 * slip + 0.054 * heel;
      const z = p.z + run * b.drift + 0.036 * open * (p.z + 30.5) + 0.093 * slip;
      const ground = heightAt(x, z),
        sink = smooth(3.2, 6.1, run) * 1.04;
      const y =
        ground +
        0.003 +
        b.hop * Math.sin(Math.min(1, dt * 1.33) * Math.PI) -
        sink -
        0.042 * open -
        (0.116 + 0.062 * smooth(6.7, 8.6, p.x)) * slip -
        0.123 * heel;
      const a = Math.min(dt * dt * 1.1, 2.4);
      euler.set(
        a * b.tilt * 0.44 + 0.033 * slip,
        a * b.spin,
        a * b.roll * 0.51 - 0.093 * slip - 0.172 * heel,
        'YXZ'
      );
      M.makeRotationFromEuler(euler);
      center.copy(p).applyMatrix4(M);
      M.setPosition(dst.set(x, y, z).sub(center));
      M.toArray(transforms, i * 16);
    }
    motion.needsUpdate = true;
  };
}
