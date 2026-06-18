import { describe, expect, it } from 'vitest';
import {
  extrinsicToPose,
  multiplyMatrix3Vec3,
  normalizeQuaternion,
  poseToExtrinsic,
  transposeMatrix3,
} from '../camera/extrinsic';
import type { Matrix3, Quaternion, Vec3 } from '../camera/types';

function expectVec3Close(actual: Vec3, expected: Vec3, precision = 8): void {
  expect(actual[0]).toBeCloseTo(expected[0], precision);
  expect(actual[1]).toBeCloseTo(expected[1], precision);
  expect(actual[2]).toBeCloseTo(expected[2], precision);
}

function quaternionDot(a: Quaternion, b: Quaternion): number {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

describe('OpenCV pose and extrinsic conversion', () => {
  it('roundtrips pose -> extrinsic -> pose preserving camera center and orientation', () => {
    const center: Vec3 = [1.25, -0.5, 3.75];
    const quaternion = normalizeQuaternion({ x: 0.18, y: -0.31, z: 0.22, w: 0.91 });

    const extrinsic = poseToExtrinsic({ center, quaternion });
    const roundtrip = extrinsicToPose(extrinsic);

    expectVec3Close(roundtrip.center, center);
    expect(Math.abs(quaternionDot(roundtrip.quaternion, quaternion))).toBeCloseTo(1, 8);
  });

  it('satisfies t = -R C', () => {
    const center: Vec3 = [-2.1, 0.7, 4.2];
    const quaternion = normalizeQuaternion({ x: -0.12, y: 0.44, z: 0.08, w: 0.88 });
    const { R, t } = poseToExtrinsic({ center, quaternion });
    const RC = multiplyMatrix3Vec3(R, center);

    expectVec3Close(t, [-RC[0], -RC[1], -RC[2]]);
  });

  it('satisfies C = -R^T t', () => {
    const center: Vec3 = [0.4, 1.6, -3.2];
    const quaternion = normalizeQuaternion({ x: 0.38, y: 0.13, z: -0.21, w: 0.89 });
    const { R, t } = poseToExtrinsic({ center, quaternion });
    const Rt: Matrix3 = transposeMatrix3(R);
    const recoveredCenter = multiplyMatrix3Vec3(Rt, [-t[0], -t[1], -t[2]]);

    expectVec3Close(recoveredCenter, center);
  });
});
