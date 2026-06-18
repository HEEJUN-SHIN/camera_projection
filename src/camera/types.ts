export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

export type Matrix3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export type Matrix4 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface Quaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface IntrinsicParameters {
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  skew: number;
}

export interface CameraPoseCv {
  center: Vec3;
  quaternion: Quaternion;
}

export interface CameraExtrinsicCv {
  R: Matrix3;
  t: Vec3;
}

export interface ProjectedPixel {
  pixel: Vec2;
  cameraCoordinate: Vec3;
  normalized: Vec2;
  behindCamera: boolean;
}
