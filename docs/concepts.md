# 카메라 캘리브레이션 개념 정리

이 노트는 카메라 캘리브레이션의 기본 수학 개념을 정리한 문서입니다.

## 좌표계

World coordinate는 3D 장면 전체에서 고정된 기준 좌표계입니다.

OpenCV camera coordinate는 카메라에 붙어 있는 로컬 좌표계입니다.

- `+Xcv`: 이미지의 오른쪽 방향
- `+Ycv`: 이미지의 아래쪽 방향
- `+Zcv`: 렌즈 앞쪽, 카메라가 바라보는 방향

Camera Pose 편집기의 위치값은 world coordinate 기준의 카메라 중심입니다.

```text
Cw = (Cw.x, Cw.y, Cw.z)
```

## Camera Pose, R, t

카메라 pose는 보통 다음 값으로 생각할 수 있습니다.

```text
world coordinate 기준 카메라 중심 Cw
yaw / pitch / roll 로 표현한 카메라 방향
```

OpenCV extrinsic은 world 좌표의 점을 camera 좌표로 바꾸는 변환입니다.

```text
Pc = R * Pw + t
```

여기서 `t`는 카메라 위치가 아닙니다. `t`는 카메라 위치와 회전이 함께 반영된 값입니다.

```text
t = -R * Cw
Cw = -R^T * t
```

그래서 `Cw`는 world 기준 카메라 위치이고, `t`는 OpenCV extrinsic translation입니다.

## Intrinsic Matrix K

OpenCV intrinsic matrix는 다음 형태입니다.

```text
K = [ fx  skew  cx
      0   fy    cy
      0   0     1  ]
```

camera coordinate의 점이 다음과 같을 때:

```text
Pc = (X, Y, Z)
```

픽셀 좌표는 다음처럼 계산됩니다.

```text
u = fx * X/Z + skew * Y/Z + cx
v = fy * Y/Z + cy
```

`fx`, `fy`는 픽셀 단위의 focal length입니다.

`cx`, `cy`는 principal point입니다.

`skew`는 이미지 축이 완전히 직교하지 않을 때 쓰는 항입니다.

## 픽셀 Focal Length와 물리 Focal Length

OpenCV의 `fx`, `fy`는 픽셀 단위 focal length입니다.

실제 카메라 렌즈의 focal length는 보통 mm 단위로 말합니다.

센서의 물리 크기를 알고 있으면 두 값을 서로 바꿀 수 있습니다.

이 물리 값들은 OpenCV intrinsic matrix `K`에 직접 들어가는 원소는 아닙니다.

대신 물리 카메라 모델을 통해 `fx`, `fy`를 계산하거나 해석하는 데 쓰는 보조 값입니다.

```text
focal_mm_x = fx * sensor_width_mm / image_width_px
focal_mm_y = fy * sensor_height_mm / image_height_px
```

반대로 물리 focal length에서 픽셀 focal length를 계산하면 다음과 같습니다.

```text
fx = focal_mm * image_width_px  / sensor_width_mm
fy = focal_mm * image_height_px / sensor_height_mm
```

센서 위의 픽셀 하나가 차지하는 물리 크기도 같은 값들로 계산할 수 있습니다.

```text
pixel_width_um  = sensor_width_mm  * 1000 / image_width_px
pixel_height_um = sensor_height_mm * 1000 / image_height_px
```

이 값은 센서와 이미지 해상도에서 계산되는 파생값입니다.

예를 들어 이 앱의 기본값은 다음 관계를 사용합니다.

```text
image = 1280 x 720 px
sensor = 6.4 x 3.6 mm
focal = 4.5 mm

fx = 4.5 * 1280 / 6.4 = 900
fy = 4.5 * 720  / 3.6 = 900

pixel size = 5.0 um x 5.0 um
```

## Focal Length와 Field of View

`fx`, `fy`는 픽셀 단위 focal length입니다.

이미지 크기가 고정되어 있으면 focal length와 FOV는 서로 변환 가능합니다.

```text
FOVx = 2 * atan(width  / (2 * fx))
FOVy = 2 * atan(height / (2 * fy))
```

반대로 FOV에서 focal length를 구하면 다음과 같습니다.

```text
fx = width  / (2 * tan(FOVx / 2))
fy = height / (2 * tan(FOVy / 2))
```

`fx`를 바꾸면 같은 이미지 크기에서 `FOVx`가 바뀝니다.

반대로 `FOVx`를 정하면 `fx`를 계산할 수 있습니다.

`fy`와 `FOVy`도 같은 관계입니다.

## Principal Point

`cx`, `cy`는 principal point의 픽셀 좌표입니다.

이미지 중심에 principal point가 있는 일반적인 경우는 다음과 같습니다.

```text
cx = width / 2
cy = height / 2
```

`cx`, `cy`가 이미지 중심에서 벗어나면 optical axis가 이미지 중앙이 아닌 곳에 투영됩니다.

## Skew

`skew`는 intrinsic matrix의 `K[0,1]` 항입니다.

이 값이 있으면 `u` 좌표가 `Y/Z`에도 영향을 받습니다.

```text
u = fx * X/Z + skew * Y/Z + cx
```

대부분의 일반적인 카메라에서는 다음 값을 씁니다.

```text
skew = 0
```

`skew`가 0이 아니라는 것은 이미지 x축과 y축이 완전히 직교하지 않는 경우를 의미합니다.

## Near와 Far

`Near`, `Far`는 WebGL 렌더링에서 쓰는 clipping depth입니다.

OpenCV camera coordinate의 `+Zcv` 방향 깊이 기준입니다.

렌더링되는 점은 다음 조건을 만족해야 합니다.

```text
near <= Pc.z <= far
```

`Near`, `Far`는 renderer가 어떤 깊이 범위까지 그릴지 정합니다.

하지만 OpenCV intrinsic matrix 자체를 바꾸는 값은 아닙니다.

## Optical Center와 Image Plane

Pinhole camera model에서 projection ray들은 optical center에서 만납니다.

```text
camera coordinate origin = optical center = projection ray들이 모이는 점
```

수학적으로 image plane은 projection을 설명하기 위한 평면입니다.

물리 카메라의 실제 센서 위치와 반드시 같은 뜻은 아닙니다.

Normalized image plane은 OpenCV projection에서 자주 쓰는 `Zcv = 1` 평면입니다.

camera coordinate의 점이 다음과 같을 때:

```text
Pc = (X, Y, Z)
```

normalized image coordinate는 다음처럼 계산됩니다.

```text
x = X / Z
y = Y / Z
```

즉 normalized image plane 위의 점은 다음과 같이 볼 수 있습니다.

```text
(x, y, 1)
```

그 다음 intrinsic matrix `K`가 이 normalized coordinate를 pixel coordinate로 바꿉니다.

```text
u = fx * x + skew * y + cx
v = fy * y + cy
```

이 앱에서 파란 image plane은 `near` clipping plane이고, 청록 normalized image plane은 `Zcv = 1` 평면입니다.

Image plane 위의 `+u`, `+v` 축은 pixel coordinate의 증가 방향을 뜻합니다.

```text
+u: 이미지 오른쪽
+v: 이미지 아래쪽
```

Sensor plane 위의 `+xs`, `+ys` 축은 물리 센서 위의 대응 방향입니다.

이 앱에서는 OpenCV 관례에 맞춰 `+xs`는 이미지 오른쪽, `+ys`는 이미지 아래쪽에 대응되도록 표시합니다.
