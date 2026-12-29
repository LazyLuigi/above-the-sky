// The climber's body after the video: steps, ice axe used as a cane, fall of the axe, cast shadow.
import { clampValue, smoothStep, lerpValue, curve, waveNoise } from './summit.js';
const FOOTPRINTS = [
  [1.129, -10.428, -0.175, -1],
  [1.359, -11.016, 0.252, 1],
  [1.141, -11.636, -0.021, -1],
  [1.323, -12.263, 0.053, 1],
  [0.991, -12.841, -0.279, -1],
  [1.139, -13.479, 0.077, 1],
  [0.887, -14.043, -0.191, -1],
  [1.078, -14.663, 0.163, 1],
  [0.865, -15.289, -0.047, -1],
  [1.195, -15.935, 0.22, 1],
  [0.969, -16.564, -0.083, -1],
  [1.264, -17.161, 0.229, 1],
  [1.16, -17.781, 0.011, -1],
  [1.499, -18.344, 0.293, 1],
  [1.292, -19.011, 0.016, -1],
  [1.652, -19.588, 0.225, 1],
  [1.508, -20.233, 0.045, -1],
  [1.869, -20.774, 0.28, 1],
  [1.695, -21.433, 0.024, -1],
  [2.076, -21.964, 0.26, 1],
  [1.984, -22.628, 0.031, -1],
  [2.354, -23.17, 0.392, 1],
  [2.189, -23.863, 0.08, -1],
  [2.582, -24.414, 0.438, 1],
  [2.497, -25.093, 0.158, -1],
  [2.992, -25.534, 0.561, 1],
  [2.991, -26.211, 0.254, -1],
  [3.519, -26.665, 0.63, 1],
  [3.613, -27.345, 0.371, -1],
  [4.16, -27.72, 0.73, 1],
  [4.322, -28.401, 0.37, -1],
  [4.847, -28.712, 0.783, 1],
  [4.936, -29.257, 0.404, -1],
  [5.357, -29.58, 0.561, 1],
  [5.271, -30.067, 0.039, -1],
  [5.566, -30.424, 0.281, 1],
  [5.396, -30.874, -0.076, -1],
]; // footprints carved in the snow: x, z, heading, side

