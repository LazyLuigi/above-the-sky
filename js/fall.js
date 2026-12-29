// Alternate ending. All motion is a pure function of shutter time, in film seconds.
import { curve, smoothStep as s, waveNoise as noise, clampValue as sat } from './summit.js';
import { makeRunout } from './runout.js';
import { makeTumble } from './tumble.js';
import { makeScramble } from './scramble.js';
import { makeSlab } from './slab.js';
import { makeLedge, CONTACT_CUT, BLACK } from './ledge.js';
import { makeSpindrift } from './spindrift.js';

const rad = Math.PI / 180;
const impacts = [
  [91.82, 0.12],
  [92.23, 0.2],
  [93.08, 0.44],
  [93.69, 0.32],
  [94.39, 0.52],
  [95.31, 0.42],
  [95.96, 1],
  [96.6, 0.88],
  [97.94, 0.39],
  [98.67, 0.66],
  [102.16, 1],
  [103.27, 0.77],
  [104.62, 0.93],
  [105.47, 1],
];
const hit = (t) =>
  impacts.reduce(
    (s, [u, w]) => s + (t < u ? 0 : w * (1 - Math.exp(-95 * (t - u))) * Math.exp(-7 * (t - u))),
    0
  );
const route = curve([
  // east, south, height above the snow / clearance on the flight arc
  [91.6, 5.55, -31.2, 1.9],
  [92.5, 5.53, -31.14, 1.78],
  [93.04, 5.52, -31.15, 1.74],
  [93.34, 5.62, -31.12, 1.48],
  [93.78, 5.91, -30.97, 1.28],
  [94.38, 6.52, -30.66, 0.47],
  [94.66, 6.7, -30.59, 0.52],
  [94.97, 6.79, -30.56, 0.54],
  [95.3, 7.01, -30.48, 0.46],
  [95.9, 8.52, -29.85, 0.6],
  [96.25, 9.54, -29.41, 1.04],
  [96.6, 10.66, -28.87, 0.31],
  [97.45, 13.4, -27.65, 1.06],
  [98.38, 16.3, -26.2, 1.57],
  [99.15, 18.64, -25.34, 6.1],
  [100.4, 20.56, -24.34, 8.35],
  [101.34, 22.26, -23.53, 6.05],
  [102.17, 25.9, -21.91, 0.54],
  [102.78, 27.5, -21.02, 1.55],
  [103.28, 29.3, -20.4, 0.48],
  [104.2, 30.77, -19.64, 0.76],
  [105.55, 32.4, -18.98, 0.25],
  [106.5, 32.48, -18.93, 0.31],
]);
const aim = curve([
  // continuous, unwrapped yaw, pitch, roll, exposure
  [91.6, 94, -44, 0, -1.05],
  [92.02, 101, -45, 1, -1.08],
  [92.43, 102, -49, 2, -1.12],
  [92.96, 96, -53, 0, -1.12],
  [93.18, 101, -57, -5, -1.13],
  [93.56, 116, -50, -10, -1.03],
  [93.91, 111, -39, -5, -1],
  [94.17, 87, -48, 5, -1.05],
  [94.4, 54, -58, 16, -0.95],
  [94.71, 35, -43, 10, -0.97],
  [95.06, 22, -42, 6, -0.9],
  [95.33, 18, -48, 1, -0.9],
  [95.63, -6, -43, -26, -0.77],
  [95.94, -42, -23, -72, -0.72],
  [96.23, -66, 18, -125, -0.65],
  [96.62, -52, 60, -201, -0.81],
  [97.12, -26, 83, -276, -0.95],
  [97.85, 42, 4, -395, -0.8],
  [98.26, 52, -18, -442, -0.88],
  [98.7, 41, 2, -408, -0.96],
  [99.18, 49, 1, -371, -0.91],
  [99.73, 71, -16, -352, -0.84],
  [100.44, 99, -22, -346, -0.67],
  [101.18, 123, -19, -354, -0.55],
  [101.64, 142, -25, -373, -0.6],
  [102.12, 157, -61, -432, -0.87],
  [102.54, 175, -103, -530, -1.01],
  [103.18, 268, -277, -672, -0.82],
  [103.57, 344, -343, -735, -0.75],
  [104.25, 408, -364, -819, -0.99],
  [104.72, 442, -405, -881, -0.85],
  [105.6, 403, -499, -965, -0.9],
]);
// On the first strike the sleeve crosses the eyes. On the second, pressure
// under the drift lowers exposure. Only the final cut goes to full black.
const burial = curve([
  [95, 1],
  [96.52, 1],
  [96.74, 0.56],
  [96.99, 0.29],
  [97.28, 0.62],
  [97.67, 1],
  [102.34, 1],
  [102.62, 0.5],
  [102.89, 0.145],
  [103.08, 0.22],
  [103.44, 1],
  [104.25, 0.95],
  [104.79, 0.38],
  [105.08, 1],
  [105.13, 1],
]);
// One turn around an oblique axis through the shoulders. The guide tips
// forward, the body tries to catch up and the head lags the shoulder line.
const turnover = curve([
  [100.14, 0],
  [100.48, 15],
  [100.83, 65],
  [101.24, 157],
  [101.61, 248],
  [101.93, 320],
  [102.22, 354],
  [102.4, 360],
]);
export function makeFall(R) {
  const { THREE: T, U, mPost, setVisible, legs } = R.O;
  const vv = (...v) => new T.Vector3(...v);
  const X = vv(1, 0, 0),
    Y = vv(0, 1, 0),
    Z = vv(0, 0, 1),
    rot = (axis, d) => new T.Quaternion().setFromAxisAngle(axis, d * rad);
  const old = R.pose,
    grip = makeScramble(R),
    slab = makeSlab(R);
  R.gripStudy = grip;
  function guide(T, steady = false) {
    const t = T;
    const [x, z, h] = route(t),
      [yaw, pitch, roll, e] = aim(t);
    const a = hit(t),
      drift = s(92.6, 94.3, t) * (1 - s(98.45, 99.5, t) + s(101.45, 102.2, t));
    const wiggle = (i) =>
      steady ? 0 : a * (noise(t * 24, i) + 0.44 * noise(t * 51, 31 + i)) + 0.075 * drift * noise(t * 8, i);
    const y = R.smoothedGroundHeight(x, z) + h;
    const p = vv(x + 0.036 * wiggle(1), y + 0.061 * wiggle(2), z + 0.04 * wiggle(3));
    const q = rot(Y, -yaw + 5 * wiggle(4))
      .multiply(rot(X, pitch + 8 * wiggle(5)))
      .multiply(rot(Z, roll + 5.7 * wiggle(6)));
    if (t > 100.14 && t < 102.4) {
      const winding = rot(vv(0.285, -0.13, 0.95).normalize(), -turnover(t));
      const hinge = vv(0, -0.294, 0.099);
      // Leave the centre of rotation on the torso instead of spinning an
      // image about its central pixel. Move the entire target frame.
      const orbit = hinge.clone().sub(hinge.clone().applyQuaternion(winding));
      p.add(orbit.applyQuaternion(q));
      q.multiply(winding);
    }
    // Continue down the fall line after letting go. The original route
    // catches up during the whiteout. Never interpolate back uphill.
    if (t > 95.34 && t < 97.5)
      p.addScaledVector(grip.down, 1.52 * s(95.34, 95.53, t) * (1 - s(95.6, 97.5, t)));
    const weight = grip.weight(T);
    if (weight > 0) {
      const look = grip.look(T);
      // Two arcs through a fixed bank. At ~180 degrees a shortest-path slerp
      // between moving endpoints suddenly chooses the other side of the ridge.
      if (T < 94.16) {
        const mid = rot(Y, -18).multiply(rot(X, -58)).multiply(rot(Z, 7));
        q.slerp(mid, weight).slerp(mid.slerp(look.q, weight), weight);
      } else q.slerp(look.q, weight);
      return { p: p.lerp(look.p, weight), q, e: e + (look.e - e) * weight };
    }
    return { p, q, e };
  }
  const tumble = (R.tumble = makeTumble(R, (t) => guide(t, true), grip));
  const ledge = (R.ledge = makeLedge(R));
  function cameraAt(t) {
    if (t >= CONTACT_CUT) return ledge.eye(t);
    const c = guide(t),
      f = tumble.weight(t);
    if (f > 0) {
      const h = tumble.sample(t);
      c.p.lerp(h.eye, f);
      c.q.slerp(h.q, f);
    }
    return c;
  }
  R.pose = (frame) => {
    const t = frame / 60;
    if (t <= 91.66) return old(frame);
    const p = cameraAt(t);
    if (t < 92.48) {
      const o = old(frame),
        a = s(91.66, 92.48, t);
      p.p.lerp(o.p, 1 - a);
      p.q.slerp(o.q, 1 - a);
      p.e += (o.e - p.e) * (1 - a);
    }
    return p;
  };
  const runout = makeRunout(R);
  const spray = makeSpindrift(R, cameraAt, hit);
  const hands = makeHands(R, grip, hit);
  const reset = () => {
    runout(0);
    slab(0);
    ledge.update(0);
    spray(0);
    grip.snow.update(0);
    hands(0);
  };
  R.resetFall = reset;
  R.fallHands = (t, climber) => {
    grip.snow.update(t);
    slab(t);
    hands(climber ? t : 0);
    if (t >= 93.29) {
      for (const group of legs) setVisible(group, false);
      U.uBoots.value[1].w = U.uBoots.value[3].w = 0;
    }
  };
  return {
    animate(frame, T) {
      const t = T;
      spray(t);
      ledge.update(t);
      runout(t < CONTACT_CUT ? t : 0, t > 96.77 && t < CONTACT_CUT ? tumble.sample(t) : null);
      if (t < 91.6) return;
      if (t > 93.4) {
        R.puffs.visible = false;
        R.veil.visible = false;
      }
      // The old standing capsule would cast a second head once the climber is prone.
      if (t > 93.48) U.uDynamicShadowParams.value.w = 0;
      mPost.uniforms.uFade.value = t >= BLACK ? 0 : t >= CONTACT_CUT ? 1 : burial(t);
    },
  };
}

