import * as THREE from 'three';
import { unprojectPixelToCameraRay } from '../camera/unprojection';
import type { Matrix3, Vec3 } from '../camera/types';
import { createLineSegments } from './ProjectionRayHelper';

export interface ImagePlaneWorldGeometry {
  corners: Vec3[];
  center: Vec3;
}

export function makeImagePlaneCameraPoints(
  K: Matrix3,
  width: number,
  height: number,
  distance: number,
): Vec3[] {
  const pixels = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ] as const;

  return pixels.map((pixel) => {
    const ray = unprojectPixelToCameraRay(pixel, K);
    const scale = distance / ray[2];
    return [ray[0] * scale, ray[1] * scale, distance] as Vec3;
  });
}

export function createImagePlaneMesh(cornersWorld: Vec3[]): THREE.Mesh {
  const vertices = new Float32Array([
    ...cornersWorld[0],
    ...cornersWorld[1],
    ...cornersWorld[2],
    ...cornersWorld[0],
    ...cornersWorld[2],
    ...cornersWorld[3],
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();

  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
}

export function createImagePlaneOutline(cornersWorld: Vec3[]): THREE.LineSegments {
  return createLineSegments(
    [
      [cornersWorld[0], cornersWorld[1]],
      [cornersWorld[1], cornersWorld[2]],
      [cornersWorld[2], cornersWorld[3]],
      [cornersWorld[3], cornersWorld[0]],
    ],
    0x38bdf8,
    0.95,
  );
}
