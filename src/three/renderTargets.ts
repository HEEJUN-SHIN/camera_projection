import * as THREE from 'three';

export function createOrResizeRenderTarget(
  current: THREE.WebGLRenderTarget | undefined,
  width: number,
  height: number,
): THREE.WebGLRenderTarget {
  const targetWidth = Math.max(1, Math.round(width));
  const targetHeight = Math.max(1, Math.round(height));

  if (!current) {
    const renderTarget = new THREE.WebGLRenderTarget(targetWidth, targetHeight, {
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      colorSpace: THREE.SRGBColorSpace,
    });
    renderTarget.texture.name = 'Target calibrated camera image';
    return renderTarget;
  }

  if (current.width !== targetWidth || current.height !== targetHeight) {
    current.setSize(targetWidth, targetHeight);
  }

  return current;
}
