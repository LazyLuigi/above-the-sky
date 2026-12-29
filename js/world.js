// The world: a modelled snow ridge, lit by a computed sun and sky.
import * as THREE from 'three';
import { RIDGE_END, joinHeight } from './ridge.js';
import { extend } from './summit.js';
import { curve, GLSL as COLOR_GRADING } from './grading.js';
import { halo } from './halo.js';

const decodeBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;

export async function createWorld(
  canvas,
  { base = 'assets/', measure = false, lightweight = false, lowPower = false, onProgress = () => {} } = {}
) {
  /* every file starts downloading at once; progress counts the bytes received */
  const FILE_SIZES = {
    'arm.json': 3597,
    'summit_n.jpg': 2793,
    'ground_n.jpg': 2390,
    'mountains.webp': 1985,
    'rock_front_n.jpg': 1926,
    'eagle.json': 1677,
    'glove_n.jpg': 1459,
    'fighter.json': 1377,
    'snow-clumps.json': 1331,
    'ground_pos.png': 1123,
    'rock_back_n.jpg': 1055,
    'boot_n.jpg': 1054,
    'rock_front.json': 939,
    'hand_n.jpg': 806,
    'hand2.json': 778,
    'rock_front_a.webp': 777,
    'eagle_b.webp': 706,
    'rock_back_a.webp': 696,
    'noise3d.webp': 673,
    'sleeve_n.jpg': 671,
    'eagle_a.webp': 654,
    'hand.json': 637,
    'summit_h.png': 614,
    'leg_n.jpg': 597,
    'rock_back.json': 554,
    'ground_s.webp': 525,
    'axe_n.jpg': 496,
    'hand2_n.jpg': 457,
    'fighter_b.webp': 452,
    'summit_s.webp': 440,
    'backdrop.webp': 347,
    'fighter_a.webp': 334,
    'left.webp': 293,
    'axe-trail_h.png': 286,
    'ground_i_t.webp': 251,
    'ground_a.webp': 245,
    'rock_back_v.webp': 233,
    'boot_a.webp': 174,
    'glove_a.webp': 172,
    'rock_front_v.webp': 150,
    'axe_a.webp': 139,
    'hand_a.webp': 137,
    'rear.webp': 133,
    'fabric.webp': 98,
    'ground_i.webp': 91,
    'scene.json': 80,
    'clouds.webp': 76,
    'hand2_a.webp': 68,
    'sleeve_a.webp': 59,
    'axe-trail.json': 57,
    'backdrop_t.webp': 54,
    'summit_o.webp': 49,
    'axe-trail_o.webp': 47,
    'distance.json': 29,
    'summit.json': 23,
    'leg_a.webp': 22,
    'left_t.webp': 21,
    'right_t.webp': 14,
    'rear_t.webp': 13,
    'fabric_t.webp': 10,
    'right.webp': 10,
    'left.json': 1,
    'ground.json': 1,
    'rear.json': 1,
    'right.json': 1,
    'backdrop.json': 1,
  };
  // phones and small machines: reduced images, kept in assets/p/; four times less graphics memory
  const SMALL_FILE_SIZES = {
    'ground_n.jpg': 1018,
    'summit_n.jpg': 831,
    'rock_front_n.jpg': 567,
    'boot_n.jpg': 471,
    'mountains.webp': 463,
    'hand_n.jpg': 420,
    'glove_n.jpg': 409,
    'axe_n.jpg': 273,
    'rock_back_n.jpg': 259,
    'eagle_b.webp': 239,
    'leg_n.jpg': 239,
    'hand2_n.jpg': 238,
    'fighter_b.webp': 208,
    'ground_s.webp': 200,
    'rock_front_a.webp': 198,
    'eagle_a.webp': 187,
    'sleeve_n.jpg': 175,
    'summit_s.webp': 155,
    'fighter_a.webp': 152,
    'ground_i_t.webp': 138,
    'ground_a.webp': 95,
    'rock_back_a.webp': 90,
    'boot_a.webp': 87,
    'backdrop.webp': 76,
    'hand_a.webp': 67,
    'left.webp': 65,
    'rock_back_v.webp': 64,
    'ground_i.webp': 54,
    'rock_front_v.webp': 49,
    'glove_a.webp': 47,
    'axe_a.webp': 39,
    'hand2_a.webp': 35,
    'rear.webp': 24,
    'backdrop_t.webp': 18,
    'leg_a.webp': 11,
    'sleeve_a.webp': 10,
    'left_t.webp': 9,
    'rear_t.webp': 6,
  };
  if (lightweight) Object.assign(FILE_SIZES, SMALL_FILE_SIZES);
  const path = (f) => base + (lightweight && SMALL_FILE_SIZES[f] ? 'p/' : '') + f;
  const TOTAL = Object.values(FILE_SIZES).reduce((a, b) => a + b, 0);
  let received = 0;
  const loadData = async (f, attempt = 0) => {
    try {
      const r = await fetch(path(f));
      if (!r.ok) throw new Error(f + ' ' + r.status);
      if (!r.body?.getReader) {
        const b = await r.blob();
        received += FILE_SIZES[f];
        onProgress(received / TOTAL);
        return b;
      }
      const l = r.body.getReader(),
        m = [];
      let n = 0;
      try {
        for (;;) {
          const { done, value } = await l.read();
          if (done) break;
          m.push(value);
          const k = Math.min(value.length / 1024, Math.max(0, FILE_SIZES[f] - n));
          n += k;
          received += k;
          onProgress(received / TOTAL);
        }
      } catch (e) {
        received -= n;
        throw e;
      }
      received += FILE_SIZES[f] - n;
      onProgress(received / TOTAL);
      return new Blob(m, { type: r.headers.get('content-type') ?? '' });
    } catch (e) {
      if (attempt > 2) throw e;
      await new Promise((q) => setTimeout(q, 700 * (attempt + 1)));
      return loadData(f, attempt + 1);
    }
  };
  const downloads = Object.fromEntries(Object.keys(FILE_SIZES).map((f) => [f, loadData(f)]));
  for (const q of Object.values(downloads)) q.catch(() => {});
  const takeFile = (f) => {
    const q = downloads[f];
    delete downloads[f];
    return q;
  }; // each file is used only once: it leaves memory right away
  const loadJSON = async (f) => JSON.parse(await (await takeFile(f)).text());
  const S = await loadJSON('scene.json');
  const CAM = new Float32Array(decodeBytes(S.cam)); // quaternion (4), position (3), exposure (1) per frame
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: measure,
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  renderer.setPixelRatio(1);
  const gl = renderer.getContext(),
    TMAX = renderer.capabilities.maxTextureSize,
    ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  /* ---------- textures ---------- */
  const SINGLE_CHANNEL = new Set([
      'ground_i_t.webp',
      'backdrop_t.webp',
      'left_t.webp',
      'right_t.webp',
      'rear_t.webp',
      'fabric_t.webp',
      'summit_s.webp',
      'ground_s.webp',
      'rock_front_v.webp',
      'rock_back_v.webp',
      'clouds.webp',
    ]),
    DUAL_CHANNEL = new Set(['summit_n.jpg', 'summit_o.webp', 'axe-trail_o.webp']); // images with only one or two useful channels
  // an unpacked image weighs tens of MB: they go through one at a time, straight to the graphics card, then get closed
  let activeDecodes = 0;
  const decodeQueue = [],
    acquireSlot = () =>
      activeDecodes < (lightweight ? 1 : 3)
        ? (activeDecodes++, null)
        : new Promise((q) => decodeQueue.push(q)),
    releaseSlot = () => {
      const q = decodeQueue.shift();
      if (q) q();
      else activeDecodes--;
    };
  const image = async (f, o = {}) => {
    const blob = await takeFile(f);
    await acquireSlot();
    try {
      return await decodeTexture(f, blob, o);
    } finally {
      releaseSlot();
    }
  };
  const decodeTexture = async (f, blob, o) => {
    let bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const lim = lowPower ? 1536 : lightweight ? Math.min(TMAX, 4096) : TMAX,
      k = Math.max(bm.width, bm.height) / lim;
    if (k > 1) {
      const l = Math.floor(bm.width / k),
        h = Math.floor(bm.height / k);
      let b2 = null;
      try {
        b2 = await createImageBitmap(bm, { resizeWidth: l, resizeHeight: h, resizeQuality: 'high' });
      } catch {
        /* old browser: go through a canvas */
      }
      if (!b2 || b2.width !== l) {
        const c = document.createElement('canvas');
        c.width = l;
        c.height = h;
        c.getContext('2d').drawImage(bm, 0, 0, l, h);
        b2 = c;
      }
      bm.close();
      bm = b2;
    }
    const t = new THREE.Texture(bm);
    t.flipY = false;
    t.premultiplyAlpha = false;
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = o.tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = !o.skipMipmaps;
    t.minFilter = o.skipMipmaps ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = o.skipMipmaps ? 1 : ANISO;
    if (SINGLE_CHANNEL.has(f)) t.format = THREE.RedFormat;
    else if (DUAL_CHANNEL.has(f)) t.format = THREE.RGFormat;
    t.needsUpdate = true;
    const l = bm.width,
      h = bm.height;
    renderer.initTexture(t);
    if (bm.close) bm.close();
    else bm.width = bm.height = 0;
    t.source.data = { width: l, height: h };
    return t;
  };
  // colours and transparency travel as two opaque images, joined here on the graphics card: decoders that multiply one by the other would ruin the colours wherever the transparency is low
  const combineAlpha = async (f) => {
    const [c, a] = await Promise.all([
        image(f, { skipMipmaps: true }),
        image(f.replace('.webp', '_t.webp'), { skipMipmaps: true }),
      ]),
      { width, height } = c.source.data;
    const r = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      anisotropy: ANISO,
    });
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      uniforms: { c: { value: c }, a: { value: a } },
      vertexShader: `in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `precision highp float;uniform highp sampler2D c,a;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/vec2(textureSize(c,0));o=vec4(texture(c,u).rgb,texture(a,u).r);}`,
    });
    const s = new THREE.Scene(),
      g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    g.frustumCulled = false;
    s.add(g);
    renderer.setRenderTarget(r);
    renderer.render(s, new THREE.Camera());
    renderer.setRenderTarget(null);
    m.dispose();
    g.geometry.dispose();
    c.dispose();
    a.dispose();
    return r.texture;
  };
  const dataTexture = (a, w, h, format, type, lin = true) => {
    const t = new THREE.DataTexture(a, w, h, format, type);
    t.minFilter = t.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  const toHalfFloats = (f) => {
    const h = new Uint16Array(f.length);
    for (let i = 0; i < f.length; i++) h[i] = THREE.DataUtils.toHalfFloat(f[i]);
    return h;
  };
  const tTone = dataTexture(
    toHalfFloats(new Float32Array(decodeBytes(S.tone))),
    512,
    1,
    THREE.RedFormat,
    THREE.HalfFloatType
  );
  const tInv = dataTexture(
    toHalfFloats(new Float32Array(decodeBytes(S.inv))),
    256,
    1,
    THREE.RedFormat,
    THREE.HalfFloatType
  );
  async function pixels(f) {
    // exact bytes of a PNG, read without a canvas: some browsers add noise to it
    const blob = await takeFile(f);
    try {
      const u = new Uint8Array(await blob.arrayBuffer()),
        v = new DataView(u.buffer),
        w = v.getUint32(16),
        h = v.getUint32(20),
        l = w * 3,
        m = [],
        data = new Uint8Array(l * h);
      for (let i = 8; i < u.length; ) {
        const n = v.getUint32(i);
        if (v.getUint32(i + 4) === 0x49444154) m.push(u.subarray(i + 8, i + 8 + n));
        i += 12 + n;
      }
      const z = new Uint8Array(
        await new Response(new Blob(m).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
      );
      if (z.length !== (l + 1) * h) throw new Error(f);
      for (let y = 0, p = 0; y < h; y++) {
        const t = z[p++],
          o = y * l;
        for (let x = 0; x < l; x++) {
          const a = x > 2 ? data[o + x - 3] : 0,
            b = y ? data[o + x - l] : 0,
            c = x > 2 && y ? data[o + x - l - 3] : 0;
          let r = t === 1 ? a : t === 2 ? b : t === 3 ? (a + b) >> 1 : 0;
          if (t === 4) {
            const A = Math.abs(b - c),
              B = Math.abs(a - c),
              C = Math.abs(a + b - 2 * c);
            r = A <= B && A <= C ? a : B <= C ? b : c;
          }
          data[o + x] = z[p++] + r;
        }
      }
      return { data, stride: 3 };
    } catch {
      const bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
        c = document.createElement('canvas');
      c.width = bm.width;
      c.height = bm.height;
      const x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
      x.drawImage(bm, 0, 0);
      const d = x.getImageData(0, 0, bm.width, bm.height);
      bm.close();
      c.width = c.height = 0;
      return { data: d.data, stride: 4 };
    }
  }

  /* ---------- shaders ---------- */
  const v3 = (a) => new THREE.Vector3(...a);
  const U = {
    // shared variables
    uV: { value: new THREE.Matrix4() },
    uEye: { value: new THREE.Vector3() },
    uL: { value: new THREE.Vector4(S.F / 960, S.K, 9 / 16, 0.05) },
    uSunDirection: { value: v3(S.sun).normalize() },
    uS: { value: v3(S.S) },
    uA0: { value: new THREE.Vector3(S.amb[0][0], S.amb[1][0], S.amb[2][0]) },
    uA1: {
      value: new THREE.Matrix3().set(
        S.amb[0][1],
        S.amb[0][2],
        S.amb[0][3],
        S.amb[1][1],
        S.amb[1][2],
        S.amb[1][3],
        S.amb[2][1],
        S.amb[2][2],
        S.amb[2][3]
      ),
    },
    uT: { value: 0 },
    uMode: { value: 0 },
    uFreeView: { value: 0 },
    uDistanceGain: { value: 1 },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    tInv: { value: tInv },
    tDynamicShadow: { value: null },
    uDynamicShadow: { value: new THREE.Matrix4() },
    uDynamicShadowParams: { value: new THREE.Vector4(1, 1, 1, 0) },
    uBoots: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    uIceAxe: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    tArmShadow: { value: null },
    uArmShadow: { value: new THREE.Matrix4() },
    uArmShadowParams: { value: new THREE.Vector4(1, 1, 1, 0) },
    tStaticShadow: { value: null },
    uStaticShadow: { value: new THREE.Matrix4() },
    uStaticShadowParams: { value: new THREE.Vector4(1, 1, 1, 0) },
  };
  const SHARED = `precision highp float;precision highp int;precision highp sampler2D;precision highp samplerCube;
