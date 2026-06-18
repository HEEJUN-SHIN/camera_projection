import { describe, expect, it } from 'vitest';
import { makeIntrinsicMatrix, scaleIntrinsicMatrix } from '../camera/intrinsic';
import { projectCameraToPixel, projectWorldToPixel } from '../camera/projection';
import { unprojectPixelToCameraRay } from '../camera/unprojection';
import type { Matrix3, Vec2, Vec3 } from '../camera/types';

const identityR: Matrix3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const zeroT: Vec3 = [0, 0, 0];

function expectVec2Close(actual: Vec2, expected: Vec2, precision = 8): void {
  expect(actual[0]).toBeCloseTo(expected[0], precision);
  expect(actual[1]).toBeCloseTo(expected[1], precision);
}

function expectVec3Close(actual: Vec3, expected: Vec3, precision = 8): void {
  expect(actual[0]).toBeCloseTo(expected[0], precision);
  expect(actual[1]).toBeCloseTo(expected[1], precision);
  expect(actual[2]).toBeCloseTo(expected[2], precision);
}

describe('OpenCV projection math', () => {
  it('projects a point on the optical axis to (cx, cy)', () => {
    const K = makeIntrinsicMatrix({ fx: 900, fy: 880, cx: 640, cy: 360, skew: 0 });
    const projection = projectWorldToPixel([0, 0, 5], K, identityR, zeroT);

    expectVec2Close(projection.pixel, [640, 360]);
  });

  it('projects a manually chosen camera-space point to the expected pixel coordinate', () => {
    const K = makeIntrinsicMatrix({ fx: 100, fy: 200, cx: 320, cy: 240, skew: 10 });
    const projection = projectCameraToPixel([2, 1, 4], K);

    expectVec2Close(projection.pixel, [372.5, 290]);
    expectVec2Close(projection.normalized, [0.5, 0.25]);
  });

  it('unprojects the principal point to the OpenCV optical axis', () => {
    const K = makeIntrinsicMatrix({ fx: 900, fy: 900, cx: 640, cy: 360, skew: 30 });
    const ray = unprojectPixelToCameraRay([640, 360], K);

    expectVec3Close(ray, [0, 0, 1]);
  });

  it('preserves normalized image geometry when resolution and K scale together', () => {
    const width = 1280;
    const height = 720;
    const scale = 0.5;
    const K = makeIntrinsicMatrix({ fx: 860, fy: 910, cx: 590, cy: 370, skew: 22 });
    const scaledK = scaleIntrinsicMatrix(K, scale);
    const pointCamera: Vec3 = [0.75, -0.32, 3.4];

    const original = projectCameraToPixel(pointCamera, K).pixel;
    const scaled = projectCameraToPixel(pointCamera, scaledK).pixel;

    expect(scaled[0] / (width * scale)).toBeCloseTo(original[0] / width, 8);
    expect(scaled[1] / (height * scale)).toBeCloseTo(original[1] / height, 8);
  });
});
