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
