import * as THREE from 'three';
import {
  extrinsicToPose,
  makeCameraToWorldCvMatrix,
  normalizeVec3,
  scaleVec3,
  subtractVec3,
  transposeMatrix3,
} from '../camera/extrinsic';
import { getIntrinsicParameters } from '../camera/intrinsic';
import { unprojectPixelToCameraRay } from '../camera/unprojection';
import type { CameraExtrinsicCv, Matrix3, Matrix4, Vec3 } from '../camera/types';
import { createImagePlaneMesh, createImagePlaneOutline, makeImagePlaneCameraPoints } from './ImagePlaneHelper';
import { createArrow, createLineSegments } from './ProjectionRayHelper';
import { setThreeMatrix4FromRowMajor } from './matrix';

export interface CameraRigHelperVisibility {
  cameraBody: boolean;
  lensFront: boolean;
  cvAxes: boolean;
  imagePlane: boolean;
  normalizedImagePlane: boolean;
  imageAxes: boolean;
  sensorPlane: boolean;
  sensorAxes: boolean;
  focalLength: boolean;
  frustum: boolean;
  rays: boolean;
}

export interface CameraRigHelperUpdate {
  K: Matrix3;
  width: number;
  height: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  focalLengthMm: number;
  near: number;
  far: number;
  extrinsic: CameraExtrinsicCv;
  visibility: CameraRigHelperVisibility;
}

const PHYSICAL_CAMERA_SCALE = 0.04;

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((entry) => entry.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

function addScaled(a: Vec3, b: Vec3, scale: number): Vec3 {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}

function add3(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  return [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]];
}

function worldPointFromCameraPoint(center: Vec3, cameraToWorldRotationCv: Matrix3, pointCameraCv: Vec3): Vec3 {
  const xAxisWorld: Vec3 = [cameraToWorldRotationCv[0], cameraToWorldRotationCv[3], cameraToWorldRotationCv[6]];
  const yAxisWorld: Vec3 = [cameraToWorldRotationCv[1], cameraToWorldRotationCv[4], cameraToWorldRotationCv[7]];
  const zAxisWorld: Vec3 = [cameraToWorldRotationCv[2], cameraToWorldRotationCv[5], cameraToWorldRotationCv[8]];
  return add3(
    addScaled(center, xAxisWorld, pointCameraCv[0]),
    scaleVec3(yAxisWorld, pointCameraCv[1]),
    scaleVec3(zAxisWorld, pointCameraCv[2]),
  );
}

function setHelperLayer(object: THREE.Object3D): void {
  object.traverse((child) => child.layers.set(1));
}

function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function makeImagePlaneCameraPoint(K: Matrix3, pixel: readonly [number, number], distance: number): Vec3 {
  const ray = unprojectPixelToCameraRay(pixel, K);
  const scale = distance / ray[2];
  return scaleVec3(ray, scale);
}

function addPlaneAxis(
  group: THREE.Group,
  origin: Vec3,
  endpoint: Vec3,
  length: number,
  color: THREE.ColorRepresentation,
  label: string,
): void {
  const direction = normalizeVec3(subtractVec3(endpoint, origin));
  group.add(createArrow(origin, direction, length, color, label, { labelFontSize: 18, labelScale: [0.1, 0.038] }));
}

export class CameraRigHelper {
  readonly group = new THREE.Group();

  constructor() {
    this.group.name = 'OpenCV camera rig helpers';
    this.group.layers.set(1);
  }