uniform mat4 uV;uniform vec3 uEye,uSunDirection,uS,uA0;uniform mat3 uA1;uniform vec4 uL;uniform float uT,uFreeView,uDistanceGain;uniform vec2 uResolution;uniform int uMode;uniform vec4 uBoots[4],uIceAxe[2];uniform sampler2D tInv,tDynamicShadow,tStaticShadow,tArmShadow;uniform mat4 uDynamicShadow,uStaticShadow,uArmShadow;uniform vec4 uDynamicShadowParams,uStaticShadowParams,uArmShadowParams;
#define PI 3.14159265
float barrelScale(float r){if(uL.y<=0.)return 1.;float A=2./sqrt(3.*uL.y);return r<1e-4?1.:A*sinh(asinh(3.*r/A)/3.)/r;}
// lens of the original video (barrel distortion), applied to every vertex
VARYING_DECL
vec4 projectVertex(vec3 P){vec3 c=(uV*vec4(P,1.)).xyz;float z=-c.z;vec2 u=c.xy/max(z,1e-3);float r=length(u);vValid=z>.02&&r<6.?1.:0.;vec2 s=u*barrelScale(r)*uL.x;return vec4(s.x*z,s.y/uL.z*z,z-2.*uL.w,z);}
vec3 deocta(vec2 e){vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);float t=max(-n.y,0.);n.x+=n.x>=0.?-t:t;n.z+=n.z>=0.?-t:t;return normalize(n);}
float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float valueNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 hdr(vec3 c){c=c*(255./256.)+.5/256.;return vec3(texture(tInv,vec2(c.r,.5)).r,texture(tInv,vec2(c.g,.5)).r,texture(tInv,vec2(c.b,.5)).r);}
vec3 sky(vec3 n){return max(uA0+uA1*n,vec3(.004));}
// cast shadow: the farther the obstacle, the wider the penumbra (true diameter of the sun)
float shadow(sampler2D t,mat4 m,vec4 p,vec3 P,vec3 n,float normalOffset,float diff){if(p.w<.5)return 1.;vec3 q=(m*vec4(P+n*normalOffset,1.)).xyz*.5+.5;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.||q.z<0.)return 1.;float a=h1(vec3(gl_FragCoord.xy,uT))*6.283,bi=.004/p.y,s=0.,dm=0.,nb=0.;
for(int i=0;i<6;i++){float k=a+float(i)*2.39996,r=sqrt((float(i)+.5)/6.)*(.012*p.x+2.*p.z),d=texture(t,q.xy+vec2(cos(k),sin(k))*r).r;if(d<q.z-bi){dm+=q.z-d;nb+=1.;}}
if(nb<.5)return 1.;float r=dm/nb*p.y*.009*p.x;r=clamp(sqrt(r*r+diff*diff*p.x*p.x),1.1*p.z,.03);for(int i=0;i<16;i++){float k=a+float(i)*2.39996+1.,e=sqrt((float(i)+.5)/16.);s+=texture(t,q.xy+vec2(cos(k),sin(k))*e*r).r<q.z-bi?0.:1.;}return s/16.;}
float softShadow(sampler2D t,mat4 m,vec4 p,vec3 P,vec3 n,float normalOffset){if(p.w<.5)return 1.;vec3 q=(m*vec4(P+n*normalOffset,1.)).xyz*.5+.5;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.||q.z<0.)return 1.;float a=h1(vec3(gl_FragCoord.xy,uT))*6.283,bi=.004/p.y,s=0.;for(int i=0;i<24;i++){float k=a+float(i)*2.39996,e=sqrt((float(i)+.5)/24.)*.034*p.x;s+=texture(t,q.xy+vec2(cos(k),sin(k))*e).r<q.z-bi?0.:1.;}return s/24.;}
float contact(vec3 P){float o=1.;for(int i=0;i<4;i+=2)if(uBoots[i+1].w>.5){vec3 a=uBoots[i].xyz,b=uBoots[i+1].xyz-a,p=P-a;float d=length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.))-uBoots[i].w;o*=mix(.26,1.,pow(smoothstep(-.03,.17,d),.8));}return o;}
float bootImprint(vec3 P){float o=1.;for(int i=0;i<4;i+=2)if(uBoots[i+1].w>.5){vec3 a=uBoots[i].xyz,b=uBoots[i+1].xyz-a,p=P-a;float d=length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.))-uBoots[i].w;if(d<.06){float k=valueNoise(P*55.)+.5*valueNoise(P*150.);o*=mix(.20,1.,smoothstep(-.012+.006*k,.010+.024*k,d));}}return o;}
// ice axe hole: dark rim, broken snow around it
float axeHole(vec3 P){if(uIceAxe[1].w<.5)return 1.;vec3 a=uIceAxe[0].xyz,b=uIceAxe[1].xyz-a,p=P-a;float d=length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.))-uIceAxe[0].w;if(d>.05)return 1.;float k=valueNoise(P*190.)+.5*valueNoise(P*410.);return mix(.16,1.,smoothstep(-.003+.006*k,.006+.012*k,d))*(1.+.30*(k-.72)*smoothstep(.045,.012,d));}
float dynamicShadow(vec3 P,vec3 n,out float F){F=0.;if(uDynamicShadowParams.w<.5)return 1.;vec3 q=(uDynamicShadow*vec4(P+n*.004,1.)).xyz*.5+.5;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.||q.z<0.)return 1.;float T=1./uDynamicShadowParams.z;vec2 b=textureLod(tDynamicShadow,q.xy,log2(.022*uDynamicShadowParams.x*T)).rg;if(b.r<.002)return 1.;float D=(q.z-b.g/b.r)*uDynamicShadowParams.y;if(D<=0.)return 1.;float r=max(sqrt(D*D*5.6e-5+1.4e-5)*uDynamicShadowParams.x,1.1*uDynamicShadowParams.z),l=log2(max(r*T*.62,1.)),s=0.,g=.11*uDynamicShadowParams.x,m=log2(g*T*.8);for(int i=0;i<12;i++){float k=float(i)*2.39996,e=sqrt((float(i)+.5)/12.);vec2 d=vec2(cos(k),sin(k))*e;s+=textureLod(tDynamicShadow,q.xy+d*r,l).r;if(i<5)F+=textureLod(tDynamicShadow,q.xy+d*1.55*g,m).r;}F=smoothstep(.35,.85,1.-F/5.);return 1.-s/12.*smoothstep(0.,.02,D);}   // climber's shadow: the silhouette seen from the sun, blurred with distance; F: share of sunlit snow some ten centimetres around
`;
  const mat = ({ backdrop, ...o }) => {
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: o.side ?? THREE.FrontSide,
      ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'backdrop')),
      uniforms: { ...U, ...o.uniforms },
      vertexShader:
        SHARED.replace('VARYING_DECL', 'out float vValid;').replace(
          /float shadow\([\s\S]*?float dynamicShadow[^\n]*\n/,
          ''
        ) + o.vertexShader,
      fragmentShader:
        SHARED.replace('VARYING_DECL', 'in float vValid;').replace(/vec4 projectVertex[^\n]*\n/, '') +
        'layout(location=0) out vec4 o;\n' +
        (backdrop
          ? o.fragmentShader
          : o.fragmentShader.replace('void main(){', 'void main(){if(vValid<.999)discard;')),
    });
    return m;
  };
  const FADE = {
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  }; // fades without leaving the opaque draw order
  const scene = new THREE.Scene(),
    camera = new THREE.Camera();
  scene.matrixAutoUpdate = false;
  const addMesh = (g, m, drawOrder = 0) => {
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.renderOrder = drawOrder;
    scene.add(o);
    return o;
  };

  /* ---------- sky ---------- */
  const L = await loadJSON('distance.json'),
    fullscreenQuad = new THREE.PlaneGeometry(2, 2),
    coef = L.sky;
  const f = (x) => Number(x).toExponential(6);
  const SKY = `const float SKY_COEFFICIENTS[39]=float[39](${coef.flat().map(f).join(',')});
