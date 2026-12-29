// Final overhang. Units are metres and seconds. Positive Z faces the drop.
// A single transform owns the detached lip, both handholds and the spall.
import { curve, smoothStep as S, waveNoise as noise } from './summit.js';
import { cornice } from './cornice.js';

export const CONTACT_CUT = 105.1,
  BLACK = 112.53;
const split = 111.05,
  rad = Math.PI / 180;
const gaze = curve([
  // time, eye xyz, heading, elevation, cant, EV
  [105.1, -0.28, 0.81, 0.82, 13, -50, -65, -0.9],
  [105.29, -0.18, 0.54, 0.625, 12, -37, -47, -0.99],
  [105.54, -0.073, 0.203, 0.47, 8, -18, -16, -1.03],
  [105.72, 0.034, -0.032, 0.423, 6, 2, 6, -0.85],
  [105.9, 0.086, -0.325, 0.395, 3, 28, 18, -0.71],
  [106.015, 0.071, -0.29, 0.418, -10, 27, 8, -0.81],
  [106.14, 0.026, -0.324, 0.448, -8, 32, 0, -0.8],
  [106.49, -0.095, -0.35, 0.416, -2, 36, -9, -0.85],
  [106.89, -0.016, -0.305, 0.434, 6, 31, -1, -0.82],
  [107.21, 0.04, -0.246, 0.428, -2, 23, 4, -0.79],
  [107.76, -0.028, -0.302, 0.418, -12, 41, -2, -0.8],
  [108.16, -0.01, -0.312, 0.412, -14, 51, -6, -0.84],
  [108.67, 0.022, -0.284, 0.427, -7, 54, -2, -0.86],
  [108.97, 0.012, -0.305, 0.417, 6, 49, 4, -0.88],
  [109.16, -0.064, -0.365, 0.402, 32, 69, 19, -0.94],
  [109.37, -0.039, -0.363, 0.365, 38, 53, 16, -0.93],
  [109.82, 0.017, -0.254, 0.431, 10, 23, 4, -0.81],
  [110.18, 0.036, -0.183, 0.391, -3, 22, -4, -0.85],
  [110.41, -0.007, -0.219, 0.386, -7, 25, -6, -0.9],
  [110.81, -0.038, -0.108, 0.368, 1, 14, 4, -0.98],
  [111.045, -0.012, -0.148, 0.387, -3, 17, 1, -0.97],
  [111.19, 0.041, -0.331, 0.439, 0, 23, -5, -0.88],
  [111.43, 0.123, -1.021, 0.675, -2, 34, -13, -0.76],
  [111.67, 0.15, -2.14, 1.012, -5, 53, -12, -0.69],
  [111.95, 0.072, -4.1, 1.22, -9, 66, 2, -0.81],
  [112.32, -0.113, -7.95, 1.94, -23, 76, 45, -0.9],
  [112.59, -0.34, -11.63, 2.52, -21, 102, 92, -0.94],
  [112.95, -0.57, -16, 3, -8, 145, 116, -1],
]);

