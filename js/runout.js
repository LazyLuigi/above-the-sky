// The last two landings run along the outside edge of the summit heightfield.
// Continue its fall line beyond the photogrammetric grid. Subdivide near the
// impact path to avoid losing the long, near-clipped triangles in the wide lens.
export function makeRunout(R) {
  const { THREE: T, mat, addMesh, lightweight, GRAIN, LIGHTING, tGrain } = R.O;
  const rows = lightweight ? 208 : 416,
    cols = lightweight ? 352 : 680;
  const P = [],
    F = [],
    edgeAt = (z) => {
      let a = 12,
        b = 51;
      for (let i = 0; i < 16; i++) {
        const m = (a + b) * 0.5;
        if (R.summitUVAt(m, z)[0] > 1) b = m;
        else a = m;
      }
      return a;
    };
  for (let j = 0; j <= rows; j++) {
    const w = j / rows - 0.5,
      z = -19.5 + 11 * w + 127 * w * w * w,
      limit = edgeAt(z),
      e = R.heightAt(limit, z);
    for (let i = 0; i <= cols; i++) {
      const u = i / cols - 0.5,
        x = 27.5 + 15 * u + 56 * u * u * u - 4 * u * u,
        k = j * (cols + 1) + i;
      const beyond = Math.max(0, x - limit),
        x1 = Math.min(limit, x);
      const rib =
        Math.sin(4 * x - 1.6 * z + 0.63 * Math.cos(z * 4.77)) * 0.015 +
        Math.cos(19 * x + 9 * z) * 0.004 +
        Math.sin(7 * x + 1.6 * z) * 0.012;
      // Do not roughen the narrow contact strip used by the hand solver.
      const distanceFromTrack = Math.abs(z + 21.96 - 0.44 * (x - 26));
      const shoulder = Math.max(0, Math.min(1, (distanceFromTrack - 1.1) * 0.52));
      const crags =
        shoulder *
        (0.23 * Math.sin(2.15 * x + 1.75 * z) +
          0.42 * Math.cos(z * 0.64 + x * 1.1) +
          0.09 * Math.sin(z * 7.2 + x * 4.77));
      const rim =
        shoulder *
        (0.14 * Math.sin(z * 1.72 - x * 0.86 + Math.cos(x * 3.1)) + 0.064 * Math.sin(z * 6.37 + x * 3.17));
      const h =
        beyond > 0
          ? e - beyond * (1.17 + 0.08 * Math.sin(z * 1.6)) - 0.028 * beyond * beyond
          : R.heightAt(x1, z);
      const skirt = Math.max(0, 4 - Math.min(i, j, cols - i, rows - j));
      P.push(x, h + 0.039 + rib + crags + rim - skirt * skirt * 0.28, z);
      if (i * j) F.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setIndex(F);
  geo.computeVertexNormals();
  const tips = Array.from({ length: 10 }, () => new T.Vector3());
  const uniforms = { tGrain: { value: tGrain }, uHeight: { value: 0 }, uTips: { value: tips } };
  const snow = addMesh(
    geo,
    mat({
      side: T.DoubleSide,
      uniforms,
      vertexShader: `
    in vec3 position,normal;out vec3 vP,vN;uniform float uHeight;
    void main(){
      vN=normal; vP=position;vP.y-=uHeight;gl_Position=projectVertex(vP);
    }`,
      fragmentShader:
        LIGHTING +
        GRAIN +
        `
    in vec3 vP,vN;uniform vec3 uTips[10];
    void main(){
      vec3 n=normalize(vN);
      if(n.y<0.)n=-n;
      float v=valueNoise(vP*vec3(3.,1.4,2.2));
      float a=valueNoise(vP*vec3(8.7,4.2,12.));
      float b=valueNoise(vP*vec3(21.,18.,52.));
      float c=valueNoise(vP*vec3(130.,123.,119.));
      vec3 g=normalize(cross(dFdx(vP),dFdy(vP)));
      if(g.y<0.)g=-g;
      n=normalize(mix(n,g,.24)+vec3(b-.5,c-.5,a-.5)*.33);
      float fine=addGrain(vP,.22,n);
      float glow=max(.0,dot(n,uSunDirection));
      float vis=shadow(tArmShadow,uArmShadow,uArmShadowParams,vP,n,.003,.009);
      float occl=1.;
      for(int i=0;i<10;i++)occl=min(occl,.21+.79*smoothstep(.011,.082,distance(uTips[i],vP)));
      float cloud=.09+.91*smoothstep(.38,.87,.61*v+.24*a+.15*b);
      float crust=.55+.31*a+.20*b+.17*c+.40*fine;
      vec3 field=vP*vec3(.85,.44,1.76);
      float scour=valueNoise(field+.32*v);
      float ridge=1.-smoothstep(.015,.092,abs(scour-.46+.085*(a-.5)));
      crust*=1.-ridge*(.15+.15*v);
      float mantle=smoothstep(.1,.92,valueNoise(.47*field+.16*v));
      cloud*=.55+.45*mantle;
      vec3 ambient=sky(n)*.91+vec3(.11,.166,.24)*(.82+.44*v);
      vec3 col=(ambient+uS*glow*cloud*vis*vec3(.88,.84,.83))*crust;
      col+=sparkles(vP,n,glow*cloud*vis);
      float fog=smoothstep(2.2,22.,length(uEye-vP)+3.5*v-1.75);
      fog*=.73+.26*mantle;
      o=vec4(mix(col*occl,vec3(.47,.59,.78),fog),1.);
    }`,
    }),
    0.071
  );
  snow.name = 'Broken snow on the lower slope';
  snow.visible = false;
  return function (t, a) {
    snow.visible = t > 96.77 && t < 105.56;
    if (!snow.visible) return;
    const k = Math.min(1, (t - 96.77) / 0.56);
    uniforms.uHeight.value = 3.1 * (1 - k) * (1 - k);
    for (let i = 0; i < 10; i++) tips[i].copy(a.tips[i]);
  };
}
