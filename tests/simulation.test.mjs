import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from '../vendor/three.core.js';
import { catches, END, HZ, solveBody, START } from '../js/rescue-body.js';
import { joinHeight } from '../js/ridge.js';

// A flat surface in slope coordinates isolates the effect of the grips.
const flatShelf = () => 0;
const body = solveBody({ Vector3 }, flatShelf);

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${expected}, got ${actual}`);
}

test('the 75 kg body stays above the snow throughout the 240 Hz simulation', () => {
  close(body.mass, 75);
  assert.equal(HZ, 240);
  assert.equal(body.records.length, Math.round((END - START) * HZ) + 1);
  for (const [i, pose] of body.records.entries()) {
    close(pose.t, START + i / HZ);
    assert.ok(Number.isFinite(pose.vz));
    const joints = Object.values(pose).filter((value) => value instanceof Vector3);
    assert.equal(joints.length, 13);
    for (const joint of joints) {
      assert.ok(Number.isFinite(joint.lengthSq()));
      assert.ok(joint.y >= 0, `Joint below the snow at ${pose.t} s`);
    }
  }
});

test('four alternating grips obey their limits and release the load', () => {
  assert.deepEqual(
    body.events.map((event) => event.side),
    [1, -1, 1, -1]
  );
  for (const [i, event] of body.events.entries()) {
    const [, strike, , , , limit] = catches[i];
    const hand = event.side === 1 ? 'R' : 'L';
    const other = hand === 'R' ? 'L' : 'R';
    close(event.time, strike, 0.02);
    assert.ok(event.time < event.release);
    assert.ok(event.release < (body.events[i + 1]?.time ?? END));
    const loaded = body.records.filter((pose) => pose.t >= event.time && pose.t < event.release);
    assert.ok(loaded.length > 0);
    for (const pose of loaded) {
      assert.ok(pose[hand] > 0 && pose[hand] <= limit + 1e-8);
      assert.equal(pose[other], 0);
    }
    close(event.forceMax, Math.max(...loaded.map((pose) => pose[hand])));
    close(
      event.impulse,
      loaded.reduce((sum, pose) => sum + pose[hand] / HZ, 0)
    );
    close(body.sample(event.release)[hand], 0);
  }
});

test('subframe sampling interpolates motion and load without changing cached poses', () => {
  const index = body.records.findIndex((pose) => pose.R > 0);
  const a = body.records[index - 1];
  const b = body.records[index];
  const time = (a.t + b.t) / 2;
  const pose = body.sample(time);
  close(pose.R, (a.R + b.R) / 2);
  close(pose.vz, (a.vz + b.vz) / 2);
  const midpoint = a.wrist0.clone().lerp(b.wrist0, 0.5);
  close(pose.wrist0.distanceTo(midpoint), 0);
  pose.wrist0.set(0, 0, 0);
  body.sample(END);
  close(body.sample(time).wrist0.distanceTo(midpoint), 0);
});

test('gripping reduces downhill speed at the handoff to the tumble', () => {
  const free = solveBody({ Vector3 }, flatShelf, false);
  assert.ok(free.records.every((pose) => pose.R === 0 && pose.L === 0));
  const handoff = 95.4;
  const speed = body.sample(handoff).vz;
  assert.ok(speed > 0 && speed < free.sample(handoff).vz);
});

test('the ridge blends smoothly into the summit and preserves both outer surfaces', () => {
  const summit = (x, z) => x - z;
  const x = 2;
  const y = 4;
  assert.equal(joinHeight(x, -10, y, summit), y);
  assert.equal(joinHeight(x, -13, y, summit), summit(x, -13));
  for (const [fraction, weight] of [
    [0, 0],
    [0.25, 5 / 32],
    [0.5, 0.5],
    [0.75, 27 / 32],
    [1, 1],
  ]) {
    const z = -10.97 - fraction * 1.49;
    close(joinHeight(x, z, y, summit), y + weight * (summit(x, z) - y));
  }
});
