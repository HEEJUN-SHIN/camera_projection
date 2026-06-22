# 앱 디자인 노트

이 노트는 이 visualizer가 내부적으로 어떻게 화면을 만들고, helper들을 어떤 기준으로 그리는지 정리한 문서입니다.

## 화면 구성

앱 shell은 lab을 하나씩 mount하는 구조입니다.

현재 등록된 lab은 `Camera Projection Lab`과 `Render Lab`입니다.

앞으로 projection distortion, 3DGS 관련 시각화 같은 lab을 같은 방식으로 추가할 수 있습니다.

각 lab은 자기 canvas/view/control을 만들고, lab이 바뀔 때는 `dispose()`로 렌더 루프와 WebGL 리소스를 정리합니다. Shell은 전환할 때 stage, controls, header actions, overlay mount를 비운 뒤 다음 lab을 새로 mount합니다.

Lab 전환은 앱 좌상단의 `Change Lab` 메뉴에서 수행합니다. 아래 control panel의 header는 현재 lab 제목과 lab-specific action만 담당합니다.

Camera Projection Lab은 크게 세 영역으로 구성됩니다.

- Observer View: 카메라, frustum, world object, helper를 외부 시점에서 보는 화면
- Camera Image View: 설정된 카메라가 실제로 보는 렌더링 결과
- Camera Projection Controls: 물리 카메라, intrinsics, rendering, pose, point, matrix 값을 수정하고 확인하는 패널

Observer View는 이해를 돕기 위한 시각화 화면입니다.

Camera Image View는 실제 calibrated camera로 scene을 렌더링한 결과입니다.

Camera Projection Controls는 성격이 다른 값을 분리해서 보여줍니다.

- Physical Camera: 센서 크기와 mm 단위 focal length
- OpenCV Intrinsics: `K`와 관련된 픽셀 단위 값과 이미지 크기
- Rendering / Clipping: WebGL clipping에 쓰는 `near`, `far`
- Camera Pose (World): world 기준 카메라 위치와 회전
- Point Inspector: world point와 projection 검사
- Matrix Inspector: 계산된 행렬 확인

Render Lab은 같은 split view 구성을 사용하지만 목적이 다릅니다.

- Observer View: 렌더링 대상 scene과 calibrated camera helper 확인
- Camera Image View: 선택한 render mode의 결과 확인
- Render Lab Controls: render mode, scene display option, camera, pipeline, pixel inspector 확인

Render Lab의 render mode는 실제 렌더링 백엔드를 기준으로 나뉩니다.

- `WebGL Reference`: calibrated WebGL camera가 만든 기준 이미지
- `CPU Raster`: 같은 scene을 CPU에서 직접 projection/raster/depth/color buffer로 그린 이미지

`CPU Raster`를 선택하면 별도의 pipeline visualization으로 내부 단계를 확인합니다. CPU structure 단계는 WebGL 결과 위에 겹쳐 그리지 않고 독립된 CPU 시각화 화면으로 표시합니다.

- `Vertex Projection`: mesh vertex를 직접 `Pw -> Pc -> u, v`로 투영한 뒤 vertex 위치만 표시
- `Frustum Clipping`: projected triangle을 WebGL과 같은 homogeneous clip volume에 맞춰 자르고 새 clip vertex를 표시
- `Triangle Assembly`: clipping 이후 polygon을 triangle fan으로 다시 나누고 wireframe으로 연결
- `Coverage / Barycentric`: triangle 내부 픽셀의 barycentric weight를 RGB로 시각화
- `Depth Buffer`: z-buffer에 남은 visible depth를 grayscale로 시각화
- `Final Color Buffer`: CPU에서 triangle 내부를 material color로 직접 채운 최종 결과

이 구조에서 WebGL과 직접 비교하는 최종 CPU 이미지는 `Final Color Buffer`입니다.

CPU Raster에서는 선택적으로 pixel grid와 pixel center overlay를 켤 수 있습니다.

- `Pixel grid`: logical image pixel 경계선을 실제 1픽셀 단위로 표시
- `Pixel centers`: rasterizer가 검사하는 `(x + 0.5, y + 0.5)` sample point를 표시