uniform sampler2D tClouds;
vec3 clearSky(float az,float el){float e=max(el,-2.),g=radians(az-126.8),c1=cos(g),s1=sin(g),c2=cos(2.*g);float h1_=exp(-e/2.2),h2=exp(-e/6.5),h3=exp(-e/18.);float b[13]=float[13](1.,h1_,h2,h3,e/40.,c1,c1*h2,c1*h3,s1,s1*h2,s1*h3,c2,c2*h3);vec3 r=vec3(0);for(int i=0;i<13;i++)r+=b[i]*vec3(SKY_COEFFICIENTS[3*i],SKY_COEFFICIENTS[3*i+1],SKY_COEFFICIENTS[3*i+2]);return exp(r);}
`;
  const [tClouds, tMountains] = await Promise.all([
    image('clouds.webp', { skipMipmaps: true }),
    image('mountains.webp'),
  ]);
  const AZ = L.az,
    EL = L.el,
    fl = (x) => Number(x).toFixed(6);
  const uSkyStretch = { value: 1 }; // tall image: the blue stretches towards the zenith instead of falling to black
  addMesh(
    fullscreenQuad,
    mat({
      backdrop: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tClouds: { value: tClouds },
        tM: { value: tMountains },
        uVignette: { value: new THREE.Matrix3() },
        uSkyStretch,
      },
      vertexShader: `in vec3 position;out vec2 vQ;void main(){vQ=position.xy;vValid=1.;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `in vec2 vQ;uniform mat3 uVignette;uniform float uSkyStretch;uniform sampler2D tM;${SKY}
vec3 meanSky(float el){float e=max(el,-2.),b[5]=float[5](1.,exp(-e/2.2),exp(-e/6.5),exp(-e/18.),e/40.);vec3 r=vec3(0);for(int i=0;i<5;i++)r+=b[i]*vec3(SKY_COEFFICIENTS[3*i],SKY_COEFFICIENTS[3*i+1],SKY_COEFFICIENTS[3*i+2]);return exp(r);}
void main(){vec2 q=vec2(vQ.x,vQ.y*uL.z)/uL.x;q*=1.+uL.y*dot(q,q);vec3 d=normalize(uVignette*vec3(q,-1.));float el=degrees(asin(clamp(d.y,-1.,1.))),az=degrees(atan(d.x,-d.z));
float w_=1.;vec3 fi_=vec3(0);if(uFreeView>.5&&az<-50.){float e=max(el,0.);w_=smoothstep(-86.,-50.,az);vec3 k=e/vec3(15.5,16.5,17.);fi_=(vec3(.27,.20,.215)*exp(-k*k)+.015-vec3(0.,.04,.10)*exp(-e*.5))*min((-50.-az)/36.,1.)*(1.-w_)*smoothstep(-125.,-90.,az);}   // on the left, past the original video: same hue, without the frame edges
float eh=max(el-18.,0.),ep=el-(1.-uSkyStretch)*(eh-9.*(1.-exp(-eh/9.)));ep=min(ep,60.);vec3 c=clearSky(az,ep);if(uSkyStretch<1.){vec3 m=meanSky(ep);c=m*pow(c/m,vec3(1.-smoothstep(28.,82.,el)));w_*=1.-smoothstep(${fl(EL[1] - 16)},${fl(EL[1] - 1)},el);}c*=exp(fi_);
vec2 uv=vec2((az-(${fl(AZ[0])}))/${fl(AZ[1] - AZ[0])},(${fl(EL[1])}-el)/${fl(((EL[1] - EL[0]) * 620) / 1536)});
if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){float k=texture(tClouds,uv).r;if(uFreeView>.5)k*=smoothstep(3.4,4.8,length(vec2(az+57.5,(el-12.4)*.8)));c+=k*k*vec3(${L.cloud.map(fl).join(',')});}
c*=uDistanceGain;if(uFreeView>.5){float g=degrees(acos(clamp(dot(d,uSunDirection),-1.,1.)));c=min(c,vec3(1.1,1.,1.));c+=vec3(1.5,1.02,.62)*(.55*exp(-g/2.6)+.20*exp(-g/11.))+vec3(60.,48.,32.)*smoothstep(.62,.44,g);}
// Drifting high ice haze above the cornice. A world-space dome also
// keeps the sky continuous while the lens swings through the zenith.
if(uT>6306.){
  vec3 p=d*vec3(2.4,8.,6.)+vec3(-.012,.003,.008)*(uT/60.);
  float a=valueNoise(p),b=valueNoise(p*2.31+.8*a),f=valueNoise(p*6.2+b*.36);
  float g=valueNoise(p*16.1+.63*f);
  float veil=smoothstep(.32,.83,.5*a+.28*b+.14*f+.08*g);
  float high=smoothstep(.06,.68,d.y);
  vec3 mist=mix(vec3(.49,.65,.82),vec3(.113,.25,.415),high);
  mist+=vec3(.49,.54,.61)*veil*(.83-.47*high);
  mist+=vec3(1.,.79,.48)*pow(max(0.,dot(d,uSunDirection)),4.);
  c=mix(c,mist,.83*smoothstep(.045,.29,d.y));
}
if(el<-8.){vec3 g=hdr(textureLod(tM,vec2(clamp((az-(${fl(AZ[0])}))/${fl(AZ[1] - AZ[0])},.02,.98),min((${fl(EL[1])}-el)/${fl(EL[1] - EL[0])},.93)),6.).rgb)*uDistanceGain;c=mix(c,g,smoothstep(-8.,-20.,el));}   // below everything that was filmed: the tone of the valley next to it
o=vec4(c,1.);}`,
    }),
    -10
  ).onBeforeRender = function () {
    this.material.uniforms.uVignette.value.setFromMatrix4(U.uV.value).transpose();
    this.material.uniformsNeedUpdate = true;
  };

  /* ---------- mountains: relief at its true distance (1 to 2 km) ---------- */
  function gridMesh(nx, ny) {
    const p = new Float32Array(nx * ny * 3),
      id = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let a = 0;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        p[a++] = i / (nx - 1);
        p[a++] = j / (ny - 1);
        p[a++] = 0;
      }
    a = 0;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const q = j * nx + i;
        id[a++] = q;
        id[a++] = q + nx;
        id[a++] = q + 1;
        id[a++] = q + 1;
        id[a++] = q + nx;
        id[a++] = q + nx + 1;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(new THREE.BufferAttribute(id, 1));
    return g;
  }
  const halfValue = (b, k) => {
    const u = new Uint16Array(decodeBytes(b)),
      r = new Float32Array(u.length);
    for (let i = 0; i < r.length; i++) r[i] = u[i] * k;
    return toHalfFloats(r);
  };
  const u16 = (b) => new Uint16Array(decodeBytes(b));
  const distantDepth = dataTexture(
      halfValue(L.w, 1e-7 * 1024),
      L.nw[0],
      L.nw[1],
      THREE.RedFormat,
      THREE.HalfFloatType
    ),
    hor = u16(L.h),
    hF = new Float32Array(hor.length);
  for (let i = 0; i < hF.length; i++) hF[i] = (hor[i] - 32768) / 400;
  const tHorizon = dataTexture(toHalfFloats(hF), L.nh, 1, THREE.RedFormat, THREE.HalfFloatType),
    C = `vec3(${L.c.map(fl).join(',')})`;
  const DIR = `vec3 dirAE(float az,float el){az=radians(az);el=radians(el);return vec3(cos(el)*sin(az),sin(el),-cos(el)*cos(az));}`;
  const mountains = addMesh(
    gridMesh(400, 150),
    mat({
      ...FADE,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: { tM: { value: tMountains }, tW: { value: distantDepth }, tH: { value: tHorizon } },
      vertexShader: `in vec3 position;uniform sampler2D tW;out vec2 vUv;${DIR}
void main(){vUv=position.xy;float w=texture(tW,vUv).r/1024.;vec3 d=dirAE(mix(${fl(AZ[0])},${fl(AZ[1])},vUv.x),mix(${fl(EL[1])},${fl(EL[0])},vUv.y));gl_Position=projectVertex(${C}+d/max(w,1e-4));}`,
      fragmentShader: `in vec2 vUv;uniform sampler2D tM,tH;
// a rock very close to the glacier moves between the start and the end of the path: only one of the two places is shown
vec3 conceal(vec3 a,vec2 g,vec2 u,vec2 c,vec2 r,vec2 s,vec2 E){float m=1.-smoothstep(.72,1.1,length((g-c)/r));return m>0.?mix(a,texture(tM,u+s/E).rgb,m):a;}
vec3 landscape(vec2 u){const vec2 E=vec2(${fl(AZ[1] - AZ[0])},${fl(EL[0] - EL[1])});vec2 g=u*E+vec2(${fl(AZ[0])},${fl(EL[1])});vec3 a=texture(tM,u).rgb;bool d=uT<800.,t=uFreeView>.5;if(d||t)a=conceal(a,g,u,vec2(-85.3,-44.5),vec2(5.6,4.4),vec2(15.5,1.6),E);if(!d||t)a=conceal(a,g,u,vec2(-77.6,-41.7),vec2(4.4,3.5),vec2(7.,-.2),E);return a;}
void main(){float el=mix(${fl(EL[1])},${fl(EL[0])},vUv.y),h=texture(tH,vec2(vUv.x,.5)).r,e=fwidth(el);float a=0.,az=mix(${fl(AZ[0])},${fl(AZ[1])},vUv.x);if(uFreeView>.5){float ec=max(el,-36.);if(az>84.4||az<-112.5+.17*ec-.0045*ec*ec)discard;}h-=.09;a=clamp((h-el)/max(e,.05)+.5,0.,1.);if(a<=0.)discard;o=vec4(uMode==1?mix(vec3(.30,.36,.45),vec3(.13,.16,.21),smoothstep(-40.,12.,el))
:hdr(landscape(vUv))*uDistanceGain,a);}`,
    }),
    -9
  );
  /* behind the climber: directions that were never filmed, visible only when roaming */
  const REAR_VIEW = await loadJSON('rear.json'),
    tRear = await combineAlpha('rear.webp'),
    rear = addMesh(
      gridMesh(160, 60),
      mat({
        ...FADE,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { tM: { value: tRear } },
        vertexShader: `in vec3 position;out vec2 vUv;${DIR}
void main(){vUv=position.xy;gl_Position=projectVertex(${C}+dirAE(mix(${fl(REAR_VIEW.az[0])},${fl(REAR_VIEW.az[1])},vUv.x),mix(${fl(REAR_VIEW.el[1])},${fl(REAR_VIEW.el[0])},vUv.y))*900.);}`,
        fragmentShader: `in vec2 vUv;uniform sampler2D tM;void main(){vec4 t=texture(tM,vUv);if(t.a<.004)discard;o=vec4(uMode==1?mix(vec3(.30,.36,.45),vec3(.13,.16,.21),smoothstep(-40.,12.,mix(${fl(REAR_VIEW.el[1])},${fl(REAR_VIEW.el[0])},vUv.y))):hdr(t.rgb)*uDistanceGain,t.a);}`,
      }),
      -8.5
    );
  rear.visible = false;
  /* ---------- fine grain of the snow: computed here, once, on the graphics card ---------- */
  const tGrain = (() => {
    const n = lightweight ? 512 : 1024,
      c = new THREE.WebGLRenderTarget(n, n, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: ANISO,
      });
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      vertexShader: `in vec3 position;out vec2 q;void main(){q=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `precision highp float;precision highp int;in vec2 q;out vec4 o;
uint hh(ivec2 p,int s){uint h=uint(p.x)*0x8da6b343u^uint(p.y)*0xd8163841u^uint(s)*0x9e3779b9u;h^=h>>15;h*=0x85ebca6bu;h^=h>>13;h*=0xc2b2ae35u;h^=h>>16;return h;}
vec2 h2(ivec2 p,int s){uint h=hh(p,s);return vec2(float(h&65535u),float(h>>16))/65535.;}
float gr(vec2 p,int n,int s){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i),u=f*f*f*(f*(f*6.-15.)+10.);float r[4];for(int k=0;k<4;k++){ivec2 d=ivec2(k&1,k>>1);vec2 a=h2(((i+d)%n+n)%n,s)*2.-1.;r[k]=dot(a,f-vec2(d));}return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y);}
vec2 ce(vec2 p,int n,int s){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 d=ivec2(x,y);vec2 g=vec2(d)+.12+.76*h2(((i+d)%n+n)%n,s)-f;float l=dot(g,g);if(l<a){b=a;a=l;}else b=min(b,l);}return sqrt(vec2(a,b));}
float H(vec2 p){float h=.55*gr(p*24.,24,1)+.50*gr(p*52.,52,2)+.38*gr(p*110.,110,3)+.26*gr(p*230.,230,4);vec2 a=ce(p*96.,96,5),b=ce(p*210.,210,6);h+=.20*(.55-a.x)+.12*(.55-b.x)+.10*smoothstep(.0,.35,a.y-a.x)-.05;return h;}
void main(){const float e=1./1024.;float h=H(q),x=H(q+vec2(e,0.)),y=H(q+vec2(0.,e));vec2 s=vec2(x-h,y-h)*2.6;vec2 g=ce(q*300.,300,9);o=vec4(clamp(s*.5+.5,0.,1.),clamp(h*.9+.5,0.,1.),smoothstep(.16,.05,g.x));}`,
    });
    const s = new THREE.Scene(),
      g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    g.frustumCulled = false;
    s.add(g);
    renderer.setRenderTarget(c);
    renderer.render(s, new THREE.Camera());
    renderer.setRenderTarget(null);
    m.dispose();
    g.geometry.dispose();
    return c.texture;
  })();
  const GRAIN = `uniform sampler2D tGrain;
// detail finer than the relief: slopes and height of the grain, seen from above and from the side, at two sizes
vec4 grain2(vec2 p){vec4 a=texture(tGrain,p/.55),b=texture(tGrain,mat2(.8,.6,-.6,.8)*p/.173+.37);return vec4((a.xy-.5)*2.+transpose(mat2(.8,.6,-.6,.8))*(b.xy-.5)*1.1,(a.z-.5)*.65+(b.z-.5)*.35,a.w);}
float addGrain(vec3 P,float k,inout vec3 n){vec3 w=n*n;w*=w*w;w=max(w/(w.x+w.y+w.z)-.06,0.);w/=w.x+w.y+w.z;vec3 g=vec3(0);float h=0.;if(w.y>0.){vec4 a=grain2(P.xz);g+=w.y*vec3(a.x,0.,a.y);h+=w.y*a.z;}if(w.x>0.){vec4 a=grain2(P.yz+.31);g+=w.x*vec3(0.,a.xy);h+=w.x*a.z;}if(w.z>0.){vec4 a=grain2(P.xy+.67);g+=w.z*vec3(a.xy,0.);h+=w.z*a.z;}n=normalize(n-k*(g-n*dot(g,n)));return h;}
`;

  /* ---------- ridge: one continuous mesh ---------- */
  const [ground, px, tA, tN, tV, tIndirect] = await Promise.all([
    loadJSON('ground.json'),
    pixels('ground_pos.png'),
    image('ground_a.webp'),
    image('ground_n.jpg'),
    image('ground_s.webp'),
    combineAlpha('ground_i.webp'),
  ]);
  const groundStep = lightweight ? 2 : 1,
    nu = Math.floor((ground.nu - 1) / groundStep) + 1,
    nv = Math.floor((ground.nv - 1) / groundStep) + 1,
    pos = new Float32Array(nu * nv * 3),
    uvs = new Float32Array(nu * nv * 3),
    freeView = new Uint8Array(nu * nv);
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * groundStep,
        b = j * groundStep,
        k = (a * ground.nv * 2 + b) * px.stride,
        k2 = k + ground.nv * px.stride,
        q = i * nv + j;
      freeView[q] =
        px.data[k] | px.data[k + 1] | px.data[k + 2] | px.data[k2] | px.data[k2 + 1] | px.data[k2 + 2]
          ? 1
          : 0;
      for (let c = 0; c < 3; c++)
        pos[q * 3 + c] =
          ground.lo[c] + ((ground.hi[c] - ground.lo[c]) * (px.data[k + c] * 256 + px.data[k2 + c])) / 65535;
      uvs[q * 3] = (b + 0.5) / ground.nv;
      uvs[q * 3 + 1] = (a + 0.5) / ground.nu;
      uvs[q * 3 + 2] = pos[q * 3 + 2] > -18 ? 1 : Math.min(1, (ground.nv - 1 - b) / 14);
    }
  for (let i = 0; i < nu; i++) {
    let d = 0;
    while (d < nv && !freeView[i * nv + d]) d++;
    for (let j = d; j < Math.min(nv, d + 16 / groundStep); j++) {
      const q = i * nv + j,
        z = pos[q * 3 + 2],
        k = Math.min(1, Math.max(0, (-11.2 - z) / 0.8));
      uvs[q * 3 + 2] = Math.min(uvs[q * 3 + 2], 1 - k * (1 - Math.min(1, ((j - d) * groundStep) / 14)));
    }
  } // the left edge melts into the relief of the summit
  const attrP = new THREE.BufferAttribute(pos, 3),
    attrU = new THREE.BufferAttribute(uvs, 3),
    groundSections = [];
  const LIGHTING = `
vec3 shadeSurface(vec3 a,vec3 n,float ao,float s){return a*(uS*s+ao*sky(n));}
// model view: mesh lines, wider apart in the distance, and facets
float gridLine(vec2 g,float s){vec2 d=abs(fract(g/s-.5)-.5)*s/max(fwidth(g),vec2(1e-5));return 1.-clamp(min(d.x,d.y)-.3,0.,1.);}
float gridLines(vec2 g,float m){vec2 f=fwidth(g);float q=max(log2(max(max(f.x,f.y)*9.,1e-4)),log2(m)),k=ceil(q);return max(gridLine(g,exp2(k)),gridLine(g,max(exp2(k-1.),m))*(k-q));}
// inside the climber's shadow: light bounced by the snow around, measured on the video
vec3 bounceLight(float s){return vec3(.053,.066,.095)*(1.-exp(-pow(max(s,0.)/.38,1.6)));}
// snow sparkles: random facets that send the sun back to the eye
vec3 sparkles(vec3 P,vec3 n,float directSun){vec3 v=normalize(uEye-P),g=floor(P*230.);float k=h1(g+7.);vec3 fn=normalize(n+1.1*(vec3(h1(g),h1(g+3.1),h1(g+5.7))-.5));return smoothstep(.9965,.9995,dot(fn,normalize(v+uSunDirection)))*step(.66,k)*smoothstep(.04,.25,directSun)*uS*3.*smoothstep(7.,1.,length(uEye-P))*float(uMode==0);}`;
  const textures = {
    ridge_tA: { value: tA },
    ridge_tN: { value: tN },
    ridge_tSunVisibility: { value: tV },
    ridge_tIndirect: { value: tIndirect },
  };
  const ridgeShader = `uniform sampler2D ridge_tA,ridge_tN,ridge_tSunVisibility,ridge_tIndirect;
vec3 ridgeSnow(vec2 vUv,vec3 vP){vec3 t=texture(ridge_tN,vUv).rgb;vec3 n=deocta(t.rg*2.-1.);vec3 a=pow(texture(ridge_tA,vUv).rgb,vec3(2.2))*2.4;
if(uMode==1)a=vec3(.62);
vec4 ei=texture(ridge_tIndirect,vUv);float ice=ei.a*1.5,directSun=texture(ridge_tSunVisibility,vUv).r;directSun*=directSun*1.1;float F,V=dynamicShadow(vP,n,F),K=contact(vP),mr=smoothstep(.02,.16,directSun);   // mr: no bounced light where the sun never comes
// grain, then light that wanders under the surface: a little in snow, a lot in ice, blue going farther than red
float nl=dot(n,uSunDirection),Vs=clamp(directSun/max(nl,.05),0.,1.15),pr=1.+1.1*smoothstep(1.75,1.10,length(uEye-vP)),gk=mix(.112,.085,min(ice*1.6,1.))*pr,gh=uMode==0?addGrain(vP,gk,n)*pr:0.;directSun=max(directSun+Vs*(dot(n,uSunDirection)-nl),0.);
float sb=textureLod(ridge_tSunVisibility,vUv,6.5).r;sb*=sb*1.1;
float lo=log2(max(max(length(dFdx(vUv)*vec2(1536.,6144.)),length(dFdy(vUv)*vec2(1536.,6144.))),1.)),s1=texture(ridge_tSunVisibility,vUv,max(3.-lo,0.)).r,s2=texture(ridge_tSunVisibility,vUv,max(4.6-lo,0.)).r;s1*=s1*1.1;s2*=s2*1.1;vec3 ic=clamp(vec3(.10,.19,.25)*ice*2.2,vec3(.02,.03,.04),vec3(.17,.31,.40)),sv=directSun*(1.-ic)+ic*mix(s1,s2,.45);
vec3 S=uS*vec3(1.09,1.,.92),E=ei.rgb*ei.rgb*vec3(1.944,1.905,1.935)*t.b*K*(1.+.36*gh),L=S*sv+E,O=S*mr*(bounceLight(sb)*vec3(.58,.66,.58)+vec3(.074,.108,.108)*sb*F)+E*vec3(.985,1.,.975);const vec3 Y=vec3(.2126,.7152,.0722);
a*=1.+.10*gh;
O*=min(1.,dot(L,Y)/max(dot(O,Y),1e-4));   // the climber's shadow never brightens what the sun does not reach
vec3 c=a*mix(O,L,V)*axeHole(vP)*bootImprint(vP)*mix(1.,K,.55*(1.-smoothstep(.10,.40,directSun)));directSun*=V;
c+=sparkles(vP,n,directSun);if(uMode==1)c*=1.-.5*gridLines(vUv*vec2(${fl(ground.nv)},${fl(ground.nu)})-.5,${fl(groundStep)});
return c;}`;
  const groundMaterial = mat({
    ...FADE,
    uniforms: { ...textures, tGrain: { value: tGrain } },
    side: THREE.DoubleSide,
    vertexShader: `in vec3 position,uv;out vec2 vUv;out vec3 vP;out float vEdge;void main(){vUv=uv.xy;vEdge=uv.z;vP=position;gl_Position=projectVertex(position);}`,
    fragmentShader: `in vec2 vUv;in vec3 vP;in float vEdge;
