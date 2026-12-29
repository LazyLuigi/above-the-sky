// Grading: three curves (snow close-ups, panoramas, blast and ice axe), blended into one another along the film.
const C = [
  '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',
].map((b) => new Uint16Array(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer));
const K = [
  [0, 1, 0, 0],
  [29, 1, 0, 0],
  [33, 0.75, 0.25, 0],
  [46, 0.7, 0.3, 0],
  [56, 0.65, 0.35, 0],
  [60, 0.15, 0.85, 0],
  [63.5, 0, 1, 0],
  [83.3, 0, 1, 0],
  [83.7, 0, 0.35, 0.65],
  [84.2, 0, 0.1, 0.9],
  [92.3, 0, 0.15, 0.85],
  [93.8, 0, 1, 0],
  [111.5, 0, 1, 0],
  [113.2, 0, 0.55, 0.45],
  [116, 0, 0.6, 0.4],
  [117.5, 0, 1, 0],
  [130, 0, 1, 0],
]; // time, weight of the three curves
export function curve(T, o) {
  // 256 values from 0 to 1; returns false if nothing has changed
  let i = 0;
  while (i < K.length - 2 && T >= K[i + 1][0]) i++;
  let u = Math.min(1, Math.max(0, (T - K[i][0]) / (K[i + 1][0] - K[i][0])));
  u = u * u * (3 - 2 * u);
  const w = [1, 2, 3].map((c) => K[i][c] * (1 - u) + K[i + 1][c] * u),
    s = w.map((x) => x.toFixed(4)).join();
  if (s === o.s) return false;
  o.s = s;
  for (let k = 0; k < 256; k++) o.v[k] = (w[0] * C[0][k] + w[1] * C[1][k] + w[2] * C[2][k]) / 65535;
  return true;
}
export const GLSL = `vec3 colorGrade(vec3 r){vec3 c=vec3(texture(tGr,vec2((r.r*255.+.5)/256.,.5)).r,texture(tGr,vec2((r.g*255.+.5)/256.,.5)).r,texture(tGr,vec2((r.b*255.+.5)/256.,.5)).r)*255.;
float l=dot(c,vec3(.2126,.7152,.0722)),M=max(c.r,max(c.g,c.b)),m=min(c.r,min(c.g,c.b)),sa=(M-m)/max(M,1.);c=l+(c-l)*(1.+.16*(1.-sa)*smoothstep(8.,60.,l)-.30*smoothstep(170.,245.,l));
float hi=smoothstep(110.,235.,l),lo=(1.-smoothstep(10.,95.,l))*smoothstep(0.,24.,l);c=c*(1.+hi*vec3(.012,0.,-.026))+lo*vec3(-1.5,1.2,4.);c.g+=3.2*clamp((c.b-max(c.r,c.g))/60.,0.,1.);return clamp(c/255.,0.,1.);}`;
