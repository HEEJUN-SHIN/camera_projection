import { getIntrinsicParameters } from './intrinsic';
import { normalizeVec3 } from './extrinsic';
import type { Matrix3, Vec2, Vec3 } from './types';

export function unprojectPixelToCameraRay(pixel: Vec2, K: Matrix3): Vec3 {
  const { fx, fy, cx, cy, skew } = getIntrinsicParameters(K);
  const y = (pixel[1] - cy) / fy;
  const x = (pixel[0] - cx - skew * y) / fx;
  return normalizeVec3([x, y, 1]);
}
