# Camera Calibration Visualizer

First MVP of a browser-based educational tool for understanding how OpenCV pinhole camera calibration parameters map to Three.js/WebGL rendering.

## Run

```bash
npm install
npm run dev
```

Open the local Vite URL printed by the dev server.

Run tests with:

```bash
npm test
```

## What It Demonstrates

- OpenCV-style intrinsics `K = [fx skew cx; 0 fy cy; 0 0 1]`
- OpenCV world-to-camera extrinsics `[R | t]`
- Why `t` is not the camera position
- Conversion from OpenCV camera space `(+X right, +Y down, +Z forward)` to Three.js/WebGL camera space `(+X right, +Y up, -Z forward)`
- A calibrated WebGL projection matrix built from `K`, image size, near, and far
- CPU-projected marker positions over the target camera render
- Separate Observer View and Camera Image View using a single `WebGLRenderer`

## MVP Controls

The left panel edits logical image size, `fx`, `fy`, `cx`, `cy`, `skew`, near/far clipping, camera center, and Euler pose controls backed by an internal quaternion. Presets cover centered, wide-angle, telephoto, shifted principal point, non-square pixels, skew, and a dolly/zoom comparison.

Camera Image View shows the rendered target camera image by default. Principal point and selected-point projection markers are available as debug overlays in the left panel; they are not 3D scene objects.

## Project Structure

```text
src/camera/       Pure OpenCV and projection math
src/three/        Three.js calibrated camera, render targets, and helpers
src/scene/        Asymmetric test scene and fixed test points
src/ui/           Plain DOM panels and inspectors
src/tests/        Vitest coverage for projection and pose conversion
docs/             Coordinate and projection convention notes
```

Lens distortion is intentionally out of scope for this MVP.
