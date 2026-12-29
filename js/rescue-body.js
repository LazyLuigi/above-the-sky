// Active ragdoll on a moving slope. Right-handed slope coordinates, SI units.
// +X right, +Y out of the slope, +Z down the fall line. Gravity is transformed
// into the accelerating snow frame. All pose tracks are baked once at load.
export const HZ = 240,
  START = 93.84,
  END = 96.14;
export const catches = [
  // onset of extension, intended palm strike, side, lateral offset, travel before tear, grip limit (N)
  [93.81, 94.12, 1, 0.014, 0.228, 282],
  [94.1, 94.47, -1, -0.037, 0.244, 425],
  [94.48, 94.79, 1, -0.052, 0.206, 315],
  [94.86, 95.15, -1, 0.036, 0.395, 327],
];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a, b, t) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const dt = 1 / HZ,
  baseT = 94.12;
export const drift = (t) => 0.05 * (t - baseT) + 0.5 * 0.55 * (t - baseT) ** 2;
export function solveBody(T, shape, showGrip = true) {
  const V = (...xyz) => new T.Vector3(...xyz);
  const nodes = {},
    bars = [],
    records = [],
    events = [],
    sides = [1, -1];
  function node(id, mass, x, y, z, r, vy = -0.65) {
    const p = V(x, y, z);
    return (nodes[id] = { id, mass, inv: 1 / mass, p, old: p.clone(), v: V(0.115, vy, 0.69), f: V(), r });
  }
  function bar(a, b, d = a.p.distanceTo(b.p), soft = 0) {
    bars.push({ a, b, d, soft: soft / (dt * dt), l: 0 });
  }
  const head = node('head', 5, 0, 0.92, -0.175, 0.124, -0.94);
  const arms = sides.map((s, i) => {
    const root = node('shoulder' + i, 12, s * 0.192, 0.753 + s * 0.034, 0.04, 0.182, -0.83);
    const hip = node('hip' + i, 9.5, s * 0.153, 0.422, 0.424, 0.134, -0.4);
    const knee = node('knee' + i, 5.7, s * 0.172, 0.13, 0.756, 0.103, -0.24);
    const foot = node('boot' + i, 3.8, s * 0.22, 0.25, 1.173, 0.09);
    const elbow = node('elbow' + i, 2.4, s * 0.453, 0.555, 0.108, 0.073);
    const wrist = node('wrist' + i, 1.6, s * 0.382, 0.44, -0.22, 0.06, -1.7);
    bar(root, hip, 0.51);
    bar(hip, knee, 0.446);
    bar(knee, foot, 0.447);
    bar(root, elbow, 0.335);
    bar(elbow, wrist, 0.355);
    bar(head, root, 0.315, 0.000002);
    return {
      s,
      i,
      root,
      hip,
      knee,
      foot,
      elbow,
      wrist,
      plan: catches.filter((a) => a[2] === s),
      cycle: -1,
      active: null,
      load: 0,
    };
  });
  const [R, L] = arms;
  bar(R.root, L.root, 0.384);
  bar(R.hip, L.hip, 0.306);
  bar(R.root, L.hip, 0.615);
  bar(L.root, R.hip, 0.615);
  bar(R.knee, L.knee, 0.34, 0.00028);
  const parts = Object.values(nodes),
    mass = parts.reduce((m, p) => m + p.mass, 0);
  // Paired internal muscle forces keep momentum in the body. Joints use
  // unilateral ground contact and compliant distance constraints below.
  function drive(a, b, x, y, z, k, c, limit) {
    const f = V(x, y, z)
      .sub(a.p)
      .add(b.p)
      .multiplyScalar(k)
      .addScaledVector(a.v, -c)
      .addScaledVector(b.v, c)
      .clampLength(0, limit);
    a.f.add(f);
    b.f.sub(f);
  }
  function prepare(h, t) {
    const { wrist: w, elbow: e, root: r, hip, knee, foot, s, plan } = h;
    // Anti-flail drives and a soft neck. The head retains momentum on impact.
    drive(head, r, -s * 0.192, 0.139, -0.207, 970, 48, 175);
    drive(knee, hip, s * 0.038, -0.038, 0.435, 510, 37, 120);
    drive(foot, knee, s * 0.028, 0.085 + 0.078 * Math.sin(t * 12 + s * 2), 0.422, 316, 24, 76);
    drive(e, r, s * 0.194, -0.127, -0.101, 970, 27, 135);
    const cycle = t < plan[1][0] ? 0 : 1;
    if (cycle !== h.cycle) {
      h.cycle = cycle;
      h.active = null;
      h.used = false;
    }
    const [reach, beat, side, dx, travel, limit] = plan[cycle],
      a = t - beat;
    const fi = cycle * 2 + h.i;
    let ev = h.active;
    if (!h.used && a > -0.016 && w.p.y <= shape(w.p.x, w.p.z) + 0.094 && w.v.y < 0.3) {
      ev =
        h.active =
        events[fi] =
          { side: s, time: t, anchor: w.p.clone(), limit, travel, forceMax: 0, impulse: 0 };
      h.used = true;
    }
    const step = ramp(reach, beat - 0.018, t);
    // Lower the wrist sharply only at the end of the throw. After failure it
    // folds back outside the chest and the next arm takes the load.
    const flight = ramp(reach, beat - 0.075, t);
    const after = ev ? t - ev.time : 0;
    const released = ev?.release != null;
    const ease = released ? ramp(ev.release - 0.005, ev.release + 0.098, t) : 0;
    let x = s * 0.175 + (dx - s * 0.175) * flight;
    let y = -0.086 + 0.115 * Math.sin(Math.PI * step) - 0.4 * ramp(beat - 0.18, beat - 0.004, t);
    let z = -0.106 - (fi === 3 ? 0.343 : 0.382) * flight;
    if (ev) {
      const u = ramp(0, 0.29, after);
      x += s * 0.064 * u;
      y = -0.435 - 0.125 * u;
      z = -0.417 - 0.089 * u;
      x += (s * 0.202 - x) * ease;
      y += (0.017 - y) * ease;
      z += (-0.097 - z) * ease;
    }
    drive(
      w,
      r,
      x,
      y,
      z,
      ev && !released ? 1420 : 1540,
      ev && !released ? 47 : 66,
      ev && !released ? 364 : 291
    );
    h.load = 0;
    if (!ev || released) return;
    const timeIn = after;
    const slide = Math.hypot(w.p.x - ev.anchor.x, w.p.z - ev.anchor.z);
    // Capped shear spring. As the fingers plough a furrow the anchor yields.
    // Detach on accumulated travel or on an overextended arm, with a timed
    // voluntary release only as a guard for the next reach.
    if (
      ((slide > travel || w.p.distanceTo(r.p) > 0.675) && timeIn > (fi === 1 ? 0.215 : 0.148)) ||
      timeIn > (fi === 3 ? 0.382 : 0.315)
    ) {
      ev.release = t;
      ev.distance = slide;
      ev.reason = slide > travel ? 'shear' : w.p.distanceTo(r.p) > 0.675 ? 'reach' : 'withdraw';
      return;
    }
    const reaction = V(ev.anchor.x - w.p.x, 0, ev.anchor.z - w.p.z).multiplyScalar(5450);
    reaction.x -= w.v.x * 42;
    reaction.z -= w.v.z * 42;
    // One catch bites into compact crust. Store strain briefly, then shear.
    if (fi === 1) reaction.multiplyScalar(1 + 0.43 * (1 - ramp(0.08, 0.18, timeIn)));
    reaction.clampLength(0, limit * (1 - 0.64 * ramp(travel * 0.3, travel, slide)));
    if (showGrip) w.f.add(reaction);
    h.load = showGrip ? reaction.length() : 0;
    ev.forceMax = Math.max(ev.forceMax, h.load);
    ev.impulse += h.load * dt;
  }
  const delta = V();
  for (let frame = 0; frame <= Math.round((END - START) * HZ); frame++) {
    const t = START + frame * dt;
    for (const a of parts) {
      const speed = a.v.length();
      a.f
        .set(0, -7.04, 6.83 - 0.55)
        .addScaledVector(a.v, -0.55 * speed)
        .multiplyScalar(a.mass);
    }
    for (const h of arms) prepare(h, t);
    for (const a of parts) {
      a.old.copy(a.p);
      a.v.addScaledVector(a.f, dt * a.inv);
      a.p.addScaledVector(a.v, dt);
    }
    for (const bar of bars) bar.l = 0;
    for (let iter = 0; iter < 10; iter++) {
      for (const link of bars) {
        const { a, b, d, soft } = link;
        delta.subVectors(b.p, a.p);
        const len = Math.max(1e-7, delta.length());
        const dl = (d - len - soft * link.l) / (a.inv + b.inv + soft);
        link.l += dl;
        a.p.addScaledVector(delta, (-dl * a.inv) / len);
        b.p.addScaledVector(delta, (dl * b.inv) / len);
      }
      for (const a of parts) {
        const ground = a.r + shape(a.p.x, a.p.z);
        if (a.p.y < ground) a.p.y = ground;
      }
    }
    let vz = 0;
    for (const a of parts) {
      const vy = a.v.y;
      a.v.subVectors(a.p, a.old).multiplyScalar(HZ);
      if (a.p.y - a.r - shape(a.p.x, a.p.z) < 0.00001) {
        const dv = Math.max(0, a.v.y - vy);
        const mu = a.id.startsWith('wrist') ? 0.07 : 0.44;
        const k = 1 - Math.min(1, (dv * mu) / Math.max(0.0001, Math.hypot(a.v.z, a.v.x)));
        a.v.x *= k;
        a.v.z *= k;
      }
      vz += (a.v.z * a.mass) / mass;
    }
    const rec = { t, vz, R: R.load, L: L.load };
    for (const a of parts) rec[a.id] = a.p.clone();
    records.push(rec);
  }
  function sample(t) {
    const u = clamp((t - START) * HZ, 0, records.length - 1.00001),
      j = Math.floor(u),
      f = u - j;
    const a = records[j],
      b = records[j + 1];
    const r = { t, vz: a.vz + (b.vz - a.vz) * f, R: a.R + (b.R - a.R) * f, L: a.L + (b.L - a.L) * f };
    for (const n of parts) r[n.id] = a[n.id].clone().lerp(b[n.id], f);
    return r;
  }
  return { sample, events, mass, records };
}