  update({
    K,
    width,
    height,
    sensorWidthMm,
    sensorHeightMm,
    focalLengthMm,
    near,
    far,
    extrinsic,
    visibility,
  }: CameraRigHelperUpdate): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      disposeObject(child);
    }

    const { center } = extrinsicToPose(extrinsic);
    const cameraToWorldRotationCv = transposeMatrix3(extrinsic.R);
    const cameraToWorldCv: Matrix4 = makeCameraToWorldCvMatrix(extrinsic);

    const bodyRig = new THREE.Group();
    bodyRig.name = 'Target camera body in OpenCV pose';
    bodyRig.matrixAutoUpdate = false;
    setThreeMatrix4FromRowMajor(bodyRig.matrix, cameraToWorldCv);
    const bodyBoxGeometry = new THREE.BoxGeometry(0.42, 0.24, 0.24);
    const body = new THREE.LineSegments(
      new THREE.EdgesGeometry(bodyBoxGeometry),
      new THREE.LineBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.9,
      }),
    );
    bodyBoxGeometry.dispose();
    body.position.set(0, 0, -0.16);
    const lensBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.12, 0.04, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
    );
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, 0, -0.02);
    const lensFront = new THREE.Mesh(
      new THREE.RingGeometry(0.085, 0.105, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    lensFront.position.set(0, 0, -0.002);
    const sensorWidth = Math.max(0.04, sensorWidthMm * PHYSICAL_CAMERA_SCALE);
    const sensorHeight = Math.max(0.04, sensorHeightMm * PHYSICAL_CAMERA_SCALE);
    const focalDistance = Math.max(0.02, focalLengthMm * PHYSICAL_CAMERA_SCALE);
    const sensorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(sensorWidth, sensorHeight),
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    sensorPlane.position.set(0, 0, -focalDistance);
    const halfSensorWidth = sensorWidth / 2;
    const halfSensorHeight = sensorHeight / 2;
    const sensorOutlineGeometry = new THREE.BufferGeometry();
    sensorOutlineGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -halfSensorWidth,
          -halfSensorHeight,
          0,
          halfSensorWidth,
          -halfSensorHeight,
          0,
          halfSensorWidth,
          -halfSensorHeight,
          0,
          halfSensorWidth,
          halfSensorHeight,
          0,
          halfSensorWidth,
          halfSensorHeight,
          0,
          -halfSensorWidth,
          halfSensorHeight,
          0,
          -halfSensorWidth,
          halfSensorHeight,
          0,
          -halfSensorWidth,
          -halfSensorHeight,
          0,
        ],
        3,
      ),
    );
    const sensorOutline = new THREE.LineSegments(
      sensorOutlineGeometry,
      new THREE.LineBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.95,
      }),
    );
    sensorOutline.position.copy(sensorPlane.position);
    if (visibility.cameraBody) {
      bodyRig.add(body);
    } else {
      disposeObject(body);
    }
    if (visibility.lensFront) {
      bodyRig.add(lensBarrel, lensFront);
    } else {
      disposeObject(lensBarrel);
      disposeObject(lensFront);
    }
    if (visibility.sensorPlane) {
      bodyRig.add(sensorPlane, sensorOutline);
    } else {
      disposeObject(sensorPlane);
      disposeObject(sensorOutline);
    }
    bodyRig.updateMatrixWorld(true);
    if (bodyRig.children.length > 0) {
      this.group.add(bodyRig);
    }

    const xAxisWorld: Vec3 = [cameraToWorldRotationCv[0], cameraToWorldRotationCv[3], cameraToWorldRotationCv[6]];
    const yAxisWorld: Vec3 = [cameraToWorldRotationCv[1], cameraToWorldRotationCv[4], cameraToWorldRotationCv[7]];
    const zAxisWorld: Vec3 = [cameraToWorldRotationCv[2], cameraToWorldRotationCv[5], cameraToWorldRotationCv[8]];
    if (visibility.cvAxes) {
      this.group.add(createArrow(center, xAxisWorld, 0.8, 0xef4444, '+Xcv'));
      this.group.add(createArrow(center, yAxisWorld, 0.8, 0x22c55e, '+Ycv'));
      this.group.add(createArrow(center, zAxisWorld, 1.05, 0x3b82f6, '+Zcv'));
    }
    if (visibility.focalLength) {
      this.group.add(
        createArrow(
          center,
          [-zAxisWorld[0], -zAxisWorld[1], -zAxisWorld[2]],
          focalDistance,
          0xfacc15,
          `f=${focalLengthMm.toFixed(1)}mm`,
          { labelFontSize: 18, labelScale: [0.12, 0.045] },
        ),
      );
    }
    if (visibility.sensorAxes) {
      const sensorCenterWorld = worldPointFromCameraPoint(center, cameraToWorldRotationCv, [0, 0, -focalDistance]);
      const sensorAxisLength = Math.max(0.08, Math.min(sensorWidth, sensorHeight) * 0.45);
      this.group.add(createArrow(sensorCenterWorld, xAxisWorld, sensorAxisLength, 0xef4444, '+xs', {
        labelFontSize: 18,
        labelScale: [0.1, 0.038],
      }));
      this.group.add(createArrow(sensorCenterWorld, yAxisWorld, sensorAxisLength, 0x22c55e, '+ys', {
        labelFontSize: 18,
        labelScale: [0.1, 0.038],
      }));
    }

    const imagePlaneDistance = near;
    const normalizedImagePlaneDistance = 1;
    const frustumDistance = far;
    const imagePlaneCornersWorld = makeImagePlaneCameraPoints(K, width, height, imagePlaneDistance).map((point) =>
      worldPointFromCameraPoint(center, cameraToWorldRotationCv, point),
    );
    const normalizedImagePlaneCornersWorld = makeImagePlaneCameraPoints(
      K,
      width,
      height,
      normalizedImagePlaneDistance,
    ).map((point) => worldPointFromCameraPoint(center, cameraToWorldRotationCv, point));
    const frustumCornersWorld = makeImagePlaneCameraPoints(K, width, height, frustumDistance).map((point) =>
      worldPointFromCameraPoint(center, cameraToWorldRotationCv, point),
    );

    if (visibility.imagePlane) {
      this.group.add(createImagePlaneMesh(imagePlaneCornersWorld));
      this.group.add(createImagePlaneOutline(imagePlaneCornersWorld));
    }
    if (visibility.normalizedImagePlane) {
      this.group.add(createImagePlaneMesh(normalizedImagePlaneCornersWorld, 0x14b8a6, 0.12));
      this.group.add(createImagePlaneOutline(normalizedImagePlaneCornersWorld, 0x14b8a6, 0.9));
    }
    if (visibility.frustum) {
      this.group.add(
        createLineSegments(
          [
            [imagePlaneCornersWorld[0], frustumCornersWorld[0]],
            [imagePlaneCornersWorld[1], frustumCornersWorld[1]],
            [imagePlaneCornersWorld[2], frustumCornersWorld[2]],
            [imagePlaneCornersWorld[3], frustumCornersWorld[3]],
            [frustumCornersWorld[0], frustumCornersWorld[1]],
            [frustumCornersWorld[1], frustumCornersWorld[2]],
            [frustumCornersWorld[2], frustumCornersWorld[3]],
            [frustumCornersWorld[3], frustumCornersWorld[0]],
          ],
          0xf59e0b,
          0.9,
        ),
      );
    }

    const { cx, cy } = getIntrinsicParameters(K);
    const principalRay = unprojectPixelToCameraRay([cx, cy], K);
    if (visibility.imageAxes) {
      const axisPixelStep = Math.max(1, Math.min(width, height) * 0.1);
      const planeWidth = distance3(imagePlaneCornersWorld[0], imagePlaneCornersWorld[1]);
      const planeHeight = distance3(imagePlaneCornersWorld[1], imagePlaneCornersWorld[2]);
      const imageAxisLength = Math.max(0.08, Math.min(planeWidth, planeHeight) * 0.22);
      const axisOriginWorld = worldPointFromCameraPoint(
        center,
        cameraToWorldRotationCv,
        makeImagePlaneCameraPoint(K, [cx, cy], imagePlaneDistance),
      );
      const uEndpointWorld = worldPointFromCameraPoint(
        center,
        cameraToWorldRotationCv,
        makeImagePlaneCameraPoint(K, [cx + axisPixelStep, cy], imagePlaneDistance),
      );
      const vEndpointWorld = worldPointFromCameraPoint(
        center,
        cameraToWorldRotationCv,
        makeImagePlaneCameraPoint(K, [cx, cy + axisPixelStep], imagePlaneDistance),
      );
      addPlaneAxis(this.group, axisOriginWorld, uEndpointWorld, imageAxisLength, 0xef4444, '+u');
      addPlaneAxis(this.group, axisOriginWorld, vEndpointWorld, imageAxisLength, 0x22c55e, '+v');
    }
    const principalRayWorld = worldPointFromCameraPoint(
      center,
      cameraToWorldRotationCv,
      scaleVec3(principalRay, frustumDistance),
    );
    const cornerRayWorld = frustumCornersWorld;
    if (visibility.rays) {
      this.group.add(createLineSegments([[center, principalRayWorld]], 0xffffff, 1));
      this.group.add(
        createLineSegments(
          cornerRayWorld.map((corner) => [center, corner] as const),
          0xa78bfa,
          0.7,
        ),
      );
    }

    setHelperLayer(this.group);
  }
}
