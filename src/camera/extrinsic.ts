import type { CameraExtrinsicCv, CameraPoseCv, Matrix3, Matrix4, Quaternion, Vec3 } from './types';

const EPSILON = 1e-12;

export function normalizeQuaternion(quaternion: Quaternion): Quaternion {
  const length = Math.hypot(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
  if (length < EPSILON) {
    return { x: 0, y: 0, z: 0, w: 1 };
  }

  return {
    x: quaternion.x / length,
    y: quaternion.y / length,
    z: quaternion.z / length,
    w: quaternion.w / length,
  };
}

export function quaternionToRotationMatrix(quaternion: Quaternion): Matrix3 {
  const q = normalizeQuaternion(quaternion);
  const x2 = q.x + q.x;
  const y2 = q.y + q.y;
  const z2 = q.z + q.z;
  const xx = q.x * x2;
  const xy = q.x * y2;
  const xz = q.x * z2;
  const yy = q.y * y2;
  const yz = q.y * z2;
  const zz = q.z * z2;
  const wx = q.w * x2;
  const wy = q.w * y2;
  const wz = q.w * z2;

  return [
    1 - (yy + zz),
    xy - wz,
    xz + wy,
    xy + wz,
    1 - (xx + zz),
    yz - wx,
    xz - wy,
    yz + wx,
    1 - (xx + yy),
  ];
}

export function rotationMatrixToQuaternion(R: Matrix3): Quaternion {
  const trace = R[0] + R[4] + R[8];

  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return normalizeQuaternion({
      w: 0.25 * s,
      x: (R[7] - R[5]) / s,
      y: (R[2] - R[6]) / s,
      z: (R[3] - R[1]) / s,
    });
  }

  if (R[0] > R[4] && R[0] > R[8]) {
    const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2;
    return normalizeQuaternion({
      w: (R[7] - R[5]) / s,
      x: 0.25 * s,
      y: (R[1] + R[3]) / s,
      z: (R[2] + R[6]) / s,
    });
  }

  if (R[4] > R[8]) {
    const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2;
    return normalizeQuaternion({
      w: (R[2] - R[6]) / s,
      x: (R[1] + R[3]) / s,
      y: 0.25 * s,
      z: (R[5] + R[7]) / s,
    });
  }

  const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2;
  return normalizeQuaternion({
    w: (R[3] - R[1]) / s,
    x: (R[2] + R[6]) / s,
    y: (R[5] + R[7]) / s,
    z: 0.25 * s,
  });
}

export function transposeMatrix3(R: Matrix3): Matrix3 {
  return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
}

export function multiplyMatrix3Vec3(R: Matrix3, [x, y, z]: Vec3): Vec3 {
  return [
    R[0] * x + R[1] * y + R[2] * z,
    R[3] * x + R[4] * y + R[5] * z,
    R[6] * x + R[7] * y + R[8] * z,
  ];
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subtractVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scaleVec3([x, y, z]: Vec3, scale: number): Vec3 {
  return [x * scale, y * scale, z * scale];
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function normalizeVec3(vector: Vec3): Vec3 {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length < EPSILON) {
    return [0, 0, 0];
  }
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

export function poseToExtrinsic({ center, quaternion }: CameraPoseCv): CameraExtrinsicCv {
  const cameraToWorldRotationCv = quaternionToRotationMatrix(quaternion);
  const R = transposeMatrix3(cameraToWorldRotationCv);
  const rotatedCenter = multiplyMatrix3Vec3(R, center);
  const t: Vec3 = [-rotatedCenter[0], -rotatedCenter[1], -rotatedCenter[2]];

  return { R, t };
}

export function extrinsicToPose({ R, t }: CameraExtrinsicCv): CameraPoseCv {
  const cameraToWorldRotationCv = transposeMatrix3(R);
  const negatedT: Vec3 = [-t[0], -t[1], -t[2]];
  const center = multiplyMatrix3Vec3(cameraToWorldRotationCv, negatedT);
  const quaternion = rotationMatrixToQuaternion(cameraToWorldRotationCv);

  return { center, quaternion };
}

export function makeWorldToCameraCvMatrix({ R, t }: CameraExtrinsicCv): Matrix4 {
  return [
    R[0], R[1], R[2], t[0],
    R[3], R[4], R[5], t[1],
    R[6], R[7], R[8], t[2],
    0, 0, 0, 1,
  ];
}

export function makeCameraToWorldCvMatrix(extrinsic: CameraExtrinsicCv): Matrix4 {
  const { center } = extrinsicToPose(extrinsic);
  const cameraToWorldRotationCv = transposeMatrix3(extrinsic.R);
  return [
    cameraToWorldRotationCv[0],
    cameraToWorldRotationCv[1],
    cameraToWorldRotationCv[2],
    center[0],
    cameraToWorldRotationCv[3],
    cameraToWorldRotationCv[4],
    cameraToWorldRotationCv[5],
    center[1],
    cameraToWorldRotationCv[6],
    cameraToWorldRotationCv[7],
    cameraToWorldRotationCv[8],
    center[2],
    0,
    0,
    0,
    1,
  ];
}

export function makePoseQuaternionFromCameraAxes(
  cameraXAxisWorld: Vec3,
  cameraYAxisWorld: Vec3,
  cameraZAxisWorld: Vec3,
): Quaternion {
  const cameraToWorldRotationCv: Matrix3 = [
    cameraXAxisWorld[0],
    cameraYAxisWorld[0],
    cameraZAxisWorld[0],
    cameraXAxisWorld[1],
    cameraYAxisWorld[1],
    cameraZAxisWorld[1],
    cameraXAxisWorld[2],
    cameraYAxisWorld[2],
    cameraZAxisWorld[2],
  ];

  return rotationMatrixToQuaternion(cameraToWorldRotationCv);
}

export function lookAtCameraPoseCv(center: Vec3, target: Vec3, approximateWorldUp: Vec3 = [0, 1, 0]): CameraPoseCv {
  const cameraZAxisWorld = normalizeVec3(subtractVec3(target, center));
  const desiredDown = normalizeVec3(scaleVec3(approximateWorldUp, -1));
  let cameraXAxisWorld = normalizeVec3(crossVec3(desiredDown, cameraZAxisWorld));

  if (Math.hypot(...cameraXAxisWorld) < EPSILON) {
    cameraXAxisWorld = [1, 0, 0];
  }

  const cameraYAxisWorld = normalizeVec3(crossVec3(cameraZAxisWorld, cameraXAxisWorld));
  const quaternion = makePoseQuaternionFromCameraAxes(
    cameraXAxisWorld,
    cameraYAxisWorld,
    cameraZAxisWorld,
  );

  return { center, quaternion };
}