// Timed wingbeats are applied by the original eagle rig. Level out just
// above the rim with the near wing dropping down toward the observer.
export function makeLedge(R) {
  const { THREE: T } = R.O;
  const V = (...a) => new T.Vector3(...a),
    X = V(1, 0, 0),
    Y = V(0, 1, 0),
    Z = V(0, 0, 1);
  const pivot = V(75, 0, 0);
  const rot = (a, d) => new T.Quaternion().setFromAxisAngle(a, d * rad);
  function flight(t, out) {
    const phase = t - 109,
      u = phase - 0.067 * Math.tanh(phase * 5.7),
      dv = Math.max(0, -u);
    return out
      .set(
        0.145 + 3.54 * u + 0.63 * dv * dv,
        0.533 - 0.32 * u + 5.86 * (dv - 0.133 * (1 - Math.exp(-7.52 * dv))) + 0.93 * Math.max(0, u) ** 2,
        -0.105 + 5.31 * u - 0.41 * dv * dv
      )
      .add(pivot);
  }
  function eye(t) {
    const [x, y, z, yaw, pitch, roll, e] = gaze(t);
    const knock = (t0, k) => (t < t0 ? 0 : k * Math.sin(50 * (t - t0)) * Math.exp(-10 * (t - t0)));
    const a =
      knock(105.722, 1) +
      knock(105.846, -0.6) +
      knock(106.05, 0.7) +
      knock(109.031, 0.4) +
      knock(110.22, 0.21) +
      knock(111.05, 1) +
      knock(111.41, -0.64);
    const b = Math.sin(4.39 * (t - 106.15)) * S(106, 106.7, t) * S(111.07, 110.72, t);
    const r = S(111.4, 112.3, t),
      j = (k) => noise(5.5 * t, k) * (0.45 + r * 2.7) + noise(t * 24, k + 19) * (0.084 + r * 0.54);
    const p = V(x + j(34) * 0.006, y + 0.014 * b - 0.026 * a, z + 0.015 * a + j(35) * 0.005).add(pivot);
    const q = rot(Y, -yaw - j(32) - a * 2.3)
      .multiply(rot(X, pitch + 4.4 * a + j(38) - 0.65 * b))
      .multiply(rot(Z, roll + j(41) + a * 4.4));
    return { p, q, e };
  }
  const knot = V(0, -0.135, -0.18);
  function block(t) {
    const h = Math.max(0, t - split),
      loose = Math.max(0, h - 0.425);
    const b = 0.006 * S(109.68, 109.96, t) + 0.012 * S(110.17, 110.31, t) + 0.022 * S(110.72, 111.05, t);
    // Initial shear. Rotate about the lower half of the lip, then spin free.
    const q = rot(X, 29 * b + 37 * h + 156 * loose)
      .multiply(rot(Z, 11 * h + 118 * loose))
      .multiply(rot(Y, -58 * loose));
    const p = V(-0.09 * h - 1.59 * loose, -b - 0.218 * h - 4.58 * h * h, 0.31 * b + 0.37 * h + 0.11 * loose)
      .add(pivot)
      .add(knot)
      .sub(knot.clone().applyQuaternion(q));
    return { p, q };
  }
  // Wrist path relative to the lens before contact. After the catch the
  // elbow is solved from the two endpoints, not keyed in screen space.
  const approach = [
    curve([
      [105.1, 0.36, -0.37, 0.23, 54, 10, 0.39],
      [105.28, 0.29, -0.096, 0.38, 23, 16, 0.22],
      [105.48, 0.24, 0.046, 0.54, 8, 7, 0.056],
      [105.72, 0.207, 0.04, 0.48, 5, 0, 0.15],
    ]),
    curve([
      [105.1, 0.21, -0.19, 0.33, 33, -8, 0.66],
      [105.48, 0.45, -0.275, 0.29, 39, 26, 0.42],
      [105.74, 0.328, -0.184, 0.26, 47, 19, 0.24],
      [105.91, 0.191, 0.08, 0.391, 13, 6, 0.06],
      [106.04, 0.21, 0.03, 0.48, 5, 0, 0.13],
    ]),
  ];
  const slip = [
    curve([
      [111.3, 0.19, 0.04, 0.4, 7, 13, 0.28],
      [111.56, 0.19, 0.049, 0.46, 13, 6, 0.09],
      [111.76, 0.233, 0.072, 0.448, 32, 18, 0.047],
      [111.98, 0.424, -0.09, 0.314, 58, 22, 0.31],
      [112.33, 0.32, -0.23, 0.29, 76, -16, 0.14],
      [112.61, 0.39, -0.44, 0.27, 44, 12, 0.21],
    ]),
    curve([
      [111.4, 0.225, 0.02, 0.43, 6, 6, 0.26],
      [111.73, 0.207, 0.06, 0.5, 20, 7, 0.08],
      [111.95, 0.145, 0.116, 0.488, 8, -4, 0.06],
      [112.25, 0.25, 0.081, 0.423, 18, 17, 0.14],
      [112.48, 0.356, -0.13, 0.37, 46, 21, 0.11],
      [112.62, 0.45, -0.34, 0.2, 72, 8, 0.35],
    ]),
  ];
  const ledge = cornice(R, pivot);
  let last, rig;
  function hands(t) {
    if (last === t) return rig;
    last = t;
    rig = {};
    const c = eye(t),
      moving = block(t);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1,
        catchT = i ? 106.04 : 105.72,
        loose = i ? 111.447 : 111.317;
      const into = S(catchT - (i ? 0.214 : 0.286), catchT, t),
        out = S(loose, loose + 0.182, t);
      const pressure = S(catchT - 0.036, catchT + 0.094, t) * (1 - S(loose - 0.046, loose + 0.112, t));
      const [x, y, d, bank, tilt, f] = (t < 109 ? approach : slip)[i](t);
      const freq = noise(t * 15, i + 133),
        strain = 0.35 + 0.44 * S(109.58, 110.86, t);
      const flying = V(x * s, y, -d)
        .applyQuaternion(c.q)
        .add(c.p);
      const basis = rot(Z, -90).multiply(rot(X, i ? 180 : 0));
      const reach = c.q
        .clone()
        .multiply(rot(Y, -s * tilt))
        .multiply(rot(Z, -s * bank))
        .multiply(rot(X, -49))
        .multiply(basis);
      const perch = ledge.grip[i].clone();
      const arc = Math.sin(into * Math.PI);
      perch.y += arc * 0.122 + pressure * 0.0019 * strain * freq;
      perch.z += arc * 0.047 + 0.005 * S(loose - 0.065, loose, t) + 0.002 * pressure * noise(t * 6, i + 184);
      const wrist = flying.lerp(perch.applyQuaternion(moving.q).add(moving.p), into * (1 - out));
      const closed = moving.q
        .clone()
        .multiply(rot(Y, s * (6 + 1.43 * freq * strain)))
        .multiply(rot(X, -22 + 3 * pressure + freq * strain * 1.1))
        .multiply(rot(Z, s * (i ? -5 : 4)))
        .multiply(basis);
      const palm = reach.slerp(closed, into * (1 - out));
      const bend = [0.62, 0.89, 0.967, 0.99, 1].map((k, j) => {
        const load =
          S(catchT - 0.04 + 0.012 * j, catchT + 0.06 + 0.017 * j, t) *
          (1 - S(loose - 0.086 + 0.016 * j, loose + 0.076 + 0.008 * j, t));
        const clamp = load * (1 + strain * (noise(t * 8, j + 50) * 0.045 + 0.02 * freq));
        const free = k * (f + (1 - f) * 0.028 * j);
        return (j ? [0.89, 0.81, 0.54] : [1.07, 0.98, 0.85]).map((v) => free + (k * v - free) * clamp);
      });
      // Fixed shoulder width, with a drifting chest independent of the gaze.
      const shoulder = c.p
        .clone()
        .add(
          V(0.19 * s, -0.202, 0.034).lerp(
            V(s * 0.188, -0.196, 0.036).applyQuaternion(c.q),
            1 - into * (1 - out)
          )
        );
      const axis = wrist.clone().sub(shoulder),
        len = axis.length();
      axis.normalize();
      const pole = V(1.05 * s, -1, 0.34).applyQuaternion(c.q);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const a = 0.335,
        b = 0.315,
        along = Math.min(a, (len * len + a * a - b * b) / (2 * len));
      const elbow = shoulder
        .clone()
        .addScaledVector(axis, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      Object.assign(rig, {
        ['wrist' + i]: wrist,
        ['elbow' + i]: elbow,
        ['shoulder' + i]: shoulder,
        ['palm' + i]: palm,
        ['bend' + i]: bend,
        ['spread' + i]: 0.14 + 0.72 * (1 - pressure) * (1 - f),
      });
    }
    return rig;
  }
  return {
    eye,
    flight,
    hands,
    block,
    update: (t) => ledge.update(t, t >= CONTACT_CUT && t < BLACK ? block(t) : null),
  };
}
