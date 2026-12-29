// Glow: the brightest light spills a little, as in a real lens. The image is reduced five times, then built back up by adding.
export function halo({ THREE, renderer, camera, lightweight }) {
  const g = new THREE.PlaneGeometry(2, 2),
    N = 5,
    S = new THREE.Scene(),
    q = new THREE.Mesh(g);
  let L = 0,
    H = 0,
    C = [];
  q.frustumCulled = false;
  S.add(q);
  const mat = (fragmentBody, u, additive) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { tI: { value: null }, uP: { value: new THREE.Vector2() }, ...u },
      ...(additive
        ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
        : {}),
      vertexShader: `in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `precision highp float;in vec2 vUv;uniform sampler2D tI;uniform vec2 uP;out vec4 o;${fragmentBody}`,
    });
  const highlights = mat(
      `uniform float uE;vec4 p(vec2 d){vec3 c=min(texture(tI,vUv+d*uP).rgb*uE,vec3(40.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,2.6,l);return vec4(c,1.)/(1.+l*.25);}
void main(){vec4 s=p(vec2(0))*2.+p(vec2(1,1))+p(vec2(-1,1))+p(vec2(1,-1))+p(vec2(-1,-1));o=vec4(s.rgb/s.a,1.);}`,
      { uE: { value: 1 } }
    ),
    downsample = mat(
      `vec3 t(vec2 d){return texture(tI,vUv+d*uP).rgb;}void main(){o=vec4((t(vec2(0))*4.+t(vec2(1,1))+t(vec2(-1,1))+t(vec2(1,-1))+t(vec2(-1,-1)))/8.,1.);}`
    ),
    upsample = mat(
      `uniform float uF;vec3 t(vec2 d){return texture(tI,vUv+d*uP).rgb;}void main(){o=vec4((t(vec2(2,0))+t(vec2(-2,0))+t(vec2(0,2))+t(vec2(0,-2))+2.*(t(vec2(1,1))+t(vec2(-1,1))+t(vec2(1,-1))+t(vec2(-1,-1))))/12.*uF,1.);}`,
      { uF: { value: 1 } },
      true
    );
  const renderPass = (m, t, w, h, destination) => {
    m.uniforms.tI.value = t;
    m.uniforms.uP.value.set(1 / w, 1 / h);
    q.material = m;
    renderer.setRenderTarget(destination);
    renderer.render(S, camera);
  };
  return {
    get texture() {
      return C[0]?.texture ?? null;
    },
    applyBloom(t, w, h, expo) {
      if (w !== L || h !== H) {
        L = w;
        H = h;
        for (const c of C) c.dispose();
        const d = lightweight ? 4 : 2;
        C = Array.from(
          { length: N },
          (_, i) =>
            new THREE.WebGLRenderTarget(
              Math.max(4, Math.round(w / d / 2 ** i)),
              Math.max(4, Math.round(h / d / 2 ** i)),
              {
                type: THREE.HalfFloatType,
                minFilter: THREE.LinearFilter,
                magFilter: THREE.LinearFilter,
                depthBuffer: false,
                stencilBuffer: false,
              }
            )
        );
      }
      highlights.uniforms.uE.value = expo;
      renderPass(highlights, t, w * 0.5, h * 0.5, C[0]);
      for (let i = 1; i < N; i++)
        renderPass(downsample, C[i - 1].texture, C[i - 1].width, C[i - 1].height, C[i]);
      for (let i = N - 1; i > 0; i--) {
        upsample.uniforms.uF.value = 1.15;
        renderPass(upsample, C[i].texture, C[i].width, C[i].height, C[i - 1]);
      }
      renderer.setRenderTarget(null);
      return C[0].texture;
    },
  };
}