${LIGHTING}
${GRAIN}
${ridgeShader}
void main(){float bo=smoothstep(.02,.9,vEdge);if(bo<.01)discard;o=vec4(ridgeSnow(vUv,vP),bo);}`,
  });
  const ridge = { pos, uvs, nv, step: groundStep, textures, shader: ridgeShader };
  groundMaterial.polygonOffset = true;
  groundMaterial.polygonOffsetFactor = -1;
  groundMaterial.polygonOffsetUnits = -400;
  const TR = 23,
    ridgeEnd = RIDGE_END / groundStep;
  for (let b = 0; b < TR; b++) {
    const i0 = Math.floor((b * ridgeEnd) / TR),
      i1 = Math.floor(((b + 1) * ridgeEnd) / TR),
      id = new Uint32Array((i1 - i0) * (nv - 1) * 6);
    let a = 0;
    const bs = new THREE.Box3(),
      p = new THREE.Vector3();
    for (let i = i0; i < i1; i++)
      for (let j = 0; j < nv - 1; j++) {
        const q = i * nv + j;
        if (!(freeView[q] & freeView[q + 1] & freeView[q + nv] & freeView[q + nv + 1])) continue;
        id[a++] = q;
        id[a++] = q + 1;
        id[a++] = q + nv;
        id[a++] = q + 1;
        id[a++] = q + nv + 1;
        id[a++] = q + nv;
        if (!(j & 15)) bs.expandByPoint(p.fromArray(pos, q * 3));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attrP);
    g.setAttribute('uv', attrU);
    g.setIndex(new THREE.BufferAttribute(id.slice(0, a), 1));
    const o = addMesh(g, groundMaterial, 0);
    o.userData.s = bs.getBoundingSphere(new THREE.Sphere());
    o.userData.s.radius += 0.1;
    groundSections.push(o);
  }

  /* continuation of the ridge below the start: seen when the head turns or when the phone is upright. The first metres are turned over around the starting line: same slope, same snow, same light. */
  const continuation = (() => {
    const R = Math.min(nu, Math.floor(520 / groundStep)),
      jm = Math.floor(286 / groundStep),
      n = nv + Math.floor(96 / groundStep),
      p = new Float32Array(R * n * 3),
      ua = new Float32Array(R * n * 3),
      ub = new Float32Array(R * n * 3),
      A = [],
      B = [],
      eased = (a, b, x) => {
        const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
        return u * u * (3 - 2 * u);
      };
    const edge = (c, i) =>
      c < nv
        ? pos[c * 3 + i]
        : pos[(nv - 1) * 3 + i] + ((pos[(nv - 1) * 3 + i] - pos[(nv - 9) * 3 + i]) / 8) * (c - nv + 1); // the starting line, carried on to the right
    for (let r = 0; r < R; r++)
      for (let c = 0; c < n; c++) {
        const q = (r * n + c) * 3,
          m = (r * nv + c) * 3,
          e = Math.min(c, jm),
          k = c >= nv ? 1 : c > jm ? eased(12 / groundStep, 40 / groundStep, r) : 0;
        for (let i = 0; i < 3; i++) {
          const extrapolated = 2 * pos[e * 3 + i] - pos[(r * nv + e) * 3 + i] + edge(c, i) - pos[e * 3 + i],
            mirrored = k < 1 ? 2 * pos[c * 3 + i] - pos[m + i] : 0;
          p[q + i] = k >= 1 ? extrapolated : mirrored + (extrapolated - mirrored) * k;
        }
        ua[q] = (c * groundStep + 0.5) / ground.nv;
        ub[q] = (Math.abs(e * 2 - c) * groundStep + 0.5) / ground.nv;
        ua[q + 1] = ub[q + 1] = (r * groundStep + 0.5) / ground.nu;
        ua[q + 2] = 1;
        ub[q + 2] = k * eased(jm, jm + 16 / groundStep, c);
      }
    for (let r = 0; r < R - 1; r++)
      for (let c = 0; c < n - 1; c++) {
        const q = r * n + c,
          l = r * nv + c,
          t = [q, q + n, q + 1, q + 1, q + n, q + n + 1];
        if (c < nv - 1 && freeView[l] & freeView[l + 1] & freeView[l + nv] & freeView[l + nv + 1])
          A.push(...t);
        if (c >= jm) B.push(...t);
      }
    const M = [],
      aP = new THREE.BufferAttribute(p, 3);
    for (const [id, u] of [
      [A, ua],
      [B, ub],
    ]) {
      const k = new THREE.BufferGeometry();
      k.setAttribute('position', aP);
      k.setAttribute('uv', new THREE.BufferAttribute(u, 3));
      k.setIndex(new THREE.BufferAttribute(new Uint32Array(id), 1));
      const o = addMesh(k, groundMaterial, id === A ? 0 : 0.01);
      o.visible = false;
      M.push(o);
    }
    // and the same to the right of the first metres of the path, where only the phone looks
    {
      const Rc = Math.floor(260 / groundStep),
        w = n - jm,
        pc = new Float32Array(Rc * w * 3),
        uc = new Float32Array(Rc * w * 3),
        C = [];
      for (let r = 0; r < Rc; r++)
        for (let c = 0; c < w; c++) {
          const q = (r * w + c) * 3,
            m = (r * nv + jm) * 3;
          for (let i = 0; i < 3; i++)
            pc[q + i] = pos[m + i] + edge(jm + c, i) - pos[jm * 3 + i] - (i === 1 ? 0.02 : 0);
          uc[q] = (Math.abs(jm - c) * groundStep + 0.5) / ground.nv;
          uc[q + 1] = (r * groundStep + 0.5) / ground.nu;
          uc[q + 2] = eased(0, 12 / groundStep, c);
          if (r < Rc - 1 && c < w - 1) {
            const k = r * w + c;
            C.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
          }
        }
      const k = new THREE.BufferGeometry();
      k.setAttribute('position', new THREE.BufferAttribute(pc, 3));
      k.setAttribute('uv', new THREE.BufferAttribute(uc, 3));
      k.setIndex(new THREE.BufferAttribute(new Uint32Array(C), 1));
      const o = addMesh(k, groundMaterial, -0.01);
      o.visible = false;
      M.push(o);
    }
    return {
      geometry: M[0].geometry,
      set visible(b) {
        for (const o of M) o.visible = b;
      },
      get visible() {
        return M[0].visible;
      },
    };
  })();

  /* ---------- rocks ---------- */
  function decodeMesh(j) {
    const n = j.n,
      q = u16(j.p),
      uv = u16(j.uv),
      p = new Float32Array(n * 3),
      t = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) p[i * 3 + c] = j.lo[c] + ((j.hi[c] - j.lo[c]) * q[i * 3 + c]) / 65535;
      t[i * 2] = uv[i * 2] / 65535;
      t[i * 2 + 1] = uv[i * 2 + 1] / 65535;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(t, 2));
    if (j.e) g.setAttribute('amb', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j.e)), 3, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(decodeBytes(j.i)) : u16(j.i), 1));
    return g;
  }
  const rocks = [],
    gr = { nst: [0.16038, 0.95729, 0.24058], t: [0.46992, 0.22968] };
  // speckled gneiss, stretched along its layers: computed once on the graphics card
  const tGr = (() => {
    const c = new THREE.WebGLRenderTarget(512, 256, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: ANISO,
      }),
      m = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        vertexShader: `in vec3 position;out vec2 q;void main(){q=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `precision highp float;precision highp int;in vec2 q;out vec4 o;
uint hh(ivec2 p,int s){uint h=uint(p.x)*0x8da6b343u^uint(p.y)*0xd8163841u^uint(s)*0x9e3779b9u;h^=h>>15;h*=0x85ebca6bu;h^=h>>13;h*=0xc2b2ae35u;h^=h>>16;return h;}
float gr(vec2 p,ivec2 n,int s){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i),u=f*f*f*(f*(f*6.-15.)+10.);float r[4];for(int k=0;k<4;k++){ivec2 d=ivec2(k&1,k>>1);uint h=hh(((i+d)%n+n)%n,s);vec2 a=vec2(float(h&65535u),float(h>>16))/32767.5-1.;r[k]=dot(a,f-vec2(d));}return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y);}
void main(){float v=.9*gr(q*vec2(12,24),ivec2(12,24),1)+.95*gr(q*vec2(27,56),ivec2(27,56),2)+.8*gr(q*vec2(60,118),ivec2(60,118),3)+.5*gr(q*vec2(120,128),ivec2(120,128),4),t=gr(q*vec2(9,14),ivec2(9,14),7);o=vec4(clamp(vec3(.5)+v*.42+t*vec3(.06,0.,-.07),0.,1.),1.);}`,
      });
    const s = new THREE.Scene(),
      g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    g.frustumCulled = false;
    s.add(g);
    renderer.setRenderTarget(c);
    renderer.render(s, new THREE.Camera());
    renderer.setRenderTarget(null);
    m.dispose();
    g.geometry.dispose();
    return c.texture;
  })();
  const ROCK_FRAGMENT = `in vec2 vUv;in vec3 vP,vE;uniform sampler2D tA,tN,tSunVisibility;${LIGHTING}
${GRAIN}#ifdef GRAIN
uniform sampler2D tGr;   // grain of the rock, repeated
vec3 grain(vec3 P,vec3 n){float t=dot(P,vec3(${gr.nst.map(fl).join(',')}));vec3 w=abs(n);w*=w*w;w*=w;w/=w.x+w.y+w.z;vec2 k=vec2(${gr.t.map((x) => fl(1 / x)).join(',')});vec3 g=texture(tGr,vec2(P.z,t)*k).rgb*w.x+texture(tGr,vec2(P.x,t)*k+vec2(.37,.21)).rgb*w.z+texture(tGr,P.xz*k+vec2(.11,.63)).rgb*w.y;return exp((g-.5)*3.);}
#endif
void main(){vec3 t=texture(tN,vUv).rgb;vec3 n=deocta(t.rg*2.-1.);vec3 a=pow(texture(tA,vUv).rgb,vec3(2.2))*1.6;
#ifdef GRAIN
a*=mix(grain(vP,n),vec3(1),smoothstep(.45,.7,a.g));
#endif
if(uMode==1){a=vec3(.62);vec3 f=normalize(cross(dFdx(vP),dFdy(vP)));n=dot(f,n)<0.?-f:f;}float directSun=texture(tSunVisibility,vUv).r;directSun*=directSun*1.1;float F,V=dynamicShadow(vP,n,F),ng=smoothstep(.45,.7,a.g),gh=0.;if(ng>0.&&uMode==0){float nl=dot(n,uSunDirection),Vs=clamp(directSun/max(nl,.05),0.,1.15);vec3 m=n;gh=ng*addGrain(vP,.115,m);directSun=max(directSun+ng*Vs*(dot(m,uSunDirection)-nl),0.);a*=1.+.10*gh;}vec3 c=a*(uS*mix(bounceLight(directSun)+vec3(.14,.17,.18)*directSun*F,vec3(directSun),V)+t.b*1.6*contact(vP)*vE*(1.+.36*gh));o=vec4(c+sparkles(vP,n,directSun*V)*ng,1.);}`;
  for (const nm of ['front', 'back']) {
    const [j, a, n, v] = await Promise.all([
      loadJSON(`rock_${nm}.json`),
      image(`rock_${nm}_a.webp`),
      image(`rock_${nm}_n.jpg`),
      image(`rock_${nm}_v.webp`),
    ]);
    rocks.push(
      addMesh(
        decodeMesh(j),
        mat({
          defines: nm === 'back' ? { GRAIN: 1 } : {},
          uniforms: {
            tA: { value: a },
            tN: { value: n },
            tSunVisibility: { value: v },
            tGr: { value: tGr },
            tGrain: { value: tGrain },
          },
          side: THREE.DoubleSide,
          vertexShader: `in vec3 position,amb;in vec2 uv;out vec2 vUv;out vec3 vP,vE;void main(){vUv=uv;vP=position;vE=amb*amb;gl_Position=projectVertex(position${nm === 'back' ? '+normalize(position-uEye)*.03' : ''});}`,
          fragmentShader: ROCK_FRAGMENT,
        }),
        1
      )
    );
  }

  /* ---------- lumps of snow and small stones: real little volumes lying on the ridge ---------- */
  const snowClumps = await (async () => {
    const j = await loadJSON('snow-clumps.json'),
      n = j.n,
      q = u16(j.p),
      p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) p[i * 3 + c] = j.lo[c] + ((j.hi[c] - j.lo[c]) * q[i * 3 + c]) / 65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(decodeBytes(j.no)), 3, true));
    g.setAttribute('amb', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j.e)), 3, true));
    g.setAttribute('vt', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j.v)), 2, true));
    g.setAttribute('al', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j.a)), 3, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(decodeBytes(j.i)) : u16(j.i), 1));
    return addMesh(
      g,
      mat({
        uniforms: { tGrain: { value: tGrain }, tGr: { value: tGr } },
        side: THREE.DoubleSide,
        vertexShader: `in vec3 position,normal,amb,al;in vec2 vt;out vec3 vP,vN,vE,vA;out vec2 vT;void main(){vP=position;vN=normal;vE=amb*amb;vA=al*al*2.4;vT=vt;gl_Position=projectVertex(position);}`,
        fragmentShader: `in vec3 vP,vN,vE,vA;in vec2 vT;uniform sampler2D tGr;${LIGHTING}
${GRAIN}void main(){vec3 n=normalize(vN),f=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(f,n)<0.)f=-f;float ty=step(.3,vT.y);n=normalize(mix(n,f,vT.y>.9?.18:vT.y>.3?.7:.3));float gh=addGrain(vP,.24,n),k=texture(tGr,vP.xz*2.7+vP.y*1.3).r-.5;
vec3 a=uMode==1?vec3(.62):vA*mix(1.+.12*gh,exp(k*1.6),ty);float directSun=vT.x*max(dot(n,uSunDirection),0.),F,V=dynamicShadow(vP,n,F),K=contact(vP);vec3 S=uS*vec3(1.09,1.,.92),E=vE*1.6*K*clamp(sky(n)/max(sky(normalize(vN)),vec3(1e-3)),.6,1.3)*(1.+.4*gh);
o=vec4(a*(mix(S*(bounceLight(directSun)*vec3(.58,.66,.58)+vec3(.074,.108,.108)*directSun*F),S*directSun,V)+E)*axeHole(vP)+sparkles(vP,n,directSun*V)*(1.-ty),1.);}`,
      }),
      1
    );
  })();

  /* ---------- camera ---------- */
  const q0 = new THREE.Quaternion(),
    q1 = new THREE.Quaternion(),
    p0 = new THREE.Vector3(),
    p1 = new THREE.Vector3(),
    unitScale = new THREE.Vector3(1, 1, 1),
    M = new THREE.Matrix4(),
    viewAxis = new THREE.Vector3(),
    toTarget = new THREE.Vector3();
  function pose(t) {
    if (t > S.n - 1 && extension) return extension.pose(t);
    t = Math.min(Math.max(t, 0), S.n - 1);
    const i = Math.min(Math.floor(t), S.n - 2),
      u = t - i,
      a = i * 8,
      b = a + 8;
    q0.fromArray(CAM, a).normalize();
    q1.fromArray(CAM, b).normalize();
    q0.slerp(q1, u);
    p0.fromArray(CAM, a + 4);
    p1.fromArray(CAM, b + 4);
    p0.lerp(p1, u);
    return { q: q0, p: p0, e: CAM[a + 7] * (1 - u) + CAM[b + 7] * u };
  }
  /* ---------- cast shadows: one fixed map (relief), one moving map (climber) ---------- */
  const V0 = new THREE.Vector3(),
    axes = (l) => {
      const r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), l).normalize();
      return { l, r, u: new THREE.Vector3().crossVectors(l, r) };
    };
  const fixedAxes = axes(v3(S.sun).normalize());
  function sunView(m, { l, r, u }, c, hx, hy, forward, backward) {
    // orthographic frame seen from the sun
    const a = r.dot(c),
      b = u.dot(c),
      d = l.dot(c),
      z = 2 / (forward + backward);
    return m.set(
      r.x / hx,
      r.y / hx,
      r.z / hx,
      -a / hx,
      u.x / hy,
      u.y / hy,
      u.z / hy,
      -b / hy,
      -l.x * z,
      -l.y * z,
      -l.z * z,
      (d + forward) * z - 1,
      0,
      0,
      0,
      1
    );
  }
  const shadowMap = (w, h) => {
    const t = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    return t;
  };
  const shadowMaterial = (m) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: { uP: { value: m } },
      vertexShader: `precision highp float;in vec3 position;uniform mat4 uP;void main(){gl_Position=uP*vec4(position,1.);}`,
      fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}`,
    });
  {
    const n = Math.min(TMAX, lightweight ? 2048 : 4096),
      staticTarget = shadowMap(n, n / 2),
      staticScene = new THREE.Scene(),
      staticMaterial = shadowMaterial(U.uStaticShadow.value),
      c = new THREE.Vector3(0.4, 1.1, -3.2),
      hx = 7.2,
      hy = 3.6,
      forward = 40,
      backward = 12;
    sunView(U.uStaticShadow.value, fixedAxes, c, hx, hy, forward, backward);
    for (const o of [...groundSections, ...rocks, snowClumps]) {
      const q = new THREE.Mesh(o.geometry, staticMaterial);
      q.frustumCulled = false;
      staticScene.add(q);
    }
    renderer.setRenderTarget(staticTarget);
    renderer.clear();
    renderer.render(staticScene, camera);
    renderer.setRenderTarget(null);
    U.tStaticShadow.value = staticTarget.depthTexture;
    U.uStaticShadowParams.value.set(1 / (2 * hx), forward + backward, 1 / n, 1);
  }

  /* ---------- the arm: ice axe, glove, sleeve ---------- */
  const ARM = await loadJSON('arm.json'),
    TB = new Float32Array(decodeBytes(ARM.trajectory.a)),
    sleeveOffsets = new Float32Array(decodeBytes(ARM.trajectory.cc)),
    PROBES = new Float32Array(decodeBytes(ARM.probe)),
    VARNISH = new Float32Array(decodeBytes(ARM.varnish));
  const [axA, axN, gloveAlbedo, gloveNormal, sleeveAlbedo, sleeveNormal] = await Promise.all(
    ['axe_a.webp', 'axe_n.jpg', 'glove_a.webp', 'glove_n.jpg', 'sleeve_a.webp', 'sleeve_n.jpg'].map((f) =>
      image(f)
    )
  );
  const makeUniforms = () => ({
    uShadowOffset: { value: new THREE.Vector2() },
    uM: { value: new THREE.Matrix4() },
    uWorldModel: { value: new THREE.Matrix4() },
    uC0: { value: new THREE.Vector3() },
    uLam: { value: 1 },
    uArmSun: { value: dynamicAxes.l },
    uSleeveRotation: { value: new THREE.Matrix3() },
    uWristOrigin: { value: v3(ARM.trajectory.W0) },
    uCC: { value: Array.from({ length: 27 }, () => new THREE.Vector2()) },
    uLegAnchor: { value: new THREE.Vector3() },
    uLegDirections: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
    uLegAxis: { value: new THREE.Vector4(1, 0, 0, 1) },
    uLegScale: { value: 1 },
    uArmAmbient,
    uArmLighting,
    uVarnish,
    uLimbTarget: { value: new THREE.Vector4() },
    uLimbExtent: { value: new THREE.Vector4(0, 1, 0, 0.16) },
    uSleeveLength: { value: 1 },
    uG1: { value: new THREE.Vector3(1, 1, 1) },
    uGloveLight: { value: 1 },
  });
  const uVarnish = { value: new THREE.Vector2(1, 0) },
    uArmAmbient = { value: new THREE.Vector3() },
    uArmLighting = { value: new THREE.Matrix3() },
    uLegAmbient = { value: new THREE.Vector3() },
    uLegLighting = { value: new THREE.Matrix3() },
    BODY = ARM.body,
    dynamicAxes = axes(v3(BODY.s).normalize()),
    BODY_JOINTS = new Float32Array(decodeBytes(BODY.j)),
    CAPSULE_SCALES = new Float32Array(decodeBytes(BODY.k)),
    BOOT_POSES = new Float32Array(decodeBytes(BODY.bo.a));
  const LIMB_VERTEX = `in vec3 position;in vec2 uv;in float materialIndex;uniform mat4 uM;
