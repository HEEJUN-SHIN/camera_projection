import { getIntrinsicParameters } from './intrinsic';
import { addVec3, multiplyMatrix3Vec3 } from './extrinsic';
import type { CameraExtrinsicCv, Matrix3, Matrix4, ProjectedPixel, Vec2, Vec3, Vec4 } from './types';

export function projectCameraToPixel(pointCameraCv: Vec3, K: Matrix3): ProjectedPixel {
  const { fx, fy, cx, cy, skew } = getIntrinsicParameters(K);
  const [x, y, z] = pointCameraCv;
  const normalized: Vec2 = [x / z, y / z];
  const pixel: Vec2 = [
    fx * normalized[0] + skew * normalized[1] + cx,
    fy * normalized[1] + cy,
  ];

  return {
    pixel,
    cameraCoordinate: pointCameraCv,
    normalized,
    behindCamera: z <= 0,
  };
}

export function projectWorldToPixel(
  pointWorld: Vec3,
  K: Matrix3,
  R: Matrix3,
  t: Vec3,
): ProjectedPixel {
  const cameraCoordinate = addVec3(multiplyMatrix3Vec3(R, pointWorld), t);
  return projectCameraToPixel(cameraCoordinate, K);
}

export function makeWebGLProjectionFromK(
  K: Matrix3,
  width: number,
  height: number,
  near: number,
  far: number,
): Matrix4 {
  const { fx, fy, cx, cy, skew } = getIntrinsicParameters(K);

  return [
    (2 * fx) / width,
    (-2 * skew) / width,
    1 - (2 * cx) / width,
    0,
    0,
    (2 * fy) / height,
    (2 * cy) / height - 1,
    0,
    0,
    0,
    -(far + near) / (far - near),
    (-2 * far * near) / (far - near),
    0,
    0,
    -1,
    0,
  ];
}

export function makeOpenCvToWebGlViewMatrix(R: Matrix3, t: Vec3): Matrix4 {
  return [
    R[0], R[1], R[2], t[0],
    -R[3], -R[4], -R[5], -t[1],
    -R[6], -R[7], -R[8], -t[2],
    0, 0, 0, 1,
  ];
}

export function multiplyMatrix4Vec4(M: Matrix4, [x, y, z, w]: Vec4): Vec4 {
  return [
    M[0] * x + M[1] * y + M[2] * z + M[3] * w,
    M[4] * x + M[5] * y + M[6] * z + M[7] * w,
    M[8] * x + M[9] * y + M[10] * z + M[11] * w,
    M[12] * x + M[13] * y + M[14] * z + M[15] * w,
  ];
}

export function worldToCameraCv(pointWorld: Vec3, extrinsic: CameraExtrinsicCv): Vec3 {
  return addVec3(multiplyMatrix3Vec3(extrinsic.R, pointWorld), extrinsic.t);
}

export function cameraCvPointToWebGlClip(
  pointCameraCv: Vec3,
  projectionGl: Matrix4,
): Vec4 {
  const pointCameraGl: Vec4 = [pointCameraCv[0], -pointCameraCv[1], -pointCameraCv[2], 1];
  return multiplyMatrix4Vec4(projectionGl, pointCameraGl);
}
