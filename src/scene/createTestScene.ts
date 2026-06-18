import * as THREE from 'three';
import type { Vec3 } from '../camera/types';
import { createArrow } from '../three/ProjectionRayHelper';

export interface TestPoint {
  id: string;
  label: string;
  world: Vec3;
  color: number;
}

export interface TestScene {
  scene: THREE.Scene;
}

function setLayerRecursive(object: THREE.Object3D, layer: number): void {
  object.traverse((child) => child.layers.set(layer));
}

function makeCheckerboard(rows: number, columns: number, squareSize: number): THREE.Group {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, side: THREE.DoubleSide });
  const light = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, side: THREE.DoubleSide });

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const square = new THREE.Mesh(
        new THREE.PlaneGeometry(squareSize, squareSize),
        (row + column) % 2 === 0 ? light : dark,
      );
      square.position.set(
        (column - columns / 2 + 0.5) * squareSize,
        (rows / 2 - row - 0.5) * squareSize,
        0,
      );
      group.add(square);
    }
  }

  group.name = 'Asymmetric calibration board';
  return group;
}

function makeWorldAxesHelper(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'World axes helper';
  group.add(createArrow([0, 0, 0], [1, 0, 0], 2.2, 0xef4444, '+Xw'));
  group.add(createArrow([0, 0, 0], [0, 1, 0], 2.2, 0x22c55e, '+Yw'));
  group.add(createArrow([0, 0, 0], [0, 0, 1], 2.2, 0x3b82f6, '+Zw'));
  setLayerRecursive(group, 1);
  return group;
}

export function createTestScene(): TestScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const ambient = new THREE.HemisphereLight(0xe0f2fe, 0x1f2937, 1.65);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 6, 5);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x93c5fd, 1.1);
  fill.position.set(-3, 3, 2);
  scene.add(fill);

  const grid = new THREE.GridHelper(12, 12, 0x64748b, 0x334155);
  grid.name = 'Grid floor';
  scene.add(grid);

  scene.add(makeWorldAxesHelper());

  const redBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.9, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }),
  );
  redBox.position.set(-1.35, 0.45, -0.35);
  redBox.rotation.y = 0.35;
  scene.add(redBox);

  const blueSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 32, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.05, roughness: 0.4 }),
  );
  blueSphere.position.set(1.1, 0.35, -1.65);
  scene.add(blueSphere);

  const greenCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.85, 28),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.52 }),
  );
  greenCone.position.set(0.2, 0.86, -2.9);
  greenCone.rotation.z = -0.18;
  scene.add(greenCone);

  const violetCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.82, 32),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.48 }),
  );
  violetCylinder.position.set(1.8, 0.41, -4.25);
  violetCylinder.rotation.z = 0.16;
  scene.add(violetCylinder);

  const board = makeCheckerboard(5, 8, 0.18);
  board.position.set(-1.02, 0.9, -0.95);
  board.rotation.y = 0.12;
  scene.add(board);

  return { scene };
}
