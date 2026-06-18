import * as THREE from 'three';
import { makeOpenCvToWebGlViewMatrix, makeWebGLProjectionFromK } from '../camera/projection';
import type { Matrix3, Vec3 } from '../camera/types';
import { setThreeMatrix4FromRowMajor } from './matrix';

export interface CalibratedCameraUpdate {
  K: Matrix3;
  width: number;
  height: number;
  near: number;
  far: number;
  R: Matrix3;
  t: Vec3;
}

export class CalibratedCamera extends THREE.Camera {
  readonly isCalibratedCamera = true;
  logicalWidth = 1280;
  logicalHeight = 720;
  near = 0.1;
  far = 30;

  constructor() {
    super();
    this.matrixAutoUpdate = false;
    this.layers.set(0);
  }

  updateFromOpenCvCalibration({
    K,
    width,
    height,
    near,
    far,
    R,
    t,
  }: CalibratedCameraUpdate): void {
    this.logicalWidth = width;
    this.logicalHeight = height;
    this.near = near;
    this.far = far;

    const projectionGl = makeWebGLProjectionFromK(K, width, height, near, far);
    const viewGl = makeOpenCvToWebGlViewMatrix(R, t);

    setThreeMatrix4FromRowMajor(this.projectionMatrix, projectionGl);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();

    setThreeMatrix4FromRowMajor(this.matrixWorldInverse, viewGl);
    this.matrixWorld.copy(this.matrixWorldInverse).invert();
    this.matrix.copy(this.matrixWorld);
    this.position.setFromMatrixPosition(this.matrixWorld);
    this.quaternion.setFromRotationMatrix(this.matrixWorld);
    this.updateMatrixWorld(true);
  }
}
