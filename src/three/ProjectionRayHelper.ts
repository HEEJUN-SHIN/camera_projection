import * as THREE from 'three';
import type { Vec3 } from '../camera/types';

const reusableStart = new THREE.Vector3();
const reusableEnd = new THREE.Vector3();

interface ArrowOptions {
  labelScale?: readonly [number, number];
  labelFontSize?: number;
}

export function createLineSegments(
  segments: Array<readonly [Vec3, Vec3]>,
  color: THREE.ColorRepresentation,
  opacity = 1,
): THREE.LineSegments {
  const vertices: number[] = [];
  for (const [start, end] of segments) {
    vertices.push(start[0], start[1], start[2], end[0], end[1], end[2]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    depthTest: true,
  });

  return new THREE.LineSegments(geometry, material);
}

export function createArrow(
  origin: Vec3,
  direction: Vec3,
  length: number,
  color: THREE.ColorRepresentation,
  label?: string,
  options: ArrowOptions = {},
): THREE.Group {
  const group = new THREE.Group();
  reusableStart.set(origin[0], origin[1], origin[2]);
  reusableEnd.set(direction[0], direction[1], direction[2]).normalize();
  const arrow = new THREE.ArrowHelper(reusableEnd, reusableStart, length, color, length * 0.18, length * 0.1);
  group.add(arrow);

  if (label) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 48;
    const context = canvas.getContext('2d');
    if (context) {
      context.font = `${options.labelFontSize ?? 24}px sans-serif`;
      context.fillStyle = '#f8fafc';
      context.strokeStyle = '#0f172a';
      context.lineWidth = 5;
      context.strokeText(label, 8, 32);
      context.fillText(label, 8, 32);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
      sprite.position.set(
        origin[0] + direction[0] * length * 1.1,
        origin[1] + direction[1] * length * 1.1,
        origin[2] + direction[2] * length * 1.1,
      );
      const [scaleX, scaleY] = options.labelScale ?? [0.32, 0.12];
      sprite.scale.set(scaleX, scaleY, 1);
      group.add(sprite);
    }
  }

  return group;
}