고해상도에서는 화면이 지나치게 무거워지지 않도록 center dot만 일정 간격으로 샘플링합니다.

Pixel Inspector는 hover 중인 픽셀을 계속 샘플링하고, 클릭하면 같은 logical pixel을 고정합니다. CPU buffer 단계에서는 선택된 픽셀에 대해 source triangle, clipping 이후 vertex 수, 생성된 clip vertex 수, barycentric weight, depth test 결과, 최종 color write를 표시합니다.

현재 v1 구현은 다음을 처리합니다.

- material color 기반 flat color
- homogeneous frustum clipping
- triangle bounding box scan
- clipped triangle assembly visualization
- barycentric inside test
- camera z 기반 z-buffer
- depth buffer grayscale visualization
- barycentric weight RGB visualization
- actual pixel grid and sampled pixel-center overlays
- selected pixel CPU pipeline trace

아직 처리하지 않는 항목은 lighting, texture, transparency, MSAA입니다.

`Vertex Projection`, `Frustum Clipping`, `Triangle Assembly`, `Depth Buffer`, `Barycentric`은 독립 렌더러가 아니라 같은 CPU raster pipeline의 중간 계산을 교육용으로 드러내는 단계입니다.

## 렌더링 파이프라인

Camera Projection Lab은 전체 rasterizer를 직접 구현하지 않습니다.

카메라 수식은 직접 만들고, 실제 mesh rasterization은 Three.js와 WebGL에 맡깁니다.

Render Lab의 `CPU Raster` 모드는 교육용 subset rasterizer를 직접 구현합니다. 같은 scene mesh를 projection, clipping, triangle assembly, coverage, z-buffer, color buffer 단계로 처리하지만 lighting, texture, transparency, MSAA까지 재현하는 full renderer는 아닙니다.

한 점의 projection은 개념적으로 다음 흐름입니다.

```text
3D world point Pw
  -> OpenCV extrinsic [R | t]
  -> camera coordinate Pc
  -> OpenCV K 기반 projection
  -> WebGL clip space
  -> GPU rasterization
  -> Camera Image View texture
```

CPU에서 검사점 하나를 계산할 때는 OpenCV 수식을 직접 씁니다.

```text
Pc = R * Pw + t

u = fx * X/Z + skew * Y/Z + cx
v = fy * Y/Z + cy
```

Camera Projection Lab에서 mesh 전체를 그릴 때는 모든 픽셀을 CPU에서 직접 칠하지 않습니다.

대신 같은 결과가 나오도록 OpenCV `K`, `R`, `t`를 WebGL camera matrix로 변환합니다.

```text
clip = ProjectionFromK * ViewFromOpenCV * Pw
```

그 다음 WebGL pipeline이 perspective divide와 rasterization을 수행합니다.

```text
ndc = clip.xyz / clip.w

screen.x = (ndc.x + 1) * width / 2
screen.y = (1 - ndc.y) * height / 2
```

정리하면 다음과 같습니다.

- `R`, `t`, `K`, projection matrix 변환은 앱 코드에서 수식으로 구현
- object surface가 실제 픽셀로 칠해지는 과정은 WebGL/GPU가 처리
- Point Inspector의 `u, v`는 같은 OpenCV 수식을 CPU에서 한 점에 대해 계산한 검증값

## Render Target

Camera Image View는 target camera가 scene을 바로 화면에 그린 것이 아닙니다.

먼저 logical camera resolution에 맞는 `WebGLRenderTarget`에 렌더링합니다.

```text
render target size = width x height
```

그 texture를 Camera Image View 영역에 맞춰 다시 표시합니다.

이때 CSS 화면 크기는 달라질 수 있지만, `K`와 logical image size는 그대로 유지됩니다.

## Near / Far와 Helper Plane

Camera Image View의 clipping은 WebGL projection matrix의 `near`, `far`를 사용합니다.

이 값들은 OpenCV intrinsic matrix `K`의 원소가 아니므로 Rendering / Clipping 패널에서 수정합니다.

Observer View의 파란 image plane은 실제 near clipping plane 위치에 그립니다.

