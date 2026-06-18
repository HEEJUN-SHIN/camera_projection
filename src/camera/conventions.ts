import type { Matrix4, Vec3 } from './types';

export const cameraCvToCameraGl: Matrix4 = [
  1, 0, 0, 0,
  0, -1, 0, 0,
  0, 0, -1, 0,
  0, 0, 0, 1,
];

export const cameraGlToCameraCv: Matrix4 = cameraCvToCameraGl;

export function convertCameraCvPointToCameraGl([x, y, z]: Vec3): Vec3 {
  return [x, -y, -z];
}

export function convertCameraGlPointToCameraCv([x, y, z]: Vec3): Vec3 {
  return [x, -y, -z];
}