#ifdef SLEEVE
uniform mat3 uSleeveRotation;uniform vec3 uWristOrigin;uniform vec2 uCC[27];uniform float uSleeveLength;
vec3 limb(vec3 p){float z=clamp(p.z/.02,0.,25.999);int k=int(z);p.xy+=mix(uCC[k],uCC[k+1],z-float(k));p.z*=uSleeveLength;return uSleeveRotation*p+uWristOrigin;}
#elif defined(LEG)
uniform vec3 uLegAnchor,uLegDirections[2];uniform vec4 uLegAxis;uniform float uLegScale;   // two straight bones of fixed length; the bend fits within the six centimetres of the knee
vec3 bones(float s,out vec3 g){const float E=.030;s*=uLegScale;float L=LA*uLegScale;vec3 k=uLegAnchor+uLegDirections[0]*L;float f=clamp((s-L+E)/(2.*E),0.,1.);g=normalize(mix(uLegDirections[0],uLegDirections[1],f));if(s<L-E)return uLegAnchor+uLegDirections[0]*s;if(s>L+E)return k+uLegDirections[1]*(s-L);return (k-uLegDirections[0]*E)*(1.-f)*(1.-f)+2.*f*(1.-f)*k+(k+uLegDirections[1]*E)*f*f;}
mat3 boneFrame(vec3 g){vec3 x=normalize(uLegAxis.xyz-g*dot(uLegAxis.xyz,g));return mat3(x*uLegAxis.w,cross(x,g),g);}
vec3 limb(vec3 p){vec3 g,o=bones(p.z,g);mat3 r=boneFrame(g);return o+r[0]*p.x+r[1]*p.y;}
mat3 localFrame(vec3 p){vec3 g;bones(p.z,g);return boneFrame(g);}
#elif defined(HAND)
in vec4 boneData;uniform mat4 uBones[16];   // jointed hand: fifteen phalanges
mat4 boneMatrix(){float w=boneData.z/255.;return uBones[int(boneData.x+.5)]*(1.-w)+uBones[int(boneData.y+.5)]*w;}
vec3 limb(vec3 p){return (boneMatrix()*vec4(p,1.)).xyz;}
mat3 localFrame(vec3 p){return mat3(boneMatrix());}
#else
vec3 limb(vec3 p){return p;}
#endif
#if defined(LEG)||defined(SLEEVE)
uniform vec4 uLimbTarget,uLimbExtent;   // target of the extension, under the camera (or inside the upper arm); starting z, end z, flare, length before the elbow
float extend(mat4 m,float z,inout vec3 w,out mat3 r){r=mat3(1.);float e=clamp((z-uLimbExtent.x)/(uLimbExtent.y-uLimbExtent.x),0.,1.);if(e<=0.)return 0.;
vec3 A=(m*vec4(limb(vec3(0.,0.,z)),1.)).xyz,P=(m*vec4(limb(vec3(0.,0.,uLimbExtent.x)),1.)).xyz,a=normalize((m*vec4(limb(vec3(0.,0.,uLimbExtent.y)),1.)).xyz-P),Q=P+a*min(uLimbExtent.w,.6*distance(P,uLimbTarget.xyz)),b=normalize(mix(Q-P,uLimbTarget.xyz-Q,e)),s=a+b;
r=mat3(1.)-outerProduct(s,s)/max(1.+dot(a,b),.02)+2.*outerProduct(b,a);w=mix(mix(P,Q,e),mix(Q,uLimbTarget.xyz,e),e)+r*(w-A)*(1.+uLimbExtent.z*e);return e;}
#endif
`;
  const defs = (d) => (d === 'LEG' ? { LEG: 1, LA: ARM.legs.LA.toFixed(5) } : d ? { [d]: 1 } : {});
  const armMaterial = (u, a, n, def = '') =>
    mat({
      defines: defs(def),
      side: THREE.DoubleSide,
      uniforms: { ...u, tA: { value: a }, tN: { value: n } },
      vertexShader:
        LIMB_VERTEX +
        `out vec2 vUv;out vec3 vP;out float vM,vE;
#if defined(LEG)||defined(HAND)||defined(SLEEVE)
out mat3 vR;
#endif
void main(){vUv=uv;vM=materialIndex;vE=0.;
#if defined(LEG)||defined(HAND)
vR=localFrame(position);
#elif defined(SLEEVE)
vR=mat3(1.);
#endif
vec4 w=uM*vec4(limb(position),1.);
#if defined(LEG)||defined(SLEEVE)
// the free end (hip, shoulder) extends until it is under the camera: the body never stops inside the image
if(uLimbTarget.w>0.){mat3 mc;vE=extend(uM,position.z,w.xyz,mc);
vR=mc*vR;if(uLimbExtent.z<0.)vE=0.;}
#endif
vP=w.xyz;gl_Position=projectVertex(w.xyz);}`,
      fragmentShader: `in vec2 vUv;in vec3 vP;in float vM,vE;