// Two independent 15-joint gloves and sleeves, using the original climber's materials.
// Blend between airborne poses and four contacts in the frame of the sliding snow.
function makeHands(R, grip, hit) {
  const { THREE: T, makeUniforms, part, setVisible, place, sleeveGeometry, sleeveAlbedo, sleeveNormal } = R.O;
  const vv = (...v) => new T.Vector3(...v);
  const { mesh, a, n, curl } = R.fallRig;
  const mixFocus = (a) => a.wrist0.clone().lerp(a.wrist1, 0.5);
  const make = (side, keys) => {
    const u = { ...makeUniforms(), uBones: { value: Array.from({ length: 16 }, () => new T.Matrix4()) } },
      group = [];
    const sleeve = makeUniforms();
    part(mesh, u, a, n, 'HAND', group);
    part(sleeveGeometry, sleeve, sleeveAlbedo, sleeveNormal, 'SLEEVE', group);
    // Ice collected by the wool stays in the material frame, even when the wrist turns.
    const frost = { value: 0 },
      overSnow = { value: 0 };
    for (const [k, obj] of group.entries()) {
      const m = obj.material;
      m.uniforms.uFrost = frost;
      m.uniforms.uLoaded = overSnow;
      m.fragmentShader = m.fragmentShader
        .replace('void main(){', 'uniform float uFrost,uLoaded;void main(){')
        .replace(
          'vec3 c=a*(am+',
          `
          vec3 flakeUV=vec3(vUv*${k ? '122.' : '84.'},2.);
          float frostMask=valueNoise(flakeUV*.11)*.52+valueNoise(flakeUV*.54)*.28+valueNoise(flakeUV)*.20;
          float coat=smoothstep(.57,.72,frostMask)*smoothstep(.31,.77,valueNoise(flakeUV*4.4))*uFrost;
          float snowCover=smoothstep(6300.,6320.,uT);
          coat*=1.-.62*snowCover;
          a=mix(a,vec3(.69,.78,.93),coat);am+=vec3(.07,.12,.19)*coat;
          a*=mix(vec3(1.),vec3(.67,.77,.93),uLoaded);
          am+=uLoaded*vec3(.088,.144,.240);
          V*=1.-.33*snowCover;
          vec3 c=a*(am+`
        );
    }
    const W = vv(0.006, 0.003, -0.002),
      X = vv(1, 0, 0),
      Y = vv(0, 1, 0),
      Z = vv(0, 0, 1),
      rot = (axis, r) => new T.Quaternion().setFromAxisAngle(axis, r * rad);
    sleeve.uLimbTarget.value.w = 0;
    sleeve.uWristOrigin.value.set(0, 0, 0);
    for (let i = 0; i < 27; i++) sleeve.uCC.value[i].set(...R.CC[i]);
    const track = curve(keys),
      L = side < 0;
    setVisible(group, false);
    return (time) => {
      const t = time,
        factor = s(93.855, 94.04, time) * (1 - s(95.455, 95.86, time));
      const active = t > 93.54 && t < BLACK;
      setVisible(group, active);
      if (!active) return;
      const [x, y, d, roll, bend, f, tilt] = track(t);
      const h = hit(t),
        delta = (0.007 + 0.025 * h) * (1 - 0.68 * s(99, 99.6, t) * (1 - s(101.2, 101.75, t)));
      const jitter = (i) => noise(t * (4.4 + i * 0.3), i + side * 35) * delta;
      const c = R.viewPose,
        w = vv(side * x + jitter(4), y + jitter(3), -d + jitter(1));
      if (time < 94.14) w.y -= 0.4 * (1 - s(93.855, 94.04, time));
      // Palm basis in camera space. The left hand reflects only the anatomical lateral axis.
      const xx = vv(Math.sin(roll * rad) * side, -Math.cos(roll * rad), bend * 0.014).normalize();
      const zz = vv(0, 0.15, 1);
      zz.addScaledVector(xx, -zz.dot(xx)).normalize();
      const yy = vv().crossVectors(zz, xx);
      const q0 = new T.Quaternion()
        .setFromRotationMatrix(new T.Matrix4().makeBasis(xx, yy, zz))
        .multiply(rot(X, side * (tilt + jitter(7) * 200)));
      if (L) q0.multiply(rot(X, 180));
      const q = c.q.clone().multiply(q0),
        wrist = w.applyQuaternion(c.q).add(c.p);
      const sidePose = factor > 0 ? grip.render(time, side, u.uBones.value) : null;
      const onRim = time >= CONTACT_CUT;
      const weight = onRim ? 1 : R.tumble.weight(time);
      const tumbling = onRim ? R.ledge.hands(time) : weight > 0 ? R.tumble.sample(time) : null;
      const i = +L;
      const isHolding = factor >= 0.9999;
      overSnow.value = onRim ? 0.47 : factor;
      if (sidePose) {
        grip.snow.hand(time, side, sidePose);
        wrist.lerp(sidePose.wrist, factor);
        q.slerp(sidePose.q, factor);
      }
      if (tumbling) {
        wrist.lerp(tumbling['wrist' + i], weight);
        q.slerp(tumbling['palm' + i], weight);
      }
      const off = W.clone();
      if (L) off.z *= -1;
      const base = wrist.clone().sub(off.applyQuaternion(q));
      const depth = 1 - 0.31 * s(95.2, 95.74, t) * (1 - factor) * (1 - weight);
      place(u, q, base, depth, c.p, L);
      const grab = grip.body.events[+L].time;
      frost.value = 0.36 * s(grab, grab + 0.47, time) + 0.5 * s(95.95, 96.9, t) - 0.21 * s(99.1, 100.95, t);
      if (!isHolding || tumbling) {
        const air = [0.58, 0.79, 0.96, 1.03, 1.14].map((k, i) =>
          sat(k * f + 0.039 * noise(4 * t + i * 0.33, 73 + i + side * 9))
        );
        const looseSpread = (1 - f) * (0.72 + 0.24 * noise(t * 2, side + 20));
        const amounts = air.map((a, j) =>
          [0, 1, 2].map((k) => {
            const claw = sidePose ? a + (sidePose.amounts[j][k] - a) * factor : a;
            return tumbling ? claw + (tumbling['bend' + i][j][k] - claw) * weight : claw;
          })
        );
        const spread = looseSpread * (1 - factor) + (sidePose?.spread || 0) * factor;
        curl(
          amounts,
          u.uBones.value,
          tumbling ? spread + (tumbling['spread' + i] - spread) * weight : spread
        );
      }
      // Arms and gloves use the same head-relative depth. The last third
      // of the jacket follows the simulated shoulder, including during recoil.
      const root = vv(side * (0.4 + tilt * 0.0006), -0.4, -0.022);
      const dir = root.sub(wrist.clone().sub(c.p).applyQuaternion(c.q.clone().invert()));
      if (sidePose) dir.lerp(sidePose.elbow.clone().sub(wrist).applyQuaternion(c.q.clone().invert()), factor);
      if (tumbling)
        dir.lerp(tumbling['elbow' + i].clone().sub(wrist).applyQuaternion(c.q.clone().invert()), weight);
      const length = dir.length();
      const rotSleeve = c.q
        .clone()
        .multiply(new T.Quaternion().setFromUnitVectors(Z, dir.normalize()))
        .multiply(rot(Z, side * 52));
      // Overlap the cuff with the knitted wrist, including at the most
      // oblique angle of the elbow while hauling the body up onto the lip.
      const overlap = onRim ? 0.018 : 0;
      sleeve.uWristOrigin.value.z = -overlap;
      sleeve.uSleeveLength.value = (length + 0.035 + overlap) / 0.52;
      // Bend the final part of the garment smoothly from forearm into the upper arm.
      // Keep the extension target in world space, identical in both shadow passes.
      sleeve.uLimbTarget.value.w = 0;
      if (sidePose || tumbling) {
        const end = wrist.clone().addScaledVector(Z.clone().applyQuaternion(rotSleeve), length + 0.035);
        const to = end.clone();
        if (sidePose) to.lerp(sidePose.root.clone().lerp(c.p, 0.13), factor);
        if (tumbling) to.lerp(tumbling['shoulder' + i], weight);
        sleeve.uLimbTarget.value.set(to.x, to.y, to.z, 2);
        sleeve.uLimbExtent.value.set(0.324, 0.503, -0.032, 0.11);
      }
      place(sleeve, rotSleeve, wrist, depth, c.p, false);
      if (!L) R.focusPoint = tumbling ? mixFocus(tumbling) : sidePose ? wrist.clone().lerp(c.p, 0.34) : wrist;
    };
  };
  // time, lateral, up, reach, outward cant, wrist bend, curl, pronation
  const right = make(1, [
    [93.5, 0.51, -0.55, 0.29, 39, 34, 0.5, 20],
    [93.88, 0.32, -0.24, 0.39, 37, 29, 0.28, 9],
    [94.15, 0.18, -0.034, 0.48, 31, 34, 0.09, -6],
    [94.42, 0.155, -0.045, 0.52, 29, 60, 0.18, 0],
    [94.72, 0.17, -0.05, 0.48, 19, 44, 0.6, 8],
    [94.97, 0.235, -0.11, 0.48, 4, 36, 0.85, 15],
    [95.27, 0.29, -0.16, 0.33, 41, 20, 0.43, 35],
    [95.67, 0.21, -0.05, 0.39, 48, 18, 0.14, 11],
    [96.04, 0.34, 0.01, 0.35, 63, 24, 0.53, 52],
    [96.69, 0.39, -0.27, 0.3, 51, 2, 0.61, 20],
    [97.68, 0.17, -0.1, 0.38, 26, 50, 0.44, 16],
    [98.44, 0.32, -0.19, 0.36, 36, 33, 0.64, 13],
    [98.95, 0.265, -0.115, 0.365, 29, 17, 0.42, 21],
    [99.62, 0.156, -0.02, 0.47, 25, 24, 0.04, 2],
    [100.12, 0.14, -0.018, 0.5, 22, 32, 0.21, -12],
    [100.65, 0.21, -0.047, 0.465, 14, 27, 0.56, -32],
    [101.17, 0.31, -0.18, 0.39, 42, 18, 0.32, 22],
    [101.7, 0.25, -0.11, 0.35, 48, -12, 0.07, 21],
    [102.18, 0.047, 0.021, 0.252, 64, -6, 0.43, 39],
    [102.8, 0.34, -0.16, 0.31, 19, 0, 0.81, -21],
    [103.72, 0.245, -0.155, 0.35, 17, 26, 0.54, 4],
    [104.7, 0.38, 0.04, 0.32, 78, 2, 0.66, 56],
    [105.55, 0.23, -0.27, 0.28, 32, 31, 0.7, 1],
  ]);
  const left = make(-1, [
    [93.5, 0.52, -0.72, 0.29, 55, 18, 0.6, 29],
    [94.02, 0.35, -0.28, 0.32, 40, 9, 0.56, 36],
    [94.32, 0.19, -0.043, 0.39, 29, 27, 0.09, 14],
    [94.57, 0.14, -0.041, 0.47, 16, 40, 0.16, 2],
    [94.96, 0.14, -0.048, 0.48, 18, 55, 0.52, -27],
    [95.3, 0.154, -0.054, 0.45, 24, 51, 0.77, -17],
    [95.53, 0.168, -0.013, 0.42, 32, 19, 0.58, -7],
    [95.92, 0.17, 0.044, 0.39, 52, 14, 0.14, 18],
    [96.67, 0.18, -0.088, 0.32, 58, 8, 0.56, 11],
    [97.56, 0.32, -0.14, 0.28, 56, 22, 0.55, 29],
    [98.53, 0.103, 0.015, 0.29, 67, -5, 0.56, 14],
    [98.96, 0.153, 0.004, 0.39, 42, 18, 0.13, 20],
    [99.44, 0.174, -0.013, 0.5, 23, 20, 0.04, 12],
    [99.88, 0.19, -0.07, 0.445, 12, 16, 0.22, 29],
    [100.42, 0.237, -0.096, 0.414, 31, 24, 0.3, 36],
    [101.07, 0.168, 0.026, 0.495, 12, 16, 0.06, 8],
    [101.55, 0.103, 0.03, 0.398, 36, 23, 0.4, -6],
    [102.14, 0.2, -0.024, 0.34, 47, 18, 0.14, 23],
    [102.76, 0.17, 0.032, 0.27, 61, 15, 0.57, 34],
    [103.53, 0.167, 0.046, 0.33, 49, -6, 0.24, 16],
    [104.8, 0.39, -0.24, 0.27, 21, 5, 0.65, 6],
    [105.55, 0.33, -0.28, 0.3, 18, 29, 0.68, 0],
  ]);
  return (t) => {
    left(t);
    right(t);
    if (t >= 94.03 && t <= 95.475) {
      const both = grip.look(t);
      R.focusPoint = both.p.clone().lerp(R.focusPoint, 0.65);
    }
  };
}
