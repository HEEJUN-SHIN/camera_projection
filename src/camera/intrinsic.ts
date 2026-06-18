import type { IntrinsicParameters, Matrix3 } from './types';

export function makeIntrinsicMatrix({
  fx,
  fy,
  cx,
  cy,
  skew,
}: IntrinsicParameters): Matrix3 {
  return [fx, skew, cx, 0, fy, cy, 0, 0, 1];
}

export function getIntrinsicParameters(K: Matrix3): IntrinsicParameters {
  return {
    fx: K[0],
    skew: K[1],
    cx: K[2],
    fy: K[4],
    cy: K[5],
  };
}

export function scaleIntrinsicMatrix(K: Matrix3, scaleX: number, scaleY = scaleX): Matrix3 {
  const { fx, fy, cx, cy, skew } = getIntrinsicParameters(K);
  return makeIntrinsicMatrix({
    fx: fx * scaleX,
    fy: fy * scaleY,
    cx: cx * scaleX,
    cy: cy * scaleY,
    skew: skew * scaleX,
  });
}
