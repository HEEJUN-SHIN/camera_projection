# Camera and Projection Conventions

This MVP treats the OpenCV pinhole camera model as the source of truth. Three.js is used as a renderer, so all data passed to the renderer is converted explicitly from OpenCV camera coordinates into WebGL camera coordinates.

## OpenCV Camera Coordinates

OpenCV camera space is right-handed:

- `+X` points right in the image.
- `+Y` points down in the image.
- `+Z` points forward through the lens.

Image coordinates use a top-left origin:

- `u` increases to the right.
- `v` increases downward.

The intrinsic matrix is:

```text
K = [ fx  skew  cx
      0   fy    cy
      0   0     1  ]
```

For a camera-space point `Pc = [x, y, z]`, the pixel projection is:

```text
u = fx * x / z + skew * y / z + cx
v = fy * y / z + cy
```

`fx` and `fy` are focal lengths in pixels, `cx` and `cy` are the principal point in pixels, and `skew` shears the image axes.

## R, t, and Camera Center

The extrinsic block `[R | t]` is world-to-camera:

```text
Pc = R * Pw + t
```

`t` is not the camera position. It is the world origin expressed in the camera frame after rotation.

The camera center `C` in world coordinates satisfies:

```text
t = -R * C
C = -R^T * t
```

The UI stores pose as a camera center plus a camera-to-world quaternion. The math core converts that pose into OpenCV `[R | t]` before projection.

## Three.js and WebGL Camera Coordinates

Three.js cameras look down local `-Z`, with local `+Y` upward. OpenCV cameras look down `+Z`, with `+Y` downward. This app converts OpenCV camera coordinates into WebGL camera coordinates with:

```text
cameraCvToCameraGl = diag(1, -1, -1, 1)
```

So:

```text
xgl =  xcv
ygl = -ycv
zgl = -zcv
```

The WebGL view matrix is:

```text
worldToCameraGl = cameraCvToCameraGl * worldToCameraCv
```

Expanded from OpenCV `R` and `t`:

```text
[  R0   R1   R2   tx  ]
[ -R3  -R4  -R5  -ty  ]
[ -R6  -R7  -R8  -tz  ]
[  0    0    0    1   ]
```

## K to WebGL Projection

The app does not derive projection from only a field of view and aspect ratio. It builds the WebGL projection matrix directly from `K`, logical image `width`, logical image `height`, `near`, and `far`.

For row-major notation:

```text
[ 2fx/w  -2skew/w  1 - 2cx/w       0              ]
[ 0       2fy/h     2cy/h - 1       0              ]
[ 0       0        -(far+near)/(far-near)  -2farnear/(far-near) ]
[ 0       0        -1               0              ]
```

The CPU projection and WebGL projection are tested against each other by converting WebGL clip-space coordinates back to pixel coordinates:

```text
u = (ndc.x + 1) * width / 2
v = (1 - ndc.y) * height / 2
```

## Image Plane, Near Plane, and Far Plane

The image plane helper in the Observer View is an educational drawing placed at a convenient distance in front of the camera. Moving that helper does not change the intrinsic model.

The near and far planes are clipping planes used by WebGL depth mapping. They decide what the renderer can see and how depth is distributed, but they are not the OpenCV image plane.

The Camera Image View is rendered into a `WebGLRenderTarget` whose pixel size matches the logical camera resolution. CSS may resize that view on screen, but it does not change `K`.
