// The right hand rises in front of the face, palm to the blast, as in the photo.
import { clampValue, smoothStep, lerpValue, curve, waveNoise } from './summit.js';
export async function raiseHand(R) {
  const {
      THREE,
      image,
      loadJSON,
      armGeometry,
      part,
      makeUniforms,
      place,
      setVisible,
      sleeveGeometry,
      sleeveAlbedo,
      sleeveNormal,
      decodeBytes,
    } = R.O,
    vv = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
    Q = () => new THREE.Quaternion();
  const [j, a, n] = await Promise.all([loadJSON('hand.json'), image('hand_a.webp'), image('hand_n.jpg')]),
    Ug = makeUniforms(),
    G = [];
  {
    const g = armGeometry(j),
      q = g.attributes.position.array;
    for (let k = 0; k < q.length; k += 3) if (q[k] > 0.03) q[k] = 0.03 + (q[k] - 0.03) * 0.12;
    part(g, Ug, a, n, '', G);
  } // the knitted cuff stays inside the sleeve
  part(sleeveGeometry, Ug, sleeveAlbedo, sleeveNormal, 'SLEEVE', G);
  const W = vv(0.004, 0.004, -0.003);
  Ug.uWristOrigin.value = W;
  const RF0 = Q()
    .setFromUnitVectors(vv(0, 0, 1), vv(1, 0, 0))
    .multiply(Q().setFromAxisAngle(vv(0, 0, 1), -1.2));
  /* wrist position in view (right, up, depth) and hand rotation (yaw, pitch, roll), in degrees */
  const P = curve([
    [83.8, 0.3, -0.4, -0.42, 20, -30, -40],
    [84.3, 0.36, -0.26, -0.4, 24, -30, -46],
    [84.95, 0.3, -0.22, -0.37, 15, -22, -31],
    [85.34, 0.1, -0.01, -0.325, 4, -4, -4],
    [85.64, 0.035, 0.032, -0.305, 0, 2, 4],
    [86.3, 0.02, 0.04, -0.3, -3, 1, 4],
    [87.0, 0.045, 0.028, -0.315, 4, -3, 1],
    [87.9, 0.06, 0.02, -0.33, 7, -4, -2],
    [88.45, 0.085, -0.02, -0.34, 10, -8, -8],
    [88.95, 0.26, -0.3, -0.36, 16, -34, -40],
    [89.4, 0.42, -0.62, -0.34, 26, -50, -66],
  ]);
  /* later, he looks at his empty hand, palm towards him, then closes it: wrist in line with the forearm, jointed fingers */
  const [j2, a2, n2] = await Promise.all([
      loadJSON('hand2.json'),
      image('hand2_a.webp'),
      image('hand2_n.jpg'),
    ]),
    Uv = { ...makeUniforms(), uBones: { value: Array.from({ length: 16 }, () => new THREE.Matrix4()) } },
    G2 = [];
  {
    const g = armGeometry(j2),
      q = g.attributes.position.array;
    for (let k = 0; k < q.length; k += 3) if (q[k] > 0.03) q[k] = 0.03 + (q[k] - 0.03) * 0.12;
    g.setAttribute('boneData', new THREE.BufferAttribute(new Uint8Array(decodeBytes(j2.bones)), 4));
    part(g, Uv, a2, n2, 'HAND', G2);
  }
  part(sleeveGeometry, Uv, sleeveAlbedo, sleeveNormal, 'SLEEVE', G2);
  const Wv = vv(0.006, 0.003, -0.002);
  Uv.uWristOrigin.value = Wv;
  // wrist in view (right, up, depth), wrist extension, palm roll, finger curl
  const P2 = curve([
    [112.3, 0.3, -0.74, -0.3, 4, -26, 0.62],
    [113.05, 0.15, -0.315, -0.375, 8, -14, 0.5],
    [113.75, 0.085, -0.205, -0.395, 15, -6, 0.24],
    [114.35, 0.072, -0.185, -0.4, 18, -3, 0.1],
    [115.05, 0.066, -0.18, -0.395, 17, -1, 0.09],
    [115.7, 0.066, -0.186, -0.39, 11, 1, 0.52],
    [116.2, 0.076, -0.205, -0.385, 6, 0, 0.8],
    [116.6, 0.11, -0.33, -0.37, 4, -6, 0.84],
    [117.15, 0.26, -0.76, -0.31, 2, -20, 0.8],
  ]);
  const pv = vv(),
    Mr = new THREE.Matrix4(),
    Mt = new THREE.Matrix4(),
    Mp = new THREE.Matrix4(),
    qd = Q(),
    sc1 = vv(1, 1, 1);
  R.fallRig = { mesh: G2[0].geometry, a: a2, n: n2, curl: curlFingers };
  function curlFingers(f, O = Uv.uBones.value, spread = 0) {
    O[0].identity();
    for (let i = 0; i < 5; i++) {
      Mt.identity();
      for (let k = 0; k < 3; k++) {
        const [p, x] = j2.joints[i * 3 + k];
        qd.setFromAxisAngle(
          pv.set(...x),
          (j2.curlAngles[i][k] * (Array.isArray(f[i]) ? f[i][k] : f[i]) * Math.PI) / 180
        );
        if (k === 0 && spread)
          qd.premultiply(
            new THREE.Quaternion().setFromAxisAngle(
              pv.set(0, 0, 1),
              [0.14, 0.2, 0.045, -0.081, -0.25][i] * spread
            )
          );
        pv.set(...p);
        const t = pv.clone().applyQuaternion(qd).negate().add(pv);
        Mt.multiply(Mr.compose(t, qd, sc1));
        O[1 + i * 3 + k].copy(Mt);
      }
    }
  }
  const rad = Math.PI / 180,
    ex = vv(1, 0, 0),
    ey = vv(0, 1, 0),
    ez = vv(0, 0, 1);
  setVisible(G, false);
  setVisible(G2, false);
  R.hideArm = () => {
    setVisible(G, false);
    setVisible(G2, false);
    setVisible(R.upperArm, false);
  };
  R.arm = (t, T, C, cam, { bodyForward, bodyRight, lighting }) => {
    const empty = !R.ledge && T > 112.35 && T < 117.1,
      v = empty || (T > R.RELEASE_TIME && T < 89.38);
    setVisible(G, v && !empty);
    setVisible(G2, empty);
    R.focusPoint = null;
    R.liftedElbow = null;
    if (!v) return;
    setVisible(R.upperArm, true);
    if (empty) return emptyHand(T, C, cam, bodyForward, bodyRight, lighting);
    const p = P(T),
      e = R.shock(T),
      tr = (g, f) => waveNoise(T * f, g) * (e * 1.2 + 0.16),
      q = cam.q.clone(),
      loc = vv(p[0] + 0.01 * tr(61, 9), p[1] + 0.012 * tr(62, 11), p[2] + 0.008 * tr(63, 8)),
      w = loc.clone().applyQuaternion(q).add(C);
    // the hand follows the gaze with a slight delay, and shakes in the blast
    q.multiply(Q().setFromAxisAngle(ey, (p[3] + 5 * tr(64, 7)) * rad))
      .multiply(Q().setFromAxisAngle(ex, (p[4] + 6 * tr(65, 9)) * rad))
      .multiply(Q().setFromAxisAngle(ez, (p[5] + 5 * tr(66, 8)) * rad));
    // when it lets go, the hand leaves the head of the ice axe
    const d0 = smoothStep(R.RELEASE_TIME + 0.02, R.RELEASE_TIME + 0.52, T);
    if (d0 < 1) {
      const g0 = R.SUMMIT.clone().add(vv(-0.02, 0.97, 0.02)),
        elbow = C.clone()
          .addScaledVector(bodyRight, 0.34)
          .addScaledVector(bodyForward, -0.06)
          .add(vv(0, -0.62, 0)),
        x = elbow.sub(g0).normalize(),
        z = vv(0, 1, 0).addScaledVector(x, -x.y).normalize(),
        q0 = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, vv().crossVectors(z, x), z));
      q.copy(q0.slerp(q, d0));
      w.lerp(g0.addScaledVector(x, 0.1), 1 - d0);
      w.y += 0.05 * Math.sin(Math.PI * d0);
    }
    const T_ = w.clone().sub(W.clone().applyQuaternion(q)),
      dv = vv(1, 0, 0).applyQuaternion(cam.q),
      uv = vv(0, 1, 0).applyQuaternion(cam.q);
    place(Ug, q, T_, 1, C);
    const lift = smoothStep(84.85, 85.5, T) * (1 - smoothStep(88.5, 89.1, T));
    lighting(1.3);
    R.liftedElbow = R.poseArm(
      Ug,
      q,
      T_,
      C,
      bodyForward,
      bodyRight,
      W,
      RF0,
      dv.multiplyScalar(1).addScaledVector(uv, lerpValue(-0.6, 0.55, lift))
    );
    place(Ug, q, T_, 1, C);
    R.focusPoint = vv(-0.07, 0.01, 0).applyMatrix4(Ug.uWorldModel.value);
  };
  function emptyHand(T, C, cam, bodyForward, bodyRight, lighting) {
    const p = P2(T),
      tr = (g, f, a) => a * waveNoise(T * f, g),
      w = vv(p[0] + tr(61, 0.9, 0.006), p[1] + tr(62, 1.1, 0.006), p[2] + tr(63, 0.8, 0.004))
        .applyQuaternion(cam.q)
        .add(C);
    // elbow: same joint as the sleeve; the hand extends the forearm
    const shoulder = C.clone().addScaledVector(bodyRight, 0.205).addScaledVector(bodyForward, -0.09);
    shoulder.y -= 0.285;
    const elbowPole = bodyRight
        .clone()
        .multiplyScalar(0.42)
        .addScaledVector(bodyForward, -0.2)
        .add(vv(0, -0.9, 0)),
      L1 = 0.335,
      L2 = 0.355,
      d = w.clone().sub(shoulder),
      D = d.length();
    d.normalize();
    const Dm = Math.min(D, L1 + L2 - 0.006),
      x_ = (L1 * L1 - L2 * L2 + Dm * Dm) / (2 * Dm),
      n = elbowPole.clone().addScaledVector(d, -elbowPole.dot(d)).normalize(),
      elbow = shoulder
        .addScaledVector(d, x_ + (D - Dm) * 0.5)
        .addScaledVector(n, Math.sqrt(Math.max(L1 * L1 - x_ * x_, 0)));
    const x = elbow.sub(w).normalize(),
      z = w.clone().sub(C).normalize();
    z.addScaledVector(x, -z.dot(x)).normalize();
    const y = vv().crossVectors(z, x),
      q = Q()
        .setFromRotationMatrix(Mp.makeBasis(x, y, z))
        .multiply(Q().setFromAxisAngle(ex, (p[4] + tr(64, 0.7, 2.5)) * rad))
        .multiply(Q().setFromAxisAngle(ey, (p[3] + tr(65, 0.8, 2)) * rad));
    curlFingers(
      [0.7, 0.82, 0.95, 1.08, 1.2].map((k, i) => clampValue(p[5] * k + tr(70 + i, 1.3, 0.025), 0, 1))
    );
    const T_ = w.clone().sub(Wv.clone().applyQuaternion(q));
    place(Uv, q, T_, 1, C);
    lighting(1.1);
    R.liftedElbow = R.poseArm(Uv, q, T_, C, bodyForward, bodyRight, Wv, RF0, elbowPole);
    place(Uv, q, T_, 1, C);
    R.focusPoint = vv(-0.07, 0.01, 0).applyMatrix4(Uv.uWorldModel.value);
  }
  return {};
}
