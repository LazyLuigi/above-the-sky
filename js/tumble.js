// Motor-driven tumble. The film route acts as a moving guide, not a row of
// glove transforms. All masses, joint limits and reaction forces are in world
// metres. Pre-integrate once so seeks and non-monotone shutter samples agree.
import { curve, smoothStep as smooth, clampValue as sat } from './summit.js';
export const CLUMP_TIME = 99.22;
const start = 95.4,
  stop = 105.6,
  hz = 240,
  dt = 1 / hz,
  rad = Math.PI / 180;
// Each bank is a moving, compliant snow front, specified at closest approach.
// Time, time radius, signed offset on the optical axis, local normal, speed.
const fronts = [
  [95.99, 0.23, 0.337, -0.29, 0.29, 1, 1.42],
  [96.55, 0.26, 0.218, 0.36, -0.14, 1, 1.91],
  [97.94, 0.27, 0.325, 0.28, 0.14, 1, 1.32],
  [98.6, 0.19, 0.231, -0.32, -0.12, 1, 1.76],
  [102.16, 0.295, 0.259, -0.13, 0.19, 1, 2.52],
  [103.27, 0.2, 0.228, 0.3, 0.28, 1, 1.81],
  [103.87, 0.245, 0.35, 0.32, -0.15, 1, 1.36],
  [104.63, 0.285, 0.201, -0.25, -0.13, 1, 1.73],
  [105.4, 0.244, 0.191, 0.3, 0.02, 1, 1.62],
];
// Side-specific motor commands relative to the shoulder line. Each entry
// targets reach, height, distance, wrist turn, pitch, cuff roll and grasp.
// A positive horizontal target is outward on either side.
const intent = [
  [
    [95.39, 0.38, -0.16, 0.34, 28, 12, 9, 0.48],
    [95.64, 0.35, 0.072, 0.44, -5, 26, 34, 0.1],
    [95.9, 0.15, -0.084, 0.553, 26, 44, 4, 0.02],
    [96.07, 0.197, -0.14, 0.42, 38, 47, -10, 0.41],
    [96.27, 0.32, -0.09, 0.24, 66, 2, -33, 0.6],
    [96.45, -0.03, 0.024, 0.24, 74, 8, -54, 0.34],
    [96.77, 0.04, 0.16, 0.28, 118, 22, -63, 0.7],
    [97.3, 0.27, -0.16, 0.29, 53, 13, 39, 0.63],
    [97.63, 0.36, -0.2, 0.32, 13, 33, 49, 0.33],
    [97.95, 0.286, 0.105, 0.341, 32, 14, -28, 0.075],
    [98.2, 0.29, -0.06, 0.28, 68, 22, -49, 0.54],
    [98.43, -0.028, 0.072, 0.23, 77, 2, -65, 0.39],
    [98.72, 0.085, 0.003, 0.218, 54, 10, -21, 0.64],
    [98.95, 0.304, -0.18, 0.349, 2, 43, 9, 0.19],
    [99.2, 0.19, -0.085, 0.5, 11, 26, 8, 0.018],
    [99.45, 0.14, 0.123, 0.451, 28, 39, 12, 0.19],
    [99.79, 0.335, 0.04, 0.4, 12, 22, 44, 0.45],
    [100.06, 0.375, -0.197, 0.31, -44, 59, 25, 0.32],
    [100.31, 0.16, -0.149, 0.452, 46, 15, 37, 0.02],
    [100.55, 0.018, 0.037, 0.496, 63, 38, 16, 0.21],
    [100.78, 0.197, 0.16, 0.396, 24, 27, -25, 0.56],
    [101.08, 0.378, 0.02, 0.359, -13, 51, -37, 0.14],
    [101.4, 0.309, -0.159, 0.27, 48, 13, -66, 0.47],
    [101.68, 0.112, -0.083, 0.409, 36, 19, -18, 0.21],
    [102.07, 0.137, 0.018, 0.522, 29, 53, -7, 0.025],
    [102.26, 0.034, -0.01, 0.248, 62, 18, -28, 0.47],
    [102.63, 0.211, 0.12, 0.258, 65, 21, -42, 0.81],
    [103.2, 0.191, -0.038, 0.226, 30, 27, -66, 0.49],
    [103.54, 0.198, 0.064, 0.274, 47, 14, -35, 0.27],
    [103.92, 0.291, -0.166, 0.366, 24, 42, -8, 0.14],
    [104.22, 0.275, 0.023, 0.36, 35, 34, -38, 0.33],
    [104.5, 0.01, 0.067, 0.219, 86, 8, -64, 0.43],
    [104.8, 0.048, 0.025, 0.184, 102, 12, -71, 0.78],
    [105.16, 0.154, -0.118, 0.278, 54, 43, -42, 0.55],
    [105.58, 0.034, 0.006, 0.234, 58, 27, -35, 0.77],
  ],
  [
    [95.39, 0.183, -0.033, 0.46, 24, 47, 18, 0.48],
    [95.73, 0.377, -0.115, 0.318, -2, 14, 43, 0.62],
    [95.96, 0.205, 0.048, 0.312, 55, 26, 18, 0.39],
    [96.19, 0.114, 0.064, 0.272, 59, 6, -23, 0.36],
    [96.42, 0.057, -0.111, 0.189, 59, 10, -52, 0.34],
    [96.69, 0.105, -0.134, 0.222, 34, 11, -42, 0.68],
    [97.24, 0.267, 0.16, 0.374, 58, 20, -7, 0.39],
    [97.66, 0.25, -0.048, 0.418, 15, 24, 2, 0.17],
    [97.875, 0.139, -0.047, 0.541, 26, 46, 13, 0.065],
    [98.058, 0.14, -0.098, 0.39, 33, 33, -7, 0.49],
    [98.32, 0.293, -0.124, 0.277, 47, 8, -39, 0.42],
    [98.565, 0.063, -0.123, 0.204, 56, 4, -66, 0.7],
    [98.9, 0.136, 0.04, 0.349, 32, 17, -4, 0.12],
    [99.18, 0.287, 0.166, 0.428, 12, 28, 5, 0.05],
    [99.42, 0.412, 0.012, 0.387, -29, 59, -14, 0.47],
    [99.72, 0.33, -0.184, 0.27, -7, 18, 16, 0.38],
    [100.02, 0.108, -0.071, 0.446, 40, 22, 8, 0.08],
    [100.27, 0.027, 0.038, 0.484, 49, 41, -11, 0.24],
    [100.54, 0.253, 0.149, 0.395, 9, 38, 26, 0.42],
    [100.78, 0.385, -0.066, 0.294, -35, 53, 28, 0.2],
    [101.08, 0.22, -0.142, 0.426, 28, 16, 2, 0.02],
    [101.34, 0.056, 0.073, 0.381, 47, 22, -48, 0.42],
    [101.69, 0.23, 0.04, 0.325, 32, 14, -9, 0.19],
    [101.98, 0.239, -0.064, 0.49, 20, 45, 11, 0.015],
    [102.11, 0.144, -0.055, 0.518, 27, 51, 7, 0.065],
    [102.33, 0.115, -0.096, 0.222, 49, 16, -56, 0.68],
    [102.87, 0.298, -0.023, 0.318, 4, 50, -19, 0.72],
    [103.2, 0.011, 0.085, 0.253, 96, 12, -35, 0.45],
    [103.43, 0.178, -0.038, 0.43, 19, 43, 10, 0.12],
    [103.59, 0.138, -0.012, 0.536, 22, 47, 3, 0.04],
    [103.79, 0.116, -0.04, 0.536, 33, 44, 2, 0.05],
    [103.99, 0.206, 0.103, 0.371, 46, 27, 6, 0.22],
    [104.26, 0.319, -0.013, 0.32, 18, 56, -48, 0.44],
    [104.58, 0.006, -0.119, 0.235, 76, 15, -26, 0.69],
    [105.05, 0.216, -0.02, 0.355, 46, 34, -10, 0.24],
    [105.39, 0.093, -0.035, 0.312, 38, 41, -27, 0.5],
    [105.61, 0.12, -0.15, 0.223, 62, 27, -21, 0.8],
  ],
].map((a) => curve(a));
const pads = [
  [15853, 6369, 3001],
  [1470, 1560, 1505],
  [19682, 1335, 10782],
  [4265, 4285, 4335],
  [3261, 7485, 3262],
];
export function makeTumble(R, guide, grip) {
  const { THREE: T } = R.O;
  const V = (...a) => new T.Vector3(...a),
    Q = () => new T.Quaternion(),
    X = V(1, 0, 0),
    Y = V(0, 1, 0),
    Z = V(0, 0, 1);
  const rotate = (axis, a) => Q().setFromAxisAngle(axis, a * rad);
  const vec = (q, x, y, z) => V(x, y, z).applyQuaternion(q);
  const mix = (a, b, f) => a.clone().lerp(b, f);
  const { curl, mesh } = R.fallRig,
    W = V(0.006, 0.003, -0.002);
  const probes = pads.map((ids) => ids.map((k) => V().fromBufferAttribute(mesh.attributes.position, k)));
  const scratch = Array.from({ length: 16 }, () => new T.Matrix4());
  const frames = [],
    nodes = [],
    links = [],
    clouds = [],
    surfaceHits = [];
  const fly = (t) => smooth(98.67, 99.63, t) * (1 - smooth(100.78, 101.95, t));
  const weight = (t) => smooth(95.446, 95.764, t);
  const pose0 = guide(start);
  const local = (cam, x, y, z) => vec(cam.q, x, y, z).add(cam.p);
  function point(name, m, r, x, y, z) {
    const p = local(pose0, x, y, z);
    const node = {
      name,
      m,
      r,
      p,
      old: p.clone(),
      v: V(2, -2.14, 1),
      inv: 1 / m,
      force: V(),
      home: V(x, y, z),
      target: p.clone(),
    };
    nodes.push(node);
    return node;
  }
  function link(a, b, d = a.p.distanceTo(b.p), soft = 0) {
    links.push({ a, b, d, c: soft * hz * hz, lambda: 0 });
  }
  const head = point('head', 5, 0.113, 0, 0, 0);
  const limbs = [1, -1].map((s, i) => {
    const shoulder = point('shoulder' + i, 12, 0.104, 0.192 * s, -0.218, 0.09);
    const hip = point('hip' + i, 9.5, 0.126, 0.153 * s, -0.721, 0.169);
    const knee = point('knee' + i, 5.7, 0.089, 0.22 * s, -1.054, -0.113);
    const ankle = point('boot' + i, 3.8, 0.081, 0.235 * s, -1.389, 0.184);
    const elbow = point('elbow' + i, 2.4, 0.059, 0.399 * s, -0.39, -0.1);
    const hand = point('wrist' + i, 1.6, 0.049, 0.245 * s, -0.08, -0.363);
    link(shoulder, hip);
    link(hip, knee, 0.446);
    link(knee, ankle, 0.447);
    link(shoulder, elbow, 0.335);
    link(elbow, hand, 0.355);
    link(head, shoulder, 0.307, 1.8e-6);
    return {
      s,
      i,
      shoulder,
      hip,
      knee,
      ankle,
      elbow,
      hand,
      load: 0,
      compression: [0, 0, 0, 0, 0],
      pitch: 0,
      lastBurst: -1,
    };
  });
  const [right, left] = limbs;
  // Seed all thirteen particles with the previous solver's state. The motion
  // guide turns over the next third of a second as the last contact gives way.
  const last = grip.body.sample(start - dt),
    next = grip.body.sample(start);
  for (const n of nodes) {
    n.p.copy(grip.world(next[n.name], start));
    n.old.copy(grip.world(last[n.name], start - dt));
    n.v.subVectors(n.p, n.old).multiplyScalar(hz);
  }
  link(right.shoulder, left.shoulder);
  link(right.hip, left.hip);
  link(right.shoulder, left.hip);
  link(left.shoulder, right.hip);
  // A compliant backstop limits how far the helmet can fold towards the belt.
  for (const l of limbs) link(head, l.hip, 0.75, 1.5e-5);
  for (const [t, r, d, x, y, z, v] of fronts) {
    const g = guide(t);
    clouds.push({ t, r, v, n: vec(g.q, x, y, z).normalize(), p: local(g, 0, 0, -d) });
  }
  function aim(n, target, k, c, max, partner = null) {
    const vel = target.clone().sub(n.target).multiplyScalar(hz);
    const f = target.clone().sub(n.p).multiplyScalar(k).addScaledVector(vel.sub(n.v), c).clampLength(0, max);
    n.force.add(f);
    if (partner) partner.force.sub(f);
    n.target.copy(target);
  }
  function applyContact(n, normal, depth, speed, stiff, damp, cap) {
    if (depth <= 0) return 0;
    const f = sat(stiff * depth + damp * Math.max(0, speed - n.v.dot(normal)), 0, cap);
    n.force.addScaledVector(normal, f);
    return f;
  }
  const shift = V();
  function constrain() {
    for (const e of links) {
      shift.subVectors(e.b.p, e.a.p);
      const r = Math.max(0.0001, shift.length());
      const dl = (e.d - r - e.c * e.lambda) / (e.a.inv + e.b.inv + e.c);
      e.lambda += dl;
      e.a.p.addScaledVector(shift, (-dl * e.a.inv) / r);
      e.b.p.addScaledVector(shift, (dl * e.b.inv) / r);
    }
    for (const [a, b, min] of exclusions) {
      shift.subVectors(b.p, a.p);
      const len = shift.length();
      if (len < min && len > 1e-6) {
        const w = (min - len) / (len * (a.inv + b.inv));
        a.p.addScaledVector(shift, -w * a.inv);
        b.p.addScaledVector(shift, w * b.inv);
      }
    }
  }
  const exclusions = [
    [right.hand, left.hand, 0.153],
    [right.elbow, left.elbow, 0.29],
  ];
  for (const l of limbs)
    exclusions.push([head, l.hand, 0.193], [head, l.elbow, 0.208], [l.hand, l.shoulder, 0.165]);
  const d = V(),
    M = new T.Matrix4();
  function goal(g, l, t) {
    const { s, i, elbow, hand, shoulder } = l;
    const [x, y, z, angle, bend, twist, f] = intent[i](t);
    const target = local(g, s * x, y, -z);
    const axis = target.clone().sub(shoulder.p);
    const len = sat(axis.length(), 0.159, 0.684);
    axis.normalize();
    const pole = vec(g.q, 0.94 * s, -0.81, 0.12);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (0.335 ** 2 - 0.355 ** 2 + len * len) / (2 * len);
    const midway = shoulder.p
      .clone()
      .addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, 0.335 ** 2 - along ** 2)));
    aim(hand, target, 1740, 78, 352, shoulder);
    aim(elbow, midway, 1100, 42, 236, shoulder);
    // Anatomical left/right mirroring happens in the mesh, not in the solver.
    const orient = g.q
      .clone()
      .multiply(rotate(Z, angle * s))
      .multiply(rotate(X, -bend + l.pitch))
      .multiply(rotate(Z, -90))
      .multiply(rotate(X, s * twist + (s < 0 ? 180 : 0)));
    const amounts = l.compression.map((c, j) => {
      const delayed = intent[i](t - 0.007 * j)[6];
      const effort = sat(0.29 * f + 0.71 * delayed + 0.58 * c);
      return [0.72, 1.05, 1.09].map((gain, k) =>
        sat(effort * [0.64, 0.98, 0.98, 1.04, 1.13][j] * gain + 0.021 * Math.sin(t * 19 + j + k), 0, 0.92)
      );
    });
    const spread = 0.36 + 1.12 * (1 - f);
    curl(amounts, scratch, spread);
    l.q = orient;
    l.amounts = amounts;
    l.spread = spread;
    l.tips = probes.map((points, j) => {
      const p = points[0]
        .clone()
        .applyMatrix4(scratch[3 * j + 3])
        .sub(W);
      p.z *= s;
      return p.applyQuaternion(orient).add(hand.p);
    });
  }
  const rows = Math.round((stop - start) * hz);
  for (let j = 0; j <= rows; j++) {
    const t = start + j * dt,
      g = guide(t),
      air = fly(t);
    const ground = R.smoothedGroundHeight(g.p.x, g.p.z);
    const surface = V(g.p.x, ground, g.p.z);
    const normal = V(
      ground - R.smoothedGroundHeight(g.p.x + 0.25, g.p.z),
      0.25,
      ground - R.smoothedGroundHeight(g.p.x, g.p.z + 0.25)
    ).normalize();
    const planes = [];
    if (t >= 95.66 && t < 104.68 && surface.distanceTo(g.p) < 2.7)
      planes.push({ origin: surface, n: normal, v: 0, hard: 1 });
    for (const c of clouds) {
      const u = t - c.t;
      if (Math.abs(u) >= c.r) continue;
      // A bank sweeps in and breaks apart. The contact is relative to that moving face.
      const reach = Math.abs(u / c.r);
      const travel = c.v * c.r;
      const origin = c.p
        .clone()
        .addScaledVector(c.n, -0.77 * reach * reach - travel * Math.max(0, reach - 0.35));
      // Discard a front once the body has passed completely through it.
      const clearance = g.p.clone().sub(origin).dot(c.n);
      if (clearance < 0.12) origin.addScaledVector(c.n, clearance - 0.12);
      planes.push({
        origin,
        n: c.n,
        v: (-1.54 * u) / (c.r * c.r) - Math.sign(u) * c.v * (reach > 0.35 ? 1 : 0),
        hard: 0.68,
      });
    }
    for (const n of nodes) n.force.set(0, -9.81 * n.m, 0);
    for (const l of limbs) {
      const { s, hip, knee, ankle, shoulder } = l;
      for (const n of [hip, shoulder]) {
        const h = n.home;
        aim(n, local(g, h.x, h.y, h.z), n.m * 505, n.m * 27, n.m * 110);
      }
      const kick = Math.sin(t * 9 + s * 1.1) * (0.13 + 0.09 * air);
      aim(knee, local(g, s * 0.205, -1.06 + kick * 0.46, -0.086 + kick), 1630, 110, 424, hip);
      aim(ankle, local(g, s * (0.26 + kick * 0.45), -1.37, 0.19 - kick), 828, 61, 243, knee);
      goal(g, l, t);
    }
    // The neck follows the moving shoulders, leaving the skull free to recoil.
    const sh = mix(right.shoulder.p, left.shoulder.p, 0.5);
    const gaze = sh.add(vec(g.q, 0, 0.219, -0.085));
    aim(head, gaze, 1980, 116, 458);
    for (const l of limbs) {
      // A fist-sized crust fragment clips the left cuff. Feed the impulse
      // through the forearm for a few solver steps, then let its drive recover.
      const u = (t - CLUMP_TIME) / 0.073;
      if (l.i === 1 && u > 0 && u < 1) {
        const tap = vec(g.q, -0.34, -0.88, 0.41).multiplyScalar(Math.sin(Math.PI * u) * 122);
        l.hand.force.add(tap);
        l.elbow.force.addScaledVector(tap, 0.17);
      }
      const forces = [0, 0, 0, 0, 0];
      let sum = 0;
      for (const p of planes) {
        const { n, origin, v, hard } = p;
        const depth = (q) => d.subVectors(origin, q).dot(n);
        for (let k = 0; k < 5; k++) {
          const tip = l.tips[k],
            overlap = depth(tip) + 0.012;
          const push = applyContact(l.hand, n, overlap, v, hard * 932, 8, Math.min(96, 472 - sum));
          sum += push;
          forces[k] += push;
          if (push > 18 && t - l.lastBurst > 0.08) {
            surfaceHits.push({ t, p: tip.clone(), n: n.clone(), hand: l.i, load: push });
            l.lastBurst = t;
          }
        }
        sum += applyContact(l.hand, n, depth(l.hand.p) + 0.052, v, hard * 3820, 31, Math.min(185, 600 - sum));
      }
      for (let k = 0; k < 5; k++) {
        const demand = sat(forces[k] / 83);
        l.compression[k] +=
          (demand - l.compression[k]) * (1 - Math.exp(-dt / (demand > l.compression[k] ? 0.013 : 0.083)));
      }
      l.pitch += (sat(sum / 380) * 24 - l.pitch) * (1 - Math.exp(-dt / 0.041));
      l.load = sum;
    }
    for (const n of nodes) {
      if (!n.name.startsWith('wrist')) {
        for (const { n: axis, origin, v, hard } of planes) {
          const penetration = d.subVectors(origin, n.p).dot(axis) + n.r;
          applyContact(n, axis, penetration, v, hard * 490 * n.m, 13 * n.m, 63 * n.m);
        }
      }
      n.old.copy(n.p);
      n.v.addScaledVector(n.force, n.inv * dt);
      n.p.addScaledVector(n.v, dt);
    }
    for (const k of links) k.lambda = 0;
    for (let it = 0; it < 9; it++) constrain();
    for (const n of nodes) n.v.subVectors(n.p, n.old).multiplyScalar(hz);
    // Derive helmet orientation from the shoulder girdle. A damped gaze keeps
    // horizon features legible without cancelling the inertial roll.
    const collar = mix(right.shoulder.p, left.shoulder.p, 0.5);
    const r = right.shoulder.p.clone().sub(left.shoulder.p).normalize();
    const up = collar
      .clone()
      .sub(mix(right.hip.p, left.hip.p, 0.5))
      .normalize();
    const back = V().crossVectors(r, up).normalize();
    const orientation = Q().setFromRotationMatrix(
      M.makeBasis(r, V().crossVectors(back, r).normalize(), back)
    );
    const neck = head.p.clone().sub(collar).applyQuaternion(g.q.clone().invert());
    const q = g.q
      .clone()
      .slerp(orientation, 0.58)
      .multiply(rotate(X, 9.1 + sat((neck.z + 0.085) * -192, -10, 10)))
      .multiply(rotate(Y, sat(neck.x * 132, -10, 10)));
    // Turn into the oncoming slope to show the last brace.
    const glance = smooth(101.82, 102.145, t) * (1 - smooth(102.26, 102.51, t));
    if (glance > 0) {
      const n = V().crossVectors(vec(q, 0, 0, -1), normal.clone().negate());
      if (n.lengthSq() > 0.04) q.premultiply(rotate(n.normalize(), glance * 15));
    }
    const rec = { q, eye: head.p.clone(), R: right.load, L: left.load, tips: [...right.tips, ...left.tips] };
    for (const n of nodes) rec[n.name] = n.p.clone();
    for (const l of limbs) {
      rec['palm' + l.i] = l.q;
      rec['bend' + l.i] = l.amounts;
      rec['spread' + l.i] = l.spread;
    }
    frames.push(rec);
  }
  function sample(t) {
    const n = sat((t - start) * hz, 0, rows - 0.000001),
      k = Math.floor(n),
      f = n - k,
      a = frames[k],
      b = frames[k + 1];
    const p = {
      q: a.q.clone().slerp(b.q, f),
      eye: mix(a.eye, b.eye, f),
      tips: a.tips.map((tip, i) => mix(tip, b.tips[i], f)),
    };
    for (const node of nodes) p[node.name] = mix(a[node.name], b[node.name], f);
    for (const key of ['R', 'L', 'spread0', 'spread1']) p[key] = a[key] + (b[key] - a[key]) * f;
    for (const i of [0, 1]) {
      p['palm' + i] = a['palm' + i].clone().slerp(b['palm' + i], f);
      p['bend' + i] = a['bend' + i].map((row, j) => row.map((v, k) => v + (b['bend' + i][j][k] - v) * f));
    }
    return p;
  }
  return { sample, weight, surfaceHits };
}