```text
blue image plane = Pc.z = near
orange frustum end = Pc.z = far
```

그래서 `Near`를 키우면 파란 plane이 카메라에서 멀어지고 커집니다.

같은 FOV에서 더 먼 plane을 그리면 가로/세로 크기가 커지기 때문입니다.

object가 near plane보다 카메라에 가까워지면 Camera Image View에서 잘립니다.

## Observer Helper

Observer View의 카메라 body와 lens front는 물리적으로 정확한 카메라 모델이 아닙니다.

방향과 pose를 읽기 쉽게 보여주는 helper입니다.

중요한 기준점은 ray들이 모이는 optical center입니다.

```text
camera coordinate origin = optical center
```

렌즈 front는 `+Zcv` 방향을 쉽게 읽기 위한 시각적 표시입니다.

Observer View 오른쪽 위의 Helpers 패널에서 각 helper를 개별적으로 켜고 끌 수 있습니다.

Image axes는 파란 image plane 위에 그려지는 `+u`, `+v` 방향입니다.

축의 원점은 principal point ray가 near image plane과 만나는 지점입니다.

Normalized plane은 OpenCV normalized image coordinate를 보여주기 위한 `Zcv = 1` 평면입니다.

near image plane과 달리 clipping 값을 뜻하지 않고, `x = X/Z`, `y = Y/Z`가 놓이는 수학적 기준 평면입니다.

## Physical Sensor Helper

Observer View에는 물리 센서 helper도 함께 그립니다.

기본값은 다음과 같습니다.

```text
sensor = 6.4 x 3.6 mm
focal = 4.5 mm
pixel size = 5.0 x 5.0 um
```

이 값은 기본 OpenCV intrinsic과 맞춰져 있습니다.

```text
image = 1280 x 720 px
fx = 900
fy = 900
```

센서 helper는 optical center 뒤쪽, 즉 camera coordinate의 `-Zcv` 방향에 놓입니다.

```text
sensor plane position = -focal_mm
```

화면에서 너무 작게 보이지 않도록 mm 값을 world unit으로 축소 변환해서 표시합니다.

```text
display scale = 0.04 world unit / mm
```

따라서 sensor plane과 focal length 표시는 실제 렌더링 projection을 바꾸는 물체가 아니라, 물리 카메라 개념을 읽기 위한 helper입니다.

Physical Camera 패널의 pixel size는 직접 수정하는 값이 아니라 센서 크기와 이미지 해상도에서 계산되는 read-only 값입니다.

기존 파란 image plane은 `near` clipping plane이고, 분홍 sensor plane은 물리 센서입니다.

두 평면은 의미가 다릅니다.

Sensor axes는 분홍 sensor plane 위에 그려지는 `+xs`, `+ys` 방향입니다.

이 방향은 image coordinate의 오른쪽/아래쪽 방향과 대응되도록 OpenCV camera-local `+Xcv`, `+Ycv`와 같은 방향으로 표시합니다.

## Point Inspector

Point Inspector의 user point는 world coordinate 안에 직접 놓는 검사점입니다.

선택한 point에 대해 다음 값을 계산합니다.

- `Pw`: world coordinate에서의 점 위치
- `Pc`: camera coordinate로 변환한 점 위치
- `x/z, y/z`: normalized image coordinate
- `u, v`: 최종 pixel coordinate

`Selected point projection`을 켜면 다음 두 가지가 표시됩니다.

- Camera Image View: 선택한 point의 projected marker
- Observer View: camera center에서 선택 point까지 이어지는 ray

## Slider와 Number Input

파라미터 입력은 slider와 number input을 같이 사용합니다.

slider는 빠르게 변화량을 보기 위한 편의 범위를 갖습니다.

number input은 정확한 값을 직접 입력하기 위한 입력입니다.

일부 값은 서로 dependency가 있습니다.

예를 들어 `fx`와 `FOVx`는 같은 이미지 크기에서 서로 변환됩니다.

그래서 `fx`를 바꾸면 `FOVx`가 업데이트되고, `FOVx`를 바꾸면 `fx`가 업데이트됩니다.
