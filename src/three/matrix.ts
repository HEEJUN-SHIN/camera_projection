import * as THREE from 'three';
import type { Matrix4 } from '../camera/types';

export function setThreeMatrix4FromRowMajor(target: THREE.Matrix4, source: Matrix4): THREE.Matrix4 {
  return target.set(
    source[0],
    source[1],
    source[2],
    source[3],
    source[4],
    source[5],
    source[6],
    source[7],
    source[8],
    source[9],
    source[10],
    source[11],
    source[12],
    source[13],
    source[14],
    source[15],
  );
}

export function makeThreeMatrix4FromRowMajor(source: Matrix4): THREE.Matrix4 {
  return setThreeMatrix4FromRowMajor(new THREE.Matrix4(), source);
}
