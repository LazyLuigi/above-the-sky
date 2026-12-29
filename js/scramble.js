// The climber moves relative to one shelf of snow. X across, Y outward, Z downhill.
// All times below are film seconds. No frame-to-frame state is integrated.
import { curve, smoothStep as s, waveNoise as noise, clampValue as sat } from './summit.js';
import { snowShelf } from './snow-shelf.js';
const rad = Math.PI / 180;
import { solveBody, drift } from './rescue-body.js';
const tipIds = [
  [15853, 6369, 3001],
  [1470, 1560, 1505],
  [19682, 1335, 10782],
  [4265, 4285, 4335],
  [3261, 7485, 3262],
];
export function makeScramble(R) {
  const { THREE: T } = R.O,
    { mesh, curl } = R.fallRig;
  const v = (...p) => new T.Vector3(...p),
    rot = (axis, d) => new T.Quaternion().setFromAxisAngle(axis, d * rad);
  const X = v(1, 0, 0),
    Y = v(0, 1, 0),
    Z = v(0, 0, 1),
    basis = (x, y, z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const down = v(0.91, -1.03, 0.41).normalize(),
    side = v(0.41, 0.092, -0.91);
  side.addScaledVector(down, -down.dot(side)).normalize();
  const up = v().crossVectors(down, side).normalize(),
    frame = basis(side, up, down);
  const origin = v(6.6, 7.99, -30.6).addScaledVector(down, -0.97);
  const offset = (t) => origin.clone().addScaledVector(down, drift(t));
  const world = (p, t) => p.clone().applyQuaternion(frame).add(offset(t));
  const shape = (x, z) =>
    0.006 * Math.sin(x * 11 + z * 9) +
    0.005 * Math.sin(z * 16 + x * 2) +
    0.0027 * Math.cos(x * 31 - z * 22) +
    0.0018 * Math.sin(x * 47 + z * 19);
  const body = solveBody(T, shape);
  const attempts = body.events.map((e) => [e.side, e.time, e.release]);
  const weight = (t) => s(93.5, 94.018, t) * (1 - s(95.45, 95.93, t));
  const centre = (p) => p.shoulder0.clone().lerp(p.shoulder1, 0.5);
  function look(t) {
    // The eye rides the moving skull. A short neck response and an active gaze
    // preserve the line of sight as the shoulders roll and the hands switch.
    const pose = body.sample(t),
      lag = body.sample(t - 0.035),
      mid = centre(lag);
    const neck = lag.head.clone().sub(mid);
    const across = pose.shoulder0.clone().sub(pose.shoulder1);
    const roll = Math.atan2(across.y, across.x) / rad;
    const yaw = Math.atan2(across.z, across.x) / rad;
    let pull = 0,
      jerk = 0,
      kick = 0;
    for (const e of body.events) {
      const u = t - e.time,
        r = t - e.release;
      pull += e.side * s(-0.23, -0.025, u) * (1 - s(0.03, 0.213, u));
      if (u > 0) jerk += Math.sin(39 * u) * Math.exp(-14 * u);
      if (r > 0) kick += e.side * Math.sin(32 * r) * Math.exp(-11 * r);
    }
    const pitch =
      55 +
      clampPitch((neck.y - 0.136) * -92) +
      jerk * 5.2 +
      1.6 * noise(t * 12, 32) -
      12 * s(95.36, 95.66, t);
    const eye = pose.head.clone().add(v(0, 0.067, 0.046));
    const q = frame
      .clone()
      .multiply(rot(Y, -7.6 * pull - 0.38 * yaw + 2.6 * kick))
      .multiply(rot(X, -pitch))
      .multiply(rot(Z, roll * 1.02 + 6.6 * kick + 1.1 * noise(t * 10, 8)));
    return { p: world(eye, t), q, e: -1 + 0.06 * noise(t * 2, 4) };
  }
  const clampPitch = (x) => sat(x, -9, 10);
  const digitSets = tipIds.map((ids, i) =>
    ids.map((j) => v().fromBufferAttribute(mesh.attributes.position, j))
  );
  const arr = () => Array.from({ length: 16 }, () => new T.Matrix4());
  // Compute hand translation, independent joint flexion and the actual glove/snow intersections.
  // Both the animation and the impression bake call this exact solver.
  function arm(t, sign, bones) {
    const left = sign < 0;
    const idx = +left,
      pose = body.sample(t);
    const evs = [body.events[idx], body.events[idx + 2]];
    const root = pose['shoulder' + idx],
      wrist = pose['wrist' + idx],
      elbow = pose['elbow' + idx];
    const { x, z } = wrist;
    // Extending, planting, tearing free and clenching all use different rates.
    let contact = 0,
      closing = 0,
      opening = 0,
      pitch = 0,
      at = 0,
      flick = 0;
    for (const e of evs) {
      const a = t - e.time,
        b = t - e.release;
      const on = s(-0.032, 0.032, a) * (1 - s(-0.012, 0.041, b));
      contact += on;
      at += sat(a / (e.release - e.time)) * on;
      opening += s(-0.225, -0.1, a) * (1 - s(-0.049, 0.03, a));
      closing += s(-0.006, 0.091, a) * (1 - s(0.048, 0.146, b));
      pitch += s(-0.22, -0.088, a) * (1 - s(-0.073, -0.012, a)) * 13;
      flick += s(-0.015, 0.083, b) * (1 - s(0.083, 0.222, b));
    }
    const load = (left ? pose.L : pose.R) / 400;
    const twist = sat((elbow.x - x) * -30, -6, 6);
    const yaw = -sign * (10 + at * 7 - 13 * flick) + twist + noise(8 * t, 11 + sign) * 3;
    const tilt = 12 + pitch + 9 * flick - 4 * contact + 3 * load;
    const bank = sign * (14 + 23 * flick - 12 * contact + 5 * noise(8 * t, 25 + sign));
    // Local -X points to the fingertips. Reflect only the lateral anatomy for a left glove.
    const local = basis(Z.clone(), X.clone().multiplyScalar(sign), Y.clone().multiplyScalar(sign));
    const q = rot(Y, -yaw)
      .multiply(rot(X, tilt + 7 * contact + noise(4 * t, 91 + sign) * 1.3))
      .multiply(rot(Z, bank + sign * contact * 3))
      .multiply(local);
    const clench = (t, delay) => {
      let v = 0.053;
      for (const e of evs) {
        const age = t - e.time - delay,
          r = t - e.release - delay;
        v += 0.415 * s(-0.005, 0.101, age) * (1 - s(0.036, 0.16, r));
        v += 0.248 * s(-0.045, 0.012, r) * (1 - s(0.015, 0.133, r));
        v -= 0.206 * s(-0.205, -0.111, age) * (1 - s(-0.055, 0.026, age));
      }
      return v;
    };
    const amounts = [0.55, 1, 0.97, 0.99, 1.06].map((k, i) => {
      const lag = [0.035, 0.01, 0, 0.007, 0.023][i];
      return [0, 0.011, 0.029].map((d, j) =>
        sat(clench(t, d + lag) * k * [0.72, 1.07, 1.04][j] + 0.012 * noise(t * 7 + i, 33 + j), -0.2, 0.88)
      );
    });
    const spread = 0.79 + 0.61 * opening - 0.38 * closing;
    curl(amounts, bones, spread);
    const w0 = v(0.006, 0.003, -0.002);
    const localTip = (p) => {
      const out = p.sub(w0);
      out.z *= sign;
      return out.applyQuaternion(q);
    };
    const pads = digitSets.map((set, i) =>
      set.map((p) => localTip(p.clone().applyMatrix4(bones[3 * i + 3]))).reduce((a, b) => (a.y < b.y ? a : b))
    );
    const min = pads
      .slice(1)
      .map((p) => shape(x + p.x, z + p.z) - p.y)
      .sort((a, b) => b - a);
    const sink = (0.017 + 0.011 * load + 0.006 * at) * contact;
    // Resolve the glove thickness at the actual pads after skinning. The
    // two arm lengths stay fixed when the wrist centre is corrected.
    const rest = (min[0] + min[1]) * 0.5 - sink + 0.002;
    wrist.y = Math.max(min[0] - 0.028, wrist.y + (rest - wrist.y) * contact);
    const axis = wrist.clone().sub(root),
      len = axis.length(),
      D = sat(len, 0.101, 0.689);
    axis.normalize();
    if (len > D) wrist.copy(root).addScaledVector(axis, D);
    const pole = elbow.clone().sub(root);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const proj = (0.335 ** 2 - 0.355 ** 2 + D ** 2) / (2 * D);
    elbow
      .copy(root)
      .addScaledVector(axis, proj)
      .addScaledVector(pole, Math.sqrt(Math.max(0, 0.335 ** 2 - proj ** 2)));
    const tips = pads.map((p) => p.clone().add(wrist));
    return { wrist, elbow, root, tips, q, contact, at, depth: sink, len, amounts, spread };
  }
  const both = [arr(), arr()];
  const snow = snowShelf(R, {
    frame,
    body,
    shape,
    attempts,
    arm: (t, d) => arm(t, d, both[+(d < 0)]),
    offset,
  });
  function render(t, sign, bones) {
    const pose = arm(t, sign, bones);
    return {
      ...pose,
      wrist: world(pose.wrist, t),
      elbow: world(pose.elbow, t),
      root: world(pose.root, t),
      q: frame.clone().multiply(pose.q),
    };
  }
  return { look, weight, render, snow, down, body, world, arm: (t, d) => arm(t, d, both[+(d < 0)]) };
}