#if defined(LEG)||defined(HAND)||defined(SLEEVE)
in mat3 vR;
#endif
uniform sampler2D tA,tN;uniform mat4 uM;uniform mat3 uSleeveRotation;uniform vec3 uArmAmbient,uG1,uC0,uArmSun;uniform mat3 uArmLighting;uniform vec2 uVarnish;uniform float uLam,uGloveLight;
vec3 probe(vec3 n){return max(uArmAmbient+uArmLighting*n,uArmAmbient*.18);}   // local ambient light: sky and nearby snow
void main(){vec3 t=texture(tN,vUv).rgb;vec3 n=deocta(t.rg*2.-1.);
#ifdef SLEEVE
n=uSleeveRotation*n;
#endif
#if defined(LEG)||defined(HAND)
n=vR*n;
#endif
n=mat3(uM)*n;
#ifdef SLEEVE
n=vR*n;
#endif
n=normalize(n);vec3 v=normalize(uEye-vP);vec3 a=pow(texture(tA,vUv).rgb,vec3(2.2))*.8;if(uMode==1)a=vec3(.62);
vec3 g=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(g,v)<0.)g=-g;if(uMode==1)n=g;vec3 P1=uC0+(vP-uC0)/uLam;
#if defined(LEG)||defined(BOOT)
// thick cloth: sun to shade is a gradual change
float gs=dot(g,uArmSun),ns=dot(n,uArmSun),V=gs>-.5?mix(1.,shadow(tArmShadow,uArmShadow,uArmShadowParams,P1,g,.0025,0.),smoothstep(-.02,.22,gs))*softShadow(tStaticShadow,uStaticShadow,uStaticShadowParams,P1,g,.02):0.,nl=ns>.32?ns:ns>-.32?(ns+.32)*(ns+.32)/1.28:0.;
#else
float V=dot(g,uArmSun)>-.15?shadow(tArmShadow,uArmShadow,uArmShadowParams,P1,g,.0025,0.)*shadow(tStaticShadow,uStaticShadow,uStaticShadowParams,P1,g,.02,0.):0.,nl=max(dot(n,uArmSun),0.);
#endif
float nv=max(dot(n,v),1e-3),kd=1.,roughness=.6,f0=.035;vec3 am=t.b*probe(n),te=vec3(1);
#ifdef ICE_AXE
if(uMode==1){}else
// steel and varnish: reflections measured on the video
if(abs(vM-3.)<.1){am=am*uVarnish.x+vec3(.80,1.05,.74)*uVarnish.y*(1.-nv)*(1.-nv)*probe(reflect(-v,n));kd=.45;roughness=.34;f0=.05;}
else if(abs(vM-5.)>.1){kd=.62;roughness=.383;f0=.127;te=vec3(1.,.86,.80);}
#endif
#ifdef BOOT
if(uMode==1){}else if(abs(vM-4.)<.1){kd=.6;roughness=.36;f0=.28;am+=.35*vec3(.30,.31,.33)*(1.-.6*(1.-nv))*probe(reflect(-v,n));}else if(abs(vM-1.)<.1){roughness=.46;f0=.04;}   // steel, rubber
#endif
#if !defined(ICE_AXE)&&!defined(SLEEVE)&&!defined(BOOT)&&!defined(LEG)&&!defined(HAND)
nl*=uGloveLight;   // share of direct sun on the glove
#endif
vec3 c=a*(am+uG1*uS*nl*V*kd);
if(uMode!=1){vec3 h=normalize(v+uArmSun);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.),a2=roughness*roughness*roughness*roughness,d=nh*nh*(a2-1.)+1.,k=roughness*roughness*.5,G=1./((nv*(1.-k)+k)*(max(nl,.01)*(1.-k)+k)*4.),Fr=f0+(1.-f0)*pow(1.-vh,5.);c+=uG1*uS*te*V*nl*min(a2/(d*d)*G*Fr,8.);}
if(vE>0.)c*=mix(1.,.16,smoothstep(.05,.75,vE));   // everything darkens under the chest
vec2 k=(gl_FragCoord.xy/uResolution-.5)*vec2(1.,uResolution.y/uResolution.x);float q=4.*dot(k,k)/(1.+uResolution.y*uResolution.y/uResolution.x/uResolution.x);o=vec4(c*exp2(-.066+.115*q+.187*q*q),1.);}`,
    });
  const armGeometry = (j) => {
    const g = decodeMesh(j),
      m = new Uint8Array(j.m ? decodeBytes(j.m) : new ArrayBuffer(j.n));
    if (!j.m) m.fill(9);
    g.setAttribute('materialIndex', new THREE.BufferAttribute(m, 1));
    return g;
  };
  const shadowScene = new THREE.Scene(),
    bodyScene = new THREE.Scene(),
    shadowMapSize = lightweight ? 1024 : 2048,
    dynamicShadowMap = new THREE.WebGLRenderTarget(shadowMapSize, shadowMapSize, {
      format: THREE.RGFormat,
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    }),
    armShadowMap = shadowMap(shadowMapSize, shadowMapSize),
    uView = { value: new THREE.Matrix4() };
  U.tDynamicShadow.value = dynamicShadowMap.texture;
  U.tArmShadow.value = armShadowMap.depthTexture;
  function part(nm, u, a, n, def, group) {
    const g = typeof nm === 'string' ? armGeometry(ARM[nm]) : nm,
      o = addMesh(g, armMaterial(u, a, n, def), 2),
      q = new THREE.Mesh(
        g,
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          side: THREE.DoubleSide,
          defines: defs(def),
          uniforms: { ...u, uP: uView },
          vertexShader: `precision highp float;precision highp int;uniform mat4 uP,uWorldModel;uniform vec2 uShadowOffset;${LIMB_VERTEX}void main(){vec4 w=uWorldModel*vec4(limb(position),1.);
#if defined(LEG)||defined(SLEEVE)
if(uLimbTarget.w>1.5){mat3 mc;extend(uWorldModel,position.z,w.xyz,mc);}
#endif
gl_Position=uP*w;gl_Position.z+=uShadowOffset.x+uShadowOffset.y*position.y;}`,
          fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1.,gl_FragCoord.z,0.,1.);}`,
        })
      );
    q.frustumCulled = false;
    shadowScene.add(q);
    o.userData.shadow = q;
    group.push(o);
    return g;
  }
  const rightArmUniforms = makeUniforms(),
    leftArmUniforms = makeUniforms(),
    bootUniforms = [makeUniforms(), makeUniforms()],
    legUniforms = [makeUniforms(), makeUniforms()],
    rightArm = [],
    leftArm = [],
    legs = [[], []],
    limbs = { rightArm, leftArm, legs };
  for (const u of [...bootUniforms, ...legUniforms]) {
    u.uArmAmbient = uLegAmbient;
    u.uArmLighting = uLegLighting;
  } // the legs have their own ambient light
  const [boA, boN, legAlbedo, legNormal] = await Promise.all(
    ['boot_a.webp', 'boot_n.jpg', 'leg_a.webp', 'leg_n.jpg'].map((f) => image(f))
  );
  part('axe', rightArmUniforms, axA, axN, 'ICE_AXE', rightArm);
  const gloveGeometry = part('glove', rightArmUniforms, gloveAlbedo, gloveNormal, '', rightArm),
    sleeveGeometry = part('sleeve', rightArmUniforms, sleeveAlbedo, sleeveNormal, 'SLEEVE', rightArm);
  part(gloveGeometry, leftArmUniforms, gloveAlbedo, gloveNormal, '', leftArm);
  part(sleeveGeometry, leftArmUniforms, sleeveAlbedo, sleeveNormal, 'SLEEVE', leftArm);
  {
    const g = part('boot', bootUniforms[0], boA, boN, 'BOOT', legs[0]);
    part(g, bootUniforms[1], boA, boN, 'BOOT', legs[1]);
  }
  {
    const g = part('leg', legUniforms[0], legAlbedo, legNormal, 'LEG', legs[0]);
    part(g, legUniforms[1], legAlbedo, legNormal, 'LEG', legs[1]);
  }
  /* the climber's body: never seen, it only casts its shadow */
  const NC = BODY.caps.length + 2 + BODY.bo.d.length,
    capsuleUniforms = {
      uA: { value: Array.from({ length: NC }, () => new THREE.Vector4()) },
      uB: { value: Array.from({ length: NC }, () => new THREE.Vector4()) },
      uP: uView,
    };
  {
    const p = [],
      id = [],
      nr = 14,
      na = 9;
    for (let k = 0; k < NC; k++) {
      const o0 = p.length / 4;
      for (let j = 0; j < na; j++) {
        const h = j < 5 ? 0 : 1,
          f = ((j < 5 ? j / 4 - 1 : (j - 5) / 3) * Math.PI) / 2;
        for (let i = 0; i <= nr; i++) {
          const t = (i / nr) * 2 * Math.PI;
          p.push(Math.cos(f) * Math.cos(t), Math.sin(f), Math.cos(f) * Math.sin(t), k + h * 0.5);
        }
      }
      for (let j = 0; j < na - 1; j++)
        for (let i = 0; i < nr; i++) {
          const q = o0 + j * (nr + 1) + i;
          id.push(q, q + nr + 1, q + 1, q + 1, q + nr + 1, q + nr + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 4));
    g.setIndex(id);
    const o = new THREE.Mesh(
      g,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        uniforms: capsuleUniforms,
        vertexShader: `precision highp float;precision highp int;in vec4 position;uniform vec4 uA[${NC}],uB[${NC}];uniform mat4 uP;void main(){int k=int(position.w+.1);float t=fract(position.w)*2.;vec4 a=uA[k],b=uB[k];vec3 x=normalize(b.xyz-a.xyz+vec3(0.,1e-5,0.)),u=normalize(cross(x,abs(x.y)<.9?vec3(0,1,0):vec3(1,0,0))),v=cross(x,u);gl_Position=uP*vec4(mix(a.xyz,b.xyz,t)+(u*position.x+x*position.y+v*position.z)*mix(a.w,b.w,t),1.);}`,
        fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1.,gl_FragCoord.z,0.,1.);}`,
      })
    );
    o.frustumCulled = false;
    bodyScene.add(o);
  }
  const qa = new THREE.Quaternion(),
    qb = new THREE.Quaternion(),
    qf = new THREE.Quaternion(),
    qg = new THREE.Quaternion(),
    ta = new THREE.Vector3(),
    tb = new THREE.Vector3(),
    shadowMatrix = new THREE.Matrix4(),
    sleeveMatrix = new THREE.Matrix4(),
    scaleFactor = new THREE.Vector3();
  function catmull(Z, k0, z) {
    let k = 0;
    const n = Z.length;
    while (k < n - 2 && z > Z[k + 1]) k++;
    const f = Math.min(1, Math.max(0, (z - Z[k]) / (Z[k + 1] - Z[k]))),
      h = Z[k + 1] - Z[k],
      y = (i, c) => sleeveOffsets[k0 + i * 2 + c],
      r = [];
    for (let c = 0; c < 2; c++) {
      const y1 = y(k, c),
        y2 = y(k + 1, c),
        m1 = k > 0 ? ((y2 - y(k - 1, c)) / (Z[k + 1] - Z[k - 1])) * h : 0,
        m2 = k < n - 2 ? ((y(k + 2, c) - y1) / (Z[k + 2] - Z[k])) * h : y2 - y1;
      r.push(
        y1 * (2 * f ** 3 - 3 * f * f + 1) +
          m1 * (f ** 3 - 2 * f * f + f) +
          y2 * (3 * f * f - 2 * f ** 3) +
          m2 * (f ** 3 - f * f)
      );
    }
    return r;
  }
  const setVisible = (l, v) => {
      for (const o of l) {
        o.visible = v;
        o.userData.shadow.visible = v;
      }
    },
    inRange = (l, t, m = 0) => l.some(([a, b]) => t >= a - m && t <= b + m);
  const AXE_SHADOW_POSES = ARM.trajectory.shadowPoses
      ? new Float32Array(decodeBytes(ARM.trajectory.shadowPoses))
      : null,
    AXE_SHADOW_KEYS = [
      [0, 1, 0],
      [40, 1, 0],
      [48, 1, 1],
      [104, 1, 1],
      [112, 1.2, 1],
      [120, 1.2, 1],
      [128, 1.6, 1],
      [140, 1.6, 1],
      [148, 1.4, 1],
      [312, 1.4, 1],
      [320, 1.15, 1],
      [328, 0.9, 0.8],
      [334, 0.9, 0],
      [1e9, 1, 0],
    ];
  const LEG_POSES = new Float32Array(decodeBytes(ARM.legs.a)),
    LEFT_ARM_POSES = new Float32Array(decodeBytes(ARM.left.a)),
    LEG_LENGTH = ARM.legs.LT,
    ANKLE = ARM.legs.A,
    vv = () => new THREE.Vector3();
  function lighting(t) {
    const loadData = (t, b0, b1) => {
      const j = Math.min(449, Math.floor(t / 4)),
        w = t / 4 - j,
        sd = (c) => PROBES[j * 12 + c] * (1 - w) + PROBES[j * 12 + 12 + c] * w;
      let z = 0;
      for (let c = 0; c < 12; c++) z += Math.abs(sd(c));
      if (z < 0.05) {
        const a = S.amb;
        b0.value.set(a[0][0], a[1][0], a[2][0]);
        b1.value.copy(U.uA1.value);
      } else {
        b0.value.set(sd(0), sd(4), sd(8));
        b1.value.set(sd(1), sd(2), sd(3), sd(5), sd(6), sd(7), sd(9), sd(10), sd(11));
      }
      return [j, w];
    };
    const [j, w] = loadData(t, uArmAmbient, uArmLighting);
    uVarnish.value.set(
      VARNISH[j * 2] * (1 - w) + VARNISH[j * 2 + 2] * w,
      VARNISH[j * 2 + 1] * (1 - w) + VARNISH[j * 2 + 3] * w
    );
    loadData(t > 768 && t < 830 ? 768 : t, uLegAmbient, uLegLighting); // measured on the arm; the feet are still in the shade when the arm is back in the sun
  }
  const headingForward = vv(),
    headingRight = vv();
  let legEndZ = 0,
    castShadows = 1; // the climber's forward and right directions, flattened
  function setHeading(q, o) {
    castShadows = o;
    headingRight.set(1, 0, 0).applyQuaternion(q);
    headingRight.y = 0;
    headingRight.normalize();
    headingForward.set(headingRight.z, 0, -headingRight.x);
  }
  function endpoint(u, d, a, y, C, z0, z1, k) {
    u.uLimbTarget.value.set(
      C.x + headingRight.x * d + headingForward.x * a,
      C.y + y,
      C.z + headingRight.z * d + headingForward.z * a,
      castShadows
    );
    u.uLimbExtent.value.set(z0, z1, k, 0.16);
  }
  function place(u, q, T, lam, C, mirror) {
    const mx = mirror === 'x' ? -1 : 1,
      mz = mirror && mirror !== 'x' ? -1 : 1;
    u.uWorldModel.value.compose(T, q, scaleFactor.set(mx, 1, mz));
    u.uC0.value.copy(C);
    u.uLam.value = lam;
    ta.copy(T)
      .multiplyScalar(lam)
      .addScaledVector(C, 1 - lam);
    u.uM.value.compose(ta, q, scaleFactor.set(lam * mx, lam, lam * mz));
  }
  function leg(s, t, C) {
    // rigid boot, straight shin and thigh, hinged at the knee
    const i = Math.min(Math.floor(t), 1798),
      u = t - i,
      A = (s * 1800 + i) * 14,
      B = A + 14,
      m = s ? -1 : 1,
      X = LEG_POSES[B + 13] > 0 ? u : 0,
      L = (c) => LEG_POSES[A + c] * (1 - X) + LEG_POSES[B + c] * X;
    qa.fromArray(LEG_POSES, A).normalize();
    qb.fromArray(LEG_POSES, B);
    if (X) qa.slerp(qb.normalize(), X);
    poseLeg(
      s,
      qa,
      vv().set(L(4), L(5), L(6)),
      L(13),
      C,
      vv().set(L(7), L(8), L(9)).add(C),
      vv().set(L(10), L(11), L(12)).add(C)
    );
    const K = ARM.legs.ground[s];
    let n = 0;
    while (n < K.length - 2 && t > K[n + 1][0]) n++;
    const f = Math.min(1, Math.max(0, (t - K[n][0]) / (K[n + 1][0] - K[n][0])));
    for (const c of [0, 1]) {
      const e = U.uBoots.value[s * 2 + c],
        k = K[n][1 + c] * (1 - f) + K[n + 1][1 + c] * f;
      e.set(C.x + (e.x - C.x) * k, C.y + (e.y - C.y) * k, C.z + (e.z - C.z) * k, c ? 1 : e.w * k);
    } // contact is brought back, along the line of sight, to the snow surface
  }
  function poseLeg(s, qa, T, lam, C, k, h, kz = 1) {
    place(bootUniforms[s], qa, T, lam, C, s ? 'x' : false);
    const m = s ? -1 : 1,
      w = (a, b, c) =>
        vv()
          .set(a * m, b, c)
          .applyQuaternion(qa),
      a = w(...ANKLE).add(T),
      g1 = vv().subVectors(k, a).normalize(),
      kn = vv()
        .copy(a)
        .addScaledVector(g1, ARM.legs.LA * kz),
      g2 = vv().subVectors(h, kn).normalize(),
      xl = vv().set(1, 0, 0).applyQuaternion(qa),
      nb = vv().crossVectors(g1, g2);
    if (nb.dot(xl) < 0) nb.negate();
    nb.addScaledVector(xl, 0.12).normalize();
    if (!legEndZ) {
      const p = legs[0][1].geometry.attributes.position.array;
      for (let i = 2; i < p.length; i += 3) legEndZ = Math.max(legEndZ, p[i]);
    }
    const j = legUniforms[s];
    endpoint(j, s ? 0.09 : -0.09, -0.36, -0.32, C, legEndZ - 0.1, legEndZ, 0.05);
    j.uLegScale.value = kz;
    j.uLegAnchor.value.copy(a);
    j.uLegDirections.value[0].copy(g1);
    j.uLegDirections.value[1].copy(g2);
    j.uLegAxis.value.set(nb.x, nb.y, nb.z, m);
    j.uWorldModel.value.identity();
    j.uC0.value.copy(C);
    j.uLam.value = lam;
    j.uM.value.makeScale(lam, lam, lam).setPosition(C.x * (1 - lam), C.y * (1 - lam), C.z * (1 - lam));
    // contact shadow around the sole
    const p0 = w(0, 0.02, -0.105).add(T),
      p1 = w(0, 0.02, 0.124).add(T);
    U.uBoots.value[s * 2].set(p0.x, p0.y, p0.z, 0.06);
    U.uBoots.value[s * 2 + 1].set(p1.x, p1.y, p1.z, 1);
  }
  let extension = null;
  function animate(t, freeView = false, climber = true) {
    setHeading(pose(t).q, t >= S.n ? 2 : 1);
    extension?.updateVisibility(t, freeView);
    if (t >= S.n && extension) return extension.animate(t, freeView, climber);
    U.uT.value = t;
    U.uFreeView.value = freeView ? 2 : 0;
    U.uDistanceGain.value = freeView ? 0.955 : distant(t);
    rear.visible = freeView || (t > 196 && t < 226);
    continuation.visible = freeView; // around 3.5 s the view turns just past the edge of the main panorama
    // pose of the arm, legs and body at time t (in frames)
    const seen = inRange(ARM.trajectory.segments, t) && !inRange(ARM.trajectory.absent, t),
      cam = pose(t),
      C = V0.copy(cam.p);
    setVisible(rightArm, seen);
    if (
      seen &&
      (freeView ? inRange(ARM.trajectory.hiddenRanges, t) : !inRange(ARM.trajectory.visibleRanges, t))
    )
      for (const o of rightArm) o.visible = false;
    if (inRange(ARM.trajectory.alone, t)) {
      rightArm[2].userData.shadow.visible = false;
      if (t < 400) rightArm[1].userData.shadow.visible = false;
    }
    U.uArmShadowParams.value.w = 0;
    U.uIceAxe.value[1].w = 0;
    lighting(t);
    if (seen) {
      const i = Math.min(Math.floor(t), ARM.trajectory.segments[0][1] - 1),
        u = t - i,
        A = i * 12,
        B = A + 12;
      qa.fromArray(TB, A).normalize();
      qb.fromArray(TB, B).normalize();
      qa.slerp(qb, u);
      const T = vv()
          .fromArray(TB, A + 4)
          .lerp(tb.fromArray(TB, B + 4), u),
        lam = 1;
      U.uIceAxe.value[0].set(0, -0.24, -0.004, 1).applyMatrix4(shadowMatrix.compose(T, qa, unitScale));
      U.uIceAxe.value[0].w = 0.0165;
      U.uIceAxe.value[1].set(0, -0.05, -0.004, 1).applyMatrix4(shadowMatrix);
      U.uIceAxe.value[1].w = 1;
      qf.fromArray(TB, A + 8).normalize();
      qg.fromArray(TB, B + 8).normalize();
      qf.slerp(qg, u);
      sleeveMatrix.makeRotationFromQuaternion(qf);
      rightArmUniforms.uSleeveRotation.value.setFromMatrix4(sleeveMatrix);
      place(rightArmUniforms, qa, T, lam, C);
      endpoint(rightArmUniforms, 0.27, -0.34, -0.16, C, 0.42, 0.52, 0.25);
      const kc = Math.min(179, Math.round(t / 10)) * 12;
      for (let k = 0; k < 27; k++) {
        const r = catmull(ARM.trajectory.ZC, kc, k * 0.02);
        rightArmUniforms.uCC.value[k].set(r[0], r[1]);
      }
    }
    rightArmUniforms.uGloveLight.value = t < 78 ? 0.3 : 1;
    leftArmUniforms.uGloveLight.value = 0.18;
    const G = ARM.left,
      leftVisible = inRange([G.visibility], t);
    setVisible(leftArm, leftVisible);
    if (leftVisible) {
      const f = Math.min(t - G.t0, G.n - 1.001),
        i = Math.floor(f),
        A = i * 7;
      qa.fromArray(LEFT_ARM_POSES, A).normalize();
      qb.fromArray(LEFT_ARM_POSES, A + 7).normalize();
      qa.slerp(qb, f - i);
      const T = vv()
        .fromArray(LEFT_ARM_POSES, A + 4)
        .lerp(tb.fromArray(LEFT_ARM_POSES, A + 11), f - i);
      sleeveMatrix.makeRotationFromQuaternion(qf.fromArray(TB, 24 * 12 + 8).normalize());
      leftArmUniforms.uSleeveRotation.value.setFromMatrix4(sleeveMatrix);
      for (let k = 0; k < 27; k++) {
        const r = catmull(ARM.trajectory.ZC, 24, k * 0.02);
        leftArmUniforms.uCC.value[k].set(r[0], r[1]);
      }
      place(leftArmUniforms, qa, T, 1, C, true);
      endpoint(leftArmUniforms, -0.27, -0.34, -0.16, C, 0.42, 0.52, 0.25);
    }
    for (const s of [0, 1]) {
      const v = inRange(ARM.legs.visibility[s], t);
      setVisible(legs[s], v);
      U.uBoots.value[s * 2 + 1].w = 0;
      if (v) leg(s, t, C);
    }
    // near the end, the boot and its crampons pass in front of the sun: out of frame, only their shadow shows
    const bo = BODY.bo,
      fb = (t - bo.t0) / bo.stride,
      foot = fb >= 0 && fb < bo.n - 1;
    let spikes = null;
    if (foot) {
      const i = Math.floor(fb) * 7;
      qa.fromArray(BOOT_POSES, i).normalize();
      qb.fromArray(BOOT_POSES, i + 7).normalize();
      qa.slerp(qb, fb % 1);
      const T = vv()
        .fromArray(BOOT_POSES, i + 4)
        .lerp(tb.fromArray(BOOT_POSES, i + 11), fb % 1)
        .add(C);
      spikes = bo.d.map((e) => [
        vv().set(e[0], e[1], e[2]).applyQuaternion(qa).add(T),
        vv().set(e[3], e[4], e[5]).applyQuaternion(qa).add(T),
        e[6],
        e[7],
      ]);
      place(bootUniforms[1], qa, T, 1, C, 'x');
      legs[1][0].userData.shadow.visible = true;
    }
    const shadowFocus =
      seen && inRange(ARM.trajectory.visibleRanges, t)
        ? vv().set(-0.1, 0.45, -0.03).applyMatrix4(rightArmUniforms.uWorldModel.value)
        : leftVisible
          ? vv().set(-0.05, 0.6, 0.02).applyMatrix4(leftArmUniforms.uWorldModel.value)
          : vv().copy(C).addScaledVector(dynamicAxes.u, -0.9);
    sunView(U.uArmShadow.value, dynamicAxes, shadowFocus, 0.72, 0.72, 1.4, 1.4);
    U.uArmShadowParams.value.set(1 / 1.44, 2.8, 1 / shadowMapSize, 1);
    uView.value.copy(U.uArmShadow.value);
    renderer.setRenderTarget(armShadowMap);
    renderer.clear();
    renderer.render(shadowScene, camera);
    // body
    const f = Math.min(t / BODY.stride, BODY_JOINTS.length / BODY.nj / 2 - 1.001),
      nk = BODY.caps.length,
      nj = BODY.nj * 2,
      k0 = Math.floor(f) * nj,
      fu = f - Math.floor(f),
      J = (i) =>
        vv()
          .copy(C)
          .addScaledVector(
            dynamicAxes.r,
            BODY_JOINTS[k0 + i * 2] * (1 - fu) + BODY_JOINTS[k0 + nj + i * 2] * fu
          )
          .addScaledVector(
            dynamicAxes.u,
            BODY_JOINTS[k0 + i * 2 + 1] * (1 - fu) + BODY_JOINTS[k0 + nj + i * 2 + 1] * fu
          )
          .addScaledVector(dynamicAxes.l, -0.05);
    const setCapsule = (k, a, b, ra, rb) => {
      capsuleUniforms.uA.value[k].set(a.x, a.y, a.z, ra);
      capsuleUniforms.uB.value[k].set(b.x, b.y, b.z, rb);
    };
    BODY.caps.forEach(([a, b], k) => {
      const p = J(a),
        q = J(b);
      if (b === 3 || (b === 5 && !foot)) q.addScaledVector(vv().subVectors(q, p).normalize(), 0.45);
      const g =
        CAPSULE_SCALES[Math.floor(f) * nk + k] * (1 - fu) + CAPSULE_SCALES[Math.floor(f) * nk + nk + k] * fu;
      setCapsule(k, p, q, BODY.ra[k][0] * g, BODY.ra[k][1] * g);
    }); // the legs reach down to the snow
    const co = J(0),
      nc = BODY.caps.length;
    setCapsule(
      nc,
      vv().copy(C).addScaledVector(dynamicAxes.u, -0.02).addScaledVector(dynamicAxes.r, -0.03),
      vv().copy(C).addScaledVector(dynamicAxes.u, -0.09).addScaledVector(dynamicAxes.r, -0.04),
      0.125,
      0.115
    );
    const armInSilhouette = t >= 60 && t < 78;
    if (seen && !armInSilhouette && !inRange(ARM.trajectory.alone, t)) {
      const e = vv()
        .set(sleeveEnd(), sleeveEnd(1), 0.5)
        .applyMatrix3(rightArmUniforms.uSleeveRotation.value)
        .add(rightArmUniforms.uWristOrigin.value)
        .applyMatrix4(rightArmUniforms.uWorldModel.value);
      setCapsule(nc + 1, e, co, 0.075, 0.1);
    } else setCapsule(nc + 1, co, co, 0.1, 0.1);
    for (let i = 0; i < bo.d.length; i++) {
      const e = spikes ? spikes[i] : [co, co, 0.05, 0.05];
      setCapsule(nc + 2 + i, ...e);
    } // crampon spikes
    sunView(
      U.uDynamicShadow.value,
      dynamicAxes,
      vv().copy(C).addScaledVector(dynamicAxes.u, -0.72).addScaledVector(dynamicAxes.r, -0.02),
      1.22,
      1.22,
      2.2,
      26
    );
    U.uDynamicShadowParams.value.set(1 / 2.44, 28.2, 1 / shadowMapSize, 1);
    const shadowShift =
      t < 40
        ? -0.02
        : t < 800
          ? 0
          : t < 860
            ? -0.012
            : t < 940
              ? -0.012 - (0.088 * (t - 860)) / 80
              : t < 951
                ? -0.1
                : t < 966
                  ? -0.1 + (0.082 * (t - 951)) / 15
                  : t < 1400
                    ? -0.018
                    : 0; // measured gap between the ice axe's shadow and the one in the video
    // in the video the axe's shadow does not come from the axe drawn close to the eye: it has its own pose, measured on the shadow itself, and crisp edges
    let savedShadowModel = null;
    if (
      AXE_SHADOW_POSES &&
      t >= ARM.trajectory.shadowStart &&
      t < ARM.trajectory.shadowStart + AXE_SHADOW_POSES.length / 7 - 1
    ) {
      const f = t - ARM.trajectory.shadowStart,
        i = Math.floor(f),
        A = i * 7,
        n = AXE_SHADOW_KEYS.findIndex((e) => t < e[0]),
        a = AXE_SHADOW_KEYS[n - 1],
        b = AXE_SHADOW_KEYS[n],
        v = (c) => a[c] + ((b[c] - a[c]) * (t - a[0])) / (b[0] - a[0]);
      rightArmUniforms.uShadowOffset.value.set(v(1) - 0.34, 1.2).multiplyScalar((v(2) * 2) / 28.2);
      qa.fromArray(AXE_SHADOW_POSES, A).normalize();
      qb.fromArray(AXE_SHADOW_POSES, A + 7).normalize();
      qa.slerp(qb, f - i);
      savedShadowModel = rightArmUniforms.uWorldModel.value.clone();
      rightArmUniforms.uWorldModel.value.compose(
        vv()
          .fromArray(AXE_SHADOW_POSES, A + 4)
          .lerp(tb.fromArray(AXE_SHADOW_POSES, A + 11), f - i)
          .add(vv().set(0, -0.053, 0).applyQuaternion(qa)),
        qa,
        vv().set(1, 1.1, 1)
      );
    }
    if (armInSilhouette) {
      rightArm[1].userData.shadow.visible = rightArm[2].userData.shadow.visible = false;
    }
    if (t < 80) for (const l of legs) for (const o of l) o.userData.shadow.visible = false; // there, the arm and the legs are in the body's silhouette
    sunView(
      uView.value,
      dynamicAxes,
      vv()
        .copy(C)
        .addScaledVector(dynamicAxes.u, -0.72)
        .addScaledVector(dynamicAxes.r, -0.02 - shadowShift),
      1.22,
      1.22,
      2.2,
      26
    );
    if (leftVisible) for (const o of leftArm) if (o.userData.shadow) o.userData.shadow.visible = false; // in the video, the left hand casts no shadow on the snow
    renderer.setRenderTarget(dynamicShadowMap);
    renderer.clear();
    dynamicShadowMap.texture.generateMipmaps = false;
    renderer.render(shadowScene, camera);
    if (savedShadowModel) {
      rightArmUniforms.uWorldModel.value.copy(savedShadowModel);
      rightArmUniforms.uShadowOffset.value.set(0, 0);
    }
    uView.value.copy(U.uDynamicShadow.value);
    dynamicShadowMap.texture.generateMipmaps = true;
    renderer.render(bodyScene, camera);
    renderer.setRenderTarget(null);
    if (!climber) {
      for (const l of [rightArm, leftArm, ...legs]) setVisible(l, false);
      U.uDynamicShadowParams.value.w = U.uIceAxe.value[1].w = U.uBoots.value[1].w = U.uBoots.value[3].w = 0;
    }
  }
  const sleeveEnd = (c = 0) => rightArmUniforms.uCC.value[25].getComponent(c);

  /* ---------- final image ---------- */
  let renderTarget = null,
    W = 0,
    H = 0,
    distantScene = null,
    distantTarget = null;
  const co = { v: new Float32Array(256), s: '' },
    tGrade = dataTexture(new Uint16Array(256), 256, 1, THREE.RedFormat, THREE.HalfFloatType),
    uGradeStrength = { value: 0 },
    uBloom = { value: 0 },
    tBloom = { value: null },
    uVignette = { value: 1 },
    uGrain = { value: 0 },
    ev = { value: 0 },
    ha = halo({ THREE, renderer, camera, lightweight }); // render settings
  const post = new THREE.Scene(),
    mPost = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tI: { value: null },
        tTone: { value: tTone },
        uE: { value: 1 },
        uAspect: { value: 9 / 16 },
        uT: U.uT,
        uFade: { value: 1 },
        uShockwave: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
        uGradeStrength,
        tGr: { value: tGrade },
        uBloom,
        tBloom,
        uVignette,
        uGrain,
      },
      vertexShader: `in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `precision highp float;precision highp sampler2D;in vec2 vUv;uniform sampler2D tI,tTone,tGr,tBloom;uniform float uE,uT,uAspect,uFade,uGradeStrength,uBloom,uVignette,uGrain;uniform vec4 uShockwave;out vec4 o;
${COLOR_GRADING}
float T(float x){float t=(log2(max(x,1e-6))-(${fl(S.toneMin)}))/${fl(S.toneMax - S.toneMin)};return texture(tTone,vec2(clamp(t,0.,1.)*(511./512.)+.5/512.,.5)).r;}
void main(){if(uFade<=0.){o=vec4(0.,0.,0.,1.);return;}vec2 k=(vUv-.5)*vec2(1.,uAspect);float q=4.*dot(k,k)/(1.+uAspect*uAspect);vec2 uv=vUv;float cl=1.;if(uShockwave.w>0.){vec2 d=(vUv-uShockwave.xy)*vec2(1.,uAspect);float r=length(d),x=(r-uShockwave.z)/(.030+.10*uShockwave.z),w=exp(-x*x);uv-=d/max(r,1e-3)*w*uShockwave.w*vec2(1.,1./uAspect);cl=1.+w*uShockwave.w*3.*x;}   // shock wave: compressed air bends the light
vec3 c=texture(tI,uv).rgb*cl*uE;if(uBloom>0.)c+=texture(tBloom,uv).rgb*uBloom;c*=exp2(.066-(.115*q+.187*q*q)*uVignette);   // edges darkened as by the original lens
c*=uFade;vec3 r=vec3(T(c.r),T(c.g),T(c.b))*smoothstep(0.,.25,uFade);if(uGradeStrength>.001)r=clamp(mix(r,colorGrade(r),uGradeStrength),0.,1.);if(uGrain>0.){vec2 g=floor(vUv*vec2(1500.,1500.*uAspect)+.5);float a=fract(sin(dot(g+mod(uT,61.)*7.3,vec2(12.9898,78.233)))*43758.5453)+fract(sin(dot(g+mod(uT,53.)*5.1,vec2(39.346,11.135)))*24634.6345)-1.;r+=a*uGrain*(1.-.6*abs(2.*dot(r,vec3(.2126,.7152,.0722))-1.));}float n=fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5453);o=vec4(r+(n-.5)/255.,1.);}`,
    });
  {
    const o = new THREE.Mesh(fullscreenQuad, mPost);
    o.frustumCulled = false;
    post.add(o);
  }
  let supersampling = 1; // foreground sharpness: 2 for video frames
  function setSize(w0, h0, k = 1) {
    if (w0 * k === W && h0 * k === H && k === supersampling) return;
    supersampling = k;
    const w = w0 * k,
      h = h0 * k;
    W = w;
    H = h;
    renderer.setSize(w, h, false);
    renderTarget?.dispose();
    renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: lowPower ? 0 : 4,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    renderTarget.depthTexture = null;
    mPost.uniforms.tI.value = renderTarget.texture;
    mPost.uniforms.uAspect.value = h / w;
    U.uResolution.value.set(w, h);
  }

  const uSupersampling = { value: 1 };
  function setView(q, p) {
    M.compose(p, q, unitScale);
    U.uV.value.copy(M).invert();
    U.uEye.value.copy(p);
    viewAxis.set(0, 0, -1).applyQuaternion(q);
  }
  /* motion blur for video frames: K moments of the exposure, summed before the tone curve */
  let accumulationTarget = null,
    accumulationScene = null;
  const uK1 = { value: 1 };
  function accumulate(k, K) {
    if (!accumulationTarget || accumulationTarget.width !== W || accumulationTarget.height !== H) {
      accumulationTarget?.dispose();
      accumulationTarget = new THREE.WebGLRenderTarget(W, H, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
    }
    if (!accumulationScene) {
      accumulationScene = new THREE.Scene();
      const o = new THREE.Mesh(
        fullscreenQuad,
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          depthTest: false,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          uniforms: { tI: { value: null }, uK1 },
          vertexShader: `in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}`,
          fragmentShader: `precision highp float;uniform sampler2D tI;uniform float uK1;out vec4 o;void main(){o=vec4(min(texelFetch(tI,ivec2(gl_FragCoord.xy),0).rgb,vec3(60.))*uK1,1.);}`,
        })
      );
      o.frustumCulled = false;
      accumulationScene.add(o);
    }
    accumulationScene.children[0].material.uniforms.tI.value = renderTarget.texture;
    uK1.value = 1 / K;
    renderer.setRenderTarget(accumulationTarget);
    if (!k) renderer.clear();
    renderer.render(accumulationScene, camera);
  }
  function renderFrame(expo, k = 0, K = 1) {
    if (extension?.vapor) extension.vapor.renderFrame(extension.vapor.T ?? 0);
    if (uGradeStrength.value > 0 && curve(U.uT.value / 60, co)) {
      const d = tGrade.image.data;
      for (let i = 0; i < 256; i++) d[i] = THREE.DataUtils.toHalfFloat(co.v[i]);
      tGrade.needsUpdate = true;
    }
    // ridge sections out of view: skipped
    const sL = Math.hypot(1, U.uL.value.z) / U.uL.value.x,
      halfFov = Math.max(1.02, Math.atan(sL * (1 + S.K * sL * sL)) + 0.04); // half angle of the picture, corners included: wider when the phone is upright
    extension?.beforeRender(U.uEye.value, viewAxis, halfFov);
    for (const o of groundSections) {
      const s = o.userData.s;
      toTarget.copy(s.center).sub(U.uEye.value);
      const d = toTarget.length();
      o.visible =
        d < s.radius * 1.2 ||
        Math.acos(Math.min(1, Math.max(-1, toTarget.dot(viewAxis) / d))) <
          halfFov + Math.asin(Math.min(1, s.radius / d));
    }
    extension?.sortSections(groundSections, U.uEye.value);
    for (const o of groundSections) o.renderOrder += 0.02; // drawn over the relief of the summit
    // on a computer, the distance (five layers blended together) is painted separately, without multisampling, then copied in one go: same image, far less work
    if (!lightweight) {
      if (!distantScene) {
        distantScene = new THREE.Scene();
        for (const o of [...scene.children]) if (o.renderOrder < -7) distantScene.add(o);
        distantTarget = new THREE.WebGLRenderTarget(W / supersampling, H / supersampling, {
          type: THREE.HalfFloatType,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          depthBuffer: false,
          stencilBuffer: false,
        });
        addMesh(
          fullscreenQuad,
          mat({
            backdrop: true,
            depthTest: false,
            depthWrite: false,
            uniforms: { tDistant: { value: distantTarget.texture }, uK: uSupersampling },
            vertexShader: `in vec3 position;void main(){vValid=1.;gl_Position=vec4(position.xy,1.,1.);}`,
            fragmentShader: `uniform sampler2D tDistant;uniform float uK;void main(){o=vec4(texelFetch(tDistant,ivec2(gl_FragCoord.xy/uK),0).rgb,1.);}`,
          }),
          -10
        );
      }
      if (distantTarget.width !== W / supersampling || distantTarget.height !== H / supersampling)
        distantTarget.setSize(W / supersampling, H / supersampling);
      uSupersampling.value = supersampling;
      U.uResolution.value.set(W / supersampling, H / supersampling);
      renderer.setRenderTarget(distantTarget);
      renderer.clear();
      renderer.render(distantScene, camera);
      U.uResolution.value.set(W, H);
    }
    const E_ = 2 ** (expo + ev.value);
    mPost.uniforms.uE.value = E_;
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(scene, camera);
    if (K > 1) {
      accumulate(k, K);
      if (k < K - 1) return;
      mPost.uniforms.tI.value = accumulationTarget.texture;
    }
    if (uBloom.value > 0) tBloom.value = ha.applyBloom(mPost.uniforms.tI.value, W, H, E_);
    renderer.setRenderTarget(null);
    renderer.render(post, camera);
    if (K > 1) mPost.uniforms.tI.value = renderTarget.texture;
  }
  /* relief height, so as not to fall through it when roaming */
  const GX = -9,
    GZ = -29,
    GRID_SPACING = 0.08,
    NX = 230,
    NZ = 530;
  let heights = new Float32Array(NX * NZ).fill(-99);
  for (const o of [groundSections[0], ...rocks, continuation]) {
    const q = o.geometry.attributes.position.array;
    for (let k = 0; k < q.length; k += 3) {
      const i = Math.floor((q[k] - GX) / GRID_SPACING),
        j = Math.floor((q[k + 2] - GZ) / GRID_SPACING);
      if (
        i >= 0 &&
        j >= 0 &&
        i < NX &&
        j < NZ &&
        !(q[k] === ground.lo[0] && q[k + 1] === ground.lo[1]) &&
        q[k + 1] > heights[j * NX + i]
      )
        heights[j * NX + i] = q[k + 1];
    }
  }
  for (let r = 0; r < 5; r++) {
    const n = heights.slice();
    for (let j = 1; j < NZ - 1; j++)
      for (let i = 1; i < NX - 1; i++) {
        const a = j * NX + i;
        if (heights[a] > -90) continue;
        let s = 0,
          c = 0;
        for (const d of [1, -1, NX, -NX])
          if (heights[a + d] > -90) {
            s += heights[a + d];
            c++;
          }
        if (c) n[a] = s / c;
      }
    heights = n;
  }
  function heightAt(x, z) {
    const u = Math.min(NX - 1.01, Math.max(0, (x - GX) / GRID_SPACING - 0.5)),
      v = Math.min(NZ - 1.01, Math.max(0, (z - GZ) / GRID_SPACING - 0.5)),
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j,
      a = j * NX + i;
    return (
      (heights[a] * (1 - f) + heights[a + 1] * f) * (1 - g) +
      (heights[a + NX] * (1 - f) + heights[a + NX + 1] * f) * g
    );
  }
  extension = await extend({
    THREE,
    combineAlpha,
    ridge,
    tGrain,
    GRAIN,
    S,
    U,
    CAM,
    ARM,
    L,
    C,
    renderer,
    scene,
    camera,
    lightweight,
    measure,
    TMAX,
    mat,
    addMesh,
    image,
    dataTexture,
    toHalfFloats,
    halfValue,
    u16,
    decodeBytes,
    loadJSON,
    pixels,
    decodeMesh,
    gridMesh,
    v3,
    vv,
    endpoint,
    fl,
    DIR,
    LIGHTING,
    ROCK_FRAGMENT,
    SHARED,
    FADE,
    tGr,
    part,
    place,
    makeUniforms,
    rightArmUniforms,
    leftArmUniforms,
    bootUniforms,
    legUniforms,
    uVarnish,
    uArmAmbient,
    uArmLighting,
    uLegAmbient,
    uLegLighting,
    axes,
    fixedAxes,
    dynamicAxes,
    sunView,
    shadowMap,
    shadowMaterial,
    shadowScene,
    bodyScene,
    dynamicShadowMap,
    armShadowMap,
    uView,
    capsuleUniforms,
    NC,
    BODY,
    shadowMapSize,
    armGeometry,
    gloveGeometry,
    sleeveGeometry,
    sleeveAlbedo,
    sleeveNormal,
    gloveAlbedo,
    gloveNormal,
    groundSections,
    rocks,
    mountains,
    rear,
    continuation,
    setVisible,
    catmull,
    rightArm,
    leftArm,
    legs,
    mPost,
    post,
    poseLeg,
    ANKLE,
    probe: PROBES,
    filmPose: pose,
  });
  onProgress(1);
  const GAIN = L.gain,
    distant = (t) => {
      const u = Math.min(t / 10, GAIN.length - 1.001),
        i = Math.floor(u);
      return 2 ** (GAIN[i] * (1 - u + i) + GAIN[i + 1] * (u - i) - 0.066);
    };
  const lookAround = (b) => {
    U.uFreeView.value = b ? 1 : 0;
    rear.visible = continuation.visible = b;
  }; // directions that were never filmed
  // Use the physical overlap also when walking back or turning the free camera.
  const terrainHeight = (x, z) => joinHeight(x, z, heightAt(x, z), extension.heightAt);
  return {
    continuation: extension,
    settings: {
      grading: uGradeStrength,
      halo: uBloom,
      edges: uVignette,
      grain: uGrain,
      ev,
      dome: uSkyStretch,
    },
    lookAround,
    heightAt: terrainHeight,
    S,
    U,
    CAM,
    ARM,
    renderer,
    scene,
    limbs,
    setSize,
    pose,
    setView,
    animate,
    renderFrame,
    THREE,
    get W() {
      return W;
    },
    get H() {
      return H;
    },
  };
}