export function walk(R) {
  const {
      THREE,
      U,
      ARM,
      renderer,
      camera,
      place,
      rightArmUniforms,
      bootUniforms,
      fixedAxes,
      dynamicAxes,
      sunView,
      shadowScene,
      bodyScene,
      dynamicShadowMap,
      armShadowMap,
      uView,
      capsuleUniforms,
      NC,
      shadowMapSize,
      setVisible,
      catmull,
      rightArm,
      legs,
      poseLeg,
      ANKLE,
      uVarnish,
      uArmAmbient,
      uArmLighting,
      uLegAmbient,
      uLegLighting,
      decodeBytes,
      makeUniforms,
      part,
      sleeveGeometry,
      sleeveAlbedo,
      sleeveNormal,
    } = R.O,
    vv = () => new THREE.Vector3(),
    Q = () => new THREE.Quaternion();
  const { heightAt, path, distanceAlongPath } = R,
    TS_ = R.TS / 60;
  const distanceAtZ = (z) => {
    let a = 0,
      b = 24;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (path(m)[1] > z) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };
  const AP = FOOTPRINTS.map(([x, z, a, c]) => ({ s: distanceAtZ(z), x, z, a, c })),
    bySide = [AP.filter((p) => p.c < 0), AP.filter((p) => p.c > 0)];
  const ey = new THREE.Vector3(0, 1, 0),
    M = new THREE.Matrix4(),
    vx = vv(),
    vy = vv(),
    vz = vv();
  const localFrame = (x, y, z) => Q().setFromRotationMatrix(M.makeBasis(x, y, z));
  /* one foot: set in its print, then lifted to the next one */
  function plantedFootPose(p) {
    const e = 0.11,
      sx = Math.sin(p.a),
      cz = -Math.cos(p.a),
      y = heightAt(p.x, p.z),
      ya = heightAt(p.x + sx * e, p.z + cz * e),
      yb = heightAt(p.x - sx * e, p.z - cz * e),
      f = vv()
        .set(sx, clampValue((ya - yb) / (2 * e), -0.6, 0.8) * 0.8 + 0.065, cz)
        .normalize(),
      l = vv().crossVectors(ey, f).normalize(),
      u = vv().crossVectors(f, l);
    return { T: vv().set(p.x, Math.max(y, (ya + yb) / 2 - 0.02) + 0.05, p.z), q: localFrame(l, u, f) };
  } // x: to the left, y: up, z: toe
  for (const l of bySide) for (const p of l) Object.assign(p, plantedFootPose(p));
  const aS = 0.22,
    bS = 0.5,
    qx = Q(),
    LEG_SCALE = 1.14;
  function foot(c, s) {
    const l = bySide[c];
    let k = 0;
    while (k < l.length - 1 && s > l[k + 1].s - aS) k++;
    const p = l[k],
      T = p.T.clone(),
      q = p.q.clone();
    let footLift = 0;
    const n = l[k + 1];
    if (n && s > p.s + bS) {
      const f = clampValue((s - p.s - bS) / (n.s - aS - p.s - bS)),
        u = f * f * (3 - 2 * f);
      T.lerpVectors(p.T, n.T, u);
      T.y += 0.17 * Math.sin(Math.PI * Math.pow(f, 0.8)) + 0.03 * Math.sin(Math.PI * f);
      q.copy(p.q).slerp(n.q, u);
      q.multiply(
        qx.setFromAxisAngle(
          vx.set(1, 0, 0),
          0.42 * (1 - smoothStep(0, 0.55, f)) - 0.2 * Math.sin(Math.PI * clampValue(f * 1.6 - 0.6))
        )
      );
      footLift = Math.sin(Math.PI * f);
    } else if (n) {
      const h = smoothStep(p.s + bS - 0.2, p.s + bS, s) * 0.42;
      if (h > 0) {
        q.multiply(qx.setFromAxisAngle(vx.set(1, 0, 0), h));
        T.addScaledVector(vy.set(0, 1, 0), 0.1 * Math.sin(h));
      }
    } // the heel lifts
    return { T, q, footLift };
  }
  function solveKnee(a, h, dir) {
    const la = ARM.legs.LA * LEG_SCALE,
      lb = ARM.legs.LB * LEG_SCALE,
      d = vv().subVectors(h, a),
      D = Math.min(d.length(), la + lb - 0.004);
    d.normalize();
    const x = (la * la - lb * lb + D * D) / (2 * D),
      y = Math.sqrt(Math.max(la * la - x * x, 0)),
      n = dir.clone().addScaledVector(d, -dir.dot(d)).normalize();
    return a.clone().addScaledVector(d, x).addScaledVector(n, y);
  }
  /* ice axe held like a cane; holes already carved in the snow */
  const axeHoles = [
      [1.452, -13.136],
      [1.324, -14.283],
      [1.308, -15.432],
      [1.454, -16.579],
      [1.592, -17.718],
      [1.734, -18.858],
      [1.911, -19.994],
      [2.116, -21.124],
      [2.36, -22.255],
      [2.572, -23.385],
      [2.852, -24.51],
      [3.147, -25.6],
      [3.694, -26.642],
      [4.253, -27.632],
      [4.848, -28.579],
      [5.563, -29.544],
    ].map(([x, z]) => ({ s: distanceAtZ(z + 0.05), p: vv().set(x, heightAt(x, z) - 0.035, z) })),
    AXE_LENGTH = 0.8,
    SUMMIT = vv().set(5.9, 0, -31.32);
  SUMMIT.y = heightAt(SUMMIT.x, SUMMIT.z) - 0.16;
  const RF = Q()
      .fromArray(new Float32Array(decodeBytes(ARM.trajectory.a)), 1000 * 12 + 8)
      .normalize(),
    W0 = vv().set(...ARM.trajectory.W0),
    CC = Array.from({ length: 27 }, (_, k) =>
      catmull(ARM.trajectory.ZC, 10 * 12, k * 0.02).map((x) => x * 0.5)
    );
  function walkingStickPose(T, C, heading) {
    // tip (world) and hand
    const s = distanceAlongPath(T),
      forward = vv().set(Math.sin(heading), 0, -Math.cos(heading)),
      rightDir = vv().set(Math.cos(heading), 0, Math.sin(heading)),
      hand = C.clone().addScaledVector(rightDir, 0.43).addScaledVector(forward, 0.3);
    let k = 0;
    while (k < axeHoles.length - 1 && s > axeHoles[k + 1].s - 0.32) k++;
    const p = axeHoles[k],
      n = axeHoles[k + 1],
      pt = p.p.clone();
    let f = 0;
    if (n && s > p.s + 0.48) {
      f = clampValue((s - p.s - 0.48) / (n.s - 0.32 - p.s - 0.48));
      const u = f * f * (3 - 2 * f);
      pt.lerpVectors(p.p, n.p, u);
      pt.y += 0.2 * Math.sin(Math.PI * f);
    }
    const plantBlend = smoothStep(57.2, 58.5, T);
    if (plantBlend > 0) {
      pt.lerp(SUMMIT, plantBlend);
      pt.y += 0.22 * Math.sin(Math.PI * plantBlend);
    }
    hand.y = pt.y + 0.95;
    return { pt, hand };
  }
  const heldAxePose = (pt, hand, heading) => {
    const y = vv().subVectors(hand, pt).normalize(),
      x = vv().set(Math.sin(heading) * 1 - 0.05, 0.1, -Math.cos(heading));
    x.addScaledVector(y, -x.dot(y)).normalize();
    const z = vv().crossVectors(x, y);
    return { q: localFrame(x, y, z), T: pt.clone().addScaledVector(y, 0.25) };
  };

  /* ---------- fall: the trajectory comes from the simulation (axe-trail.js) ---------- */
  const T0 = 83.8;
  function releasedAxePose(T) {
    return T <= T0
      ? heldAxePose(SUMMIT, SUMMIT.clone().add(vv().set(-0.02, 0.95, 0.02)), 0.55)
      : R.simulatedAxePose(T);
  }
  Object.assign(R, { AP, axeHoles, aS, bS, releasedAxePose, SUMMIT, RELEASE_TIME: T0 });

  /* ---------- a whole arm: forearm from the wrist, then upper arm to the shoulder ---------- */
  const upperArmUniforms = makeUniforms(),
    upperArm = [];
  part(sleeveGeometry, upperArmUniforms, sleeveAlbedo, sleeveNormal, 'SLEEVE', upperArm);
  const L1 = 0.335,
    L2 = 0.355,
    Rz = Q().setFromAxisAngle(vv().set(0, 0, 1), 2.4);
  function arm(u, q, T, C, bodyForward, bodyRight, W0_, rf0, pole) {
    // returns the elbow position
    const shoulder = C.clone().addScaledVector(bodyRight, 0.205).addScaledVector(bodyForward, -0.09);
    shoulder.y -= 0.285;
    const wrist = W0_.clone().applyQuaternion(q).add(T),
      d = vv().subVectors(wrist, shoulder);
    let D = d.length();
    d.normalize();
    const Dm = Math.min(D, L1 + L2 - 0.006),
      x = (L1 * L1 - L2 * L2 + Dm * Dm) / (2 * Dm),
      h = Math.sqrt(Math.max(L1 * L1 - x * x, 0)),
      n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(),
      elbowCenter = shoulder
        .clone()
        .addScaledVector(d, x + (D - Dm) * 0.5)
        .addScaledVector(n, h);
    const e = elbowCenter.clone().sub(wrist),
      le = e.length();
    e.normalize();
    const dl = e.clone().applyQuaternion(q.clone().invert()),
      z = vv().set(0, 0, 1).applyQuaternion(rf0),
      rf = Q().setFromUnitVectors(z, dl).multiply(rf0);
    u.uSleeveRotation.value.setFromMatrix4(M.makeRotationFromQuaternion(rf));
    u.uSleeveLength.value = (le + 0.005) / 0.52;
    for (let k = 0; k < 27; k++) u.uCC.value[k].set(...CC[k]);
    const f = vv().subVectors(elbowCenter, shoulder),
      lf = f.length();
    f.normalize();
    const q2 = Q()
      .setFromUnitVectors(vv().set(0, 0, 1), f)
      .multiply(Rz);
    upperArmUniforms.uSleeveRotation.value.identity();
    upperArmUniforms.uWristOrigin.value = vv();
    upperArmUniforms.uSleeveLength.value = (lf - 0.03) / 0.52;
    place(upperArmUniforms, q2, shoulder, 1, C);
    {
      const c = elbowCenter.clone().addScaledVector(f, -0.4 * lf);
      u.uLimbTarget.value.set(c.x, c.y, c.z, 2);
      u.uLimbExtent.value.set(0.37, 0.52, -0.1, 0.15 * u.uSleeveLength.value);
    }
    R.O.endpoint(upperArmUniforms, 0.27, -0.34, -0.16, C, 0.09, 0, 0.25);
    const ma = upperArmUniforms.uWorldModel.value.compose(shoulder, q2, vv().set(1.06, 1.06, 1));
    upperArmUniforms.uM.value.copy(ma);
    return elbowCenter;
  }
  Object.assign(R, { poseArm: arm, upperArm, RF, CC });

  /* ---------- light around the arm and legs ---------- */
  const ARM_LIGHTING = [
    [0.235, 0.045, -0.08, -0.105],
    [0.3, 0.032, -0.095, -0.15],
    [0.435, -0.005, -0.135, -0.225],
  ];
  function lighting(k = 1) {
    uArmAmbient.value.set(ARM_LIGHTING[0][0], ARM_LIGHTING[1][0], ARM_LIGHTING[2][0]).multiplyScalar(k);
    uArmLighting.value
      .set(
        ARM_LIGHTING[0][1],
        ARM_LIGHTING[0][2],
        ARM_LIGHTING[0][3],
        ARM_LIGHTING[1][1],
        ARM_LIGHTING[1][2],
        ARM_LIGHTING[1][3],
        ARM_LIGHTING[2][1],
        ARM_LIGHTING[2][2],
        ARM_LIGHTING[2][3]
      )
      .multiplyScalar(k);
    uVarnish.value.set(0.75, 0.8);
    uLegAmbient.value.set(ARM_LIGHTING[0][0] * 2.0, ARM_LIGHTING[1][0] * 1.75, ARM_LIGHTING[2][0] * 1.45);
    uLegLighting.value.set(
      ...ARM_LIGHTING[0].slice(1).map((v) => v * 1.5),
      ...ARM_LIGHTING[1].slice(1).map((v) => v * 1.35),
      ...ARM_LIGHTING[2].slice(1).map((v) => v * 1.15)
    );
  } // the legs bathe in the light bounced by the sunlit snow

  function animate(t, T, tm, freeView, climber) {
    const cam = R.pose(t),
      C = cam.p.clone(),
      s = distanceAlongPath(T),
      bodyHeading = R.heading(T),
      bodyForward = vv().set(Math.sin(bodyHeading), 0, -Math.cos(bodyHeading)),
      bodyRight = vv().set(Math.cos(bodyHeading), 0, Math.sin(bodyHeading));
    lighting();
    const standing = smoothStep(58.5, 61, T);
    /* legs */
    const feet = [];
    for (const c of [0, 1]) {
      const p = foot(c, s),
        cc = c ? 1 : -1,
        hip = C.clone()
          .addScaledVector(bodyRight, cc * 0.115)
          .addScaledVector(bodyForward, lerpValue(-0.34, -0.1, standing));
      hip.y -= 0.93;
      if (standing > 0) {
        const a = bodyHeading + cc * 0.16,
          f = vv().set(Math.sin(a), 0, -Math.cos(a)),
          l = vv().crossVectors(ey, f),
          b = C.clone()
            .addScaledVector(bodyRight, cc * 0.15)
            .addScaledVector(bodyForward, -0.1);
        b.y = R.smoothedGroundHeight(b.x, b.z) + 0.035;
        p.T.lerp(b, standing);
        p.q.slerp(localFrame(l, ey, f), standing);
      }
      const ank = vv().set(0, ANKLE[1], ANKLE[2]).applyQuaternion(p.q).add(p.T),
        g = solveKnee(
          ank,
          hip,
          bodyForward
            .clone()
            .addScaledVector(bodyRight, cc * 0.22)
            .add(vv().set(0, 0.12, 0))
        );
      poseLeg(c, p.q, p.T, 1, C, g, hip, LEG_SCALE);
      feet.push({ ank, g, hip, ...p });
      setVisible(legs[c], true);
      if (p.footLift > 0.25) U.uBoots.value[c * 2 + 1].w = 0;
    }
    /* ice axe and right arm */
    const held = T < T0;
    let P;
    if (T < 58.5) {
      const { pt, hand } = walkingStickPose(T, C, bodyHeading);
      P = heldAxePose(pt, hand, bodyHeading);
    } else P = releasedAxePose(T);
    setVisible(rightArm, held);
    setVisible([rightArm[0]], T < 92.9);
    setVisible(upperArm, held);
    let elbow = C.clone().addScaledVector(bodyRight, 0.3).addScaledVector(bodyForward, -0.16);
    elbow.y -= 0.74;
    if (held)
      elbow = arm(
        rightArmUniforms,
        P.q,
        P.T,
        C,
        bodyForward,
        bodyRight,
        W0,
        RF,
        bodyRight
          .clone()
          .multiplyScalar(0.75)
          .addScaledVector(bodyForward, -0.45)
          .add(vv().set(0, -0.55, 0))
      );
    place(rightArmUniforms, P.q, P.T, 1, C);
    if (T < 84.0) {
      U.uIceAxe.value[0].set(0, -0.24, -0.004, 1).applyMatrix4(rightArmUniforms.uWorldModel.value);
      U.uIceAxe.value[0].w = 0.0165;
      U.uIceAxe.value[1].set(0, -0.05, -0.004, 1).applyMatrix4(rightArmUniforms.uWorldModel.value);
      U.uIceAxe.value[1].w = held ? 1 : 0;
    }
    R.arm?.(t, T, C, cam, { bodyForward, bodyRight, bodyHeading, lighting }); // the raised hand
    R.fallHands(T, climber);
    /* self-shadow of the arm */
    const shadowFocus = held
      ? vv().set(-0.1, 0.45, -0.03).applyMatrix4(rightArmUniforms.uWorldModel.value)
      : R.focusPoint
        ? R.focusPoint.clone()
        : C.clone().addScaledVector(dynamicAxes.u, -0.6);
    sunView(U.uArmShadow.value, dynamicAxes, shadowFocus, 0.72, 0.72, 1.4, 1.4);
    U.uArmShadowParams.value.set(1 / 1.44, 2.8, 1 / shadowMapSize, 1);
    uView.value.copy(U.uArmShadow.value);
    renderer.setRenderTarget(armShadowMap);
    renderer.clear();
    renderer.render(shadowScene, camera);
    /* body silhouette for the shadow on the snow */
    let k = 0;
    const setCapsule = (a, b, ra, rb) => {
        capsuleUniforms.uA.value[k].set(a.x, a.y, a.z, ra);
        capsuleUniforms.uB.value[k].set(b.x, b.y, b.z, rb);
        k++;
      },
      // Anchor the torso and pack to the legs. A fixed standing offset puts
      // the waist 24 cm ahead of the hips while the climber leans forward.
      pelvis = feet[0].hip.clone().lerp(feet[1].hip, 0.5);
    const neck = C.clone().addScaledVector(bodyForward, -0.09);
    neck.y -= 0.24;
    const shoulder = (cc) =>
      neck
        .clone()
        .addScaledVector(bodyRight, cc * 0.19)
        .add(vv().set(0, -0.05, 0));
    setCapsule(
      C.clone()
        .add(vv().set(0, 0.02, 0))
        .addScaledVector(bodyForward, -0.06),
      C.clone()
        .add(vv().set(0, -0.09, 0))
        .addScaledVector(bodyForward, -0.07),
      0.125,
      0.1
    );
    setCapsule(neck, pelvis, 0.165, 0.15);
    setCapsule(
      neck.clone().addScaledVector(bodyForward, -0.2),
      pelvis
        .clone()
        .addScaledVector(bodyForward, -0.2)
        .add(vv().set(0, 0.12, 0)),
      0.13,
      0.15
    );
    setCapsule(shoulder(-1), shoulder(1), 0.085, 0.085);
    for (const p of feet) {
      setCapsule(p.hip, p.g, 0.098, 0.072);
      setCapsule(p.g, p.ank, 0.07, 0.056);
    }
    const g1 = shoulder(-1)
      .addScaledVector(bodyForward, 0.06)
      .add(vv().set(0, -0.3, 0))
      .addScaledVector(bodyRight, -0.05);
    setCapsule(shoulder(-1), g1, 0.062, 0.055);
    setCapsule(
      g1,
      g1
        .clone()
        .addScaledVector(bodyForward, 0.18)
        .add(vv().set(0, -0.2, 0)),
      0.052,
      0.055
    );
    const elbowCenter = R.liftedElbow ? R.liftedElbow.clone() : elbow;
    setCapsule(shoulder(1), elbowCenter, 0.062, 0.055);
    if (R.focusPoint && !held) setCapsule(elbowCenter, R.focusPoint, 0.055, 0.06);
    else
      setCapsule(
        elbowCenter,
        held
          ? vv().copy(W0).applyMatrix4(rightArmUniforms.uWorldModel.value)
          : elbowCenter.clone().addScaledVector(bodyForward, 0.22),
        0.052,
        0.045
      );
    while (k < NC) setCapsule(pelvis, pelvis, 0.1, 0.1);
    sunView(
      U.uDynamicShadow.value,
      fixedAxes,
      C.clone().addScaledVector(fixedAxes.u, -0.86),
      1.22,
      1.22,
      2.2,
      34
    );
    U.uDynamicShadowParams.value.set(1 / 2.44, 36.2, 1 / shadowMapSize, 1);
    uView.value.copy(U.uDynamicShadow.value);
    renderer.setRenderTarget(dynamicShadowMap);
    renderer.clear();
    dynamicShadowMap.texture.generateMipmaps = false;
    renderer.render(shadowScene, camera);
    dynamicShadowMap.texture.generateMipmaps = true;
    renderer.render(bodyScene, camera);
    renderer.setRenderTarget(null);
    if (!climber) {
      for (const l of [rightArm, upperArm, ...legs]) setVisible(l, false);
      U.uDynamicShadowParams.value.w = U.uIceAxe.value[1].w = U.uBoots.value[1].w = U.uBoots.value[3].w = 0;
      R.hideArm?.();
    }
  }
  return { animate };
}
