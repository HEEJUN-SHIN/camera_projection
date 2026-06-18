import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeIntrinsicMatrix } from '../camera/intrinsic';
import {
  addVec3,
  lookAtCameraPoseCv,
  multiplyMatrix3Vec3,
  poseToExtrinsic,
  transposeMatrix3,
} from '../camera/extrinsic';
import {
  makeOpenCvToWebGlViewMatrix,
  makeWebGLProjectionFromK,
  multiplyMatrix4Vec4,
  projectWorldToPixel,
} from '../camera/projection';
import type { Matrix3, Vec2, Vec3, Vec4 } from '../camera/types';
import { CalibratedCamera } from '../three/CalibratedCamera';

function expectVec2Close(actual: Vec2, expected: Vec2, precision = 7): void {
  expect(actual[0]).toBeCloseTo(expected[0], precision);
  expect(actual[1]).toBeCloseTo(expected[1], precision);
}

function cameraPointToWorld(pointCameraCv: Vec3, R: Matrix3, t: Vec3): Vec3 {
  const cameraToWorldRotationCv = transposeMatrix3(R);
  const center = multiplyMatrix3Vec3(cameraToWorldRotationCv, [-t[0], -t[1], -t[2]]);
  return addVec3(multiplyMatrix3Vec3(cameraToWorldRotationCv, pointCameraCv), center);
}

function clipToPixel(clip: Vec4, width: number, height: number): Vec2 {
  const ndcX = clip[0] / clip[3];
  const ndcY = clip[1] / clip[3];
  return [((ndcX + 1) * width) / 2, ((1 - ndcY) * height) / 2];
}

describe('WebGL projection from OpenCV intrinsics', () => {
  it('agrees with CPU OpenCV projection for visible points', () => {
    const width = 1280;
    const height = 720;
    const near = 0.1;
    const far = 40;
    const K = makeIntrinsicMatrix({ fx: 930, fy: 870, cx: 700, cy: 330, skew: 45 });
    const pose = lookAtCameraPoseCv([0.5, 1.2, 5.1], [0.1, 0.55, -1.2]);
    const { R, t } = poseToExtrinsic(pose);
    const viewGl = makeOpenCvToWebGlViewMatrix(R, t);
    const projectionGl = makeWebGLProjectionFromK(K, width, height, near, far);

    const cameraPoints: Vec3[] = [
      [0, 0, 3.2],
      [0.45, -0.22, 5.6],
      [-0.35, 0.28, 8.1],
    ];

    for (const pointCameraCv of cameraPoints) {
      const pointWorld = cameraPointToWorld(pointCameraCv, R, t);
      const cpuPixel = projectWorldToPixel(pointWorld, K, R, t).pixel;
      const viewPosition = multiplyMatrix4Vec4(viewGl, [pointWorld[0], pointWorld[1], pointWorld[2], 1]);
      const clip = multiplyMatrix4Vec4(projectionGl, viewPosition);
      const webGlPixel = clipToPixel(clip, width, height);

      expectVec2Close(webGlPixel, cpuPixel);
      expect(clip[3]).toBeGreaterThan(0);
      expect(clip[2] / clip[3]).toBeGreaterThanOrEqual(-1);
      expect(clip[2] / clip[3]).toBeLessThanOrEqual(1);
    }
  });

  it('Three.js CalibratedCamera projection agrees with CPU projection', () => {
    const width = 1280;
    const height = 720;
    const near = 0.1;
    const far = 40;
    const K = makeIntrinsicMatrix({ fx: 900, fy: 900, cx: 640, cy: 360, skew: 0 });
    const pose = lookAtCameraPoseCv([0, 1.35, 5.7], [0, 0.72, -1.1]);
    const { R, t } = poseToExtrinsic(pose);
    const camera = new CalibratedCamera();

    camera.updateFromOpenCvCalibration({ K, width, height, near, far, R, t });

    const points: Vec3[] = [
      [0, 0, 0],
      [0, 0, -3],
      [-1.35, 0.92, -0.35],
      [1.1, 0.62, -1.65],
    ];

    for (const pointWorld of points) {
      const cpuPixel = projectWorldToPixel(pointWorld, K, R, t).pixel;
      const projected = new THREE.Vector3(pointWorld[0], pointWorld[1], pointWorld[2]).project(camera);
      const threePixel: Vec2 = [
        ((projected.x + 1) * width) / 2,
        ((1 - projected.y) * height) / 2,
      ];

      expectVec2Close(threePixel, cpuPixel);
    }
  });
});
