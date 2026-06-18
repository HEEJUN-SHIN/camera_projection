import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';
import { makeIntrinsicMatrix } from './camera/intrinsic';
import {
  lookAtCameraPoseCv,
  makeCameraToWorldCvMatrix,
  poseToExtrinsic,
} from './camera/extrinsic';
import {
  makeOpenCvToWebGlViewMatrix,
  makeWebGLProjectionFromK,
  projectWorldToPixel,
  worldToCameraCv,
} from './camera/projection';
import type { CameraExtrinsicCv, Matrix3, Quaternion, Vec2, Vec3 } from './camera/types';
import { CalibratedCamera } from './three/CalibratedCamera';
import { CameraRigHelper } from './three/CameraRigHelper';
import { createOrResizeRenderTarget } from './three/renderTargets';
import { createTestScene, type TestPoint } from './scene/createTestScene';
import { createIntrinsicPanel, type IntrinsicPanel, type IntrinsicPanelKey } from './ui/intrinsicPanel';
import { createExtrinsicPanel, type ExtrinsicPanel, type ExtrinsicPanelKey } from './ui/extrinsicPanel';
import { createMatrixInspector, type MatrixInspector } from './ui/matrixInspector';
import { createPointInspector, type PointInspection, type PointInspector } from './ui/pointInspector';
import {
  createDebugOverlayPanel,
  type DebugOverlayKey,
  type DebugOverlayPanel,
} from './ui/debugOverlayPanel';

interface EulerDegrees {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

interface AppState {
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  skew: number;
  near: number;
  far: number;
  center: Vec3;
  quaternion: Quaternion;
  eulerDeg: EulerDegrees;
  selectedPointId: string;
  showPrincipalPoint: boolean;
  showProjectedPoint: boolean;
}

interface CalibrationSnapshot {
  K: Matrix3;
  extrinsic: CameraExtrinsicCv;
}

interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Missing #app root element');
}

app.innerHTML = `
  <div class="app-shell">
    <aside class="control-panel">
      <header class="app-header">
        <h1>Camera Calibration Visualizer</h1>
      </header>
      <div id="controlMount"></div>
    </aside>
    <main class="stage" id="stage">
      <canvas id="webglCanvas"></canvas>
      <div class="view-grid">
        <section class="view-frame" id="observerPane">
          <div class="view-title">Observer View</div>
          <div class="observer-help" aria-label="Observer helper legend">
            <div class="observer-help-title">Helpers</div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-camera"></span>
              <span>Camera body</span>
              <button type="button" class="help-dot" aria-label="Camera body explanation">?</button>
              <span class="help-tooltip">Target calibrated camera position and orientation. It is a helper, not a scene object rendered by the target camera.</span>
            </div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-lens"></span>
              <span>Lens front</span>
              <button type="button" class="help-dot" aria-label="Lens front explanation">?</button>
              <span class="help-tooltip">Marks the front of the camera body so the OpenCV forward direction is easier to read.</span>
            </div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-axis"></span>
              <span>CV axes</span>
              <button type="button" class="help-dot" aria-label="OpenCV axes explanation">?</button>
              <span class="help-tooltip">Camera-local OpenCV axes: +X right, +Y down, +Z forward through the lens.</span>
            </div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-plane"></span>
              <span>Image plane</span>
              <button type="button" class="help-dot" aria-label="Image plane explanation">?</button>
              <span class="help-tooltip">Educational image-plane helper placed in front of the camera. It is not the WebGL near plane.</span>
            </div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-frustum"></span>
              <span>Frustum</span>
              <button type="button" class="help-dot" aria-label="Frustum explanation">?</button>
              <span class="help-tooltip">Visible camera volume derived from K, logical image size, near, and far.</span>
            </div>
            <div class="observer-help-row">
              <span class="legend-swatch legend-rays"></span>
              <span>Rays</span>
              <button type="button" class="help-dot" aria-label="Projection rays explanation">?</button>
              <span class="help-tooltip">White is the principal ray through (cx, cy). Purple rays pass through image corners.</span>
            </div>
          </div>
        </section>
        <section class="view-frame" id="imagePane">
          <div class="view-title">Camera Image View</div>
          <div class="image-overlay" id="imageOverlay"></div>
        </section>
      </div>
    </main>
  </div>
`;

const controlMount = document.querySelector<HTMLDivElement>('#controlMount')!;
const stage = document.querySelector<HTMLElement>('#stage')!;
const observerPane = document.querySelector<HTMLElement>('#observerPane')!;
const imagePane = document.querySelector<HTMLElement>('#imagePane')!;
const imageOverlay = document.querySelector<HTMLElement>('#imageOverlay')!;
const canvas = document.querySelector<HTMLCanvasElement>('#webglCanvas')!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.setClearColor(0x10131a, 1);

const { scene, testPoints } = createTestScene();
const targetCamera = new CalibratedCamera();
const cameraRigHelper = new CameraRigHelper();
scene.add(cameraRigHelper.group);

const observerCamera = new THREE.PerspectiveCamera(48, 1, 0.05, 100);
observerCamera.position.set(4.8, 3.3, 5.7);
observerCamera.lookAt(0, 0.75, -1.2);
observerCamera.layers.enable(0);
observerCamera.layers.enable(1);

const controls = new OrbitControls(observerCamera, canvas);
controls.target.set(0, 0.75, -1.2);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

const imageScene = new THREE.Scene();
const imageCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const imageMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
const imageQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), imageMaterial);
imageQuad.position.z = -0.5;
imageScene.add(imageQuad);

let targetRenderTarget: THREE.WebGLRenderTarget | undefined;
let calibrationDirty = true;
let lastSnapshot: CalibrationSnapshot | undefined;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function degrees(radiansValue: number): number {
  return (radiansValue * 180) / Math.PI;
}

function quaternionToEulerDegrees(quaternion: Quaternion): EulerDegrees {
  const threeQuaternion = new THREE.Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w).normalize();
  const euler = new THREE.Euler().setFromQuaternion(threeQuaternion, 'YXZ');
  return {
    pitchDeg: degrees(euler.x),
    yawDeg: degrees(euler.y),
    rollDeg: degrees(euler.z),
  };
}

function quaternionFromEulerDegrees(eulerDeg: EulerDegrees): Quaternion {
  const euler = new THREE.Euler(
    radians(eulerDeg.pitchDeg),
    radians(eulerDeg.yawDeg),
    radians(eulerDeg.rollDeg),
    'YXZ',
  );
  const quaternion = new THREE.Quaternion().setFromEuler(euler).normalize();
  return { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w };
}

function makeDefaultState(): AppState {
  const pose = lookAtCameraPoseCv([0, 1.35, 5.7], [0, 0.72, -1.1]);
  return {
    width: 1280,
    height: 720,
    fx: 900,
    fy: 900,
    cx: 640,
    cy: 360,
    skew: 0,
    near: 0.1,
    far: 30,
    center: pose.center,
    quaternion: pose.quaternion,
    eulerDeg: quaternionToEulerDegrees(pose.quaternion),
    selectedPointId: testPoints[0]?.id ?? '',
    showPrincipalPoint: false,
    showProjectedPoint: false,
  };
}

let state = makeDefaultState();

function getIntrinsicValues() {
  return {
    width: state.width,
    height: state.height,
    fx: state.fx,
    fy: state.fy,
    cx: state.cx,
    cy: state.cy,
    skew: state.skew,
    near: state.near,
    far: state.far,
  };
}

function getExtrinsicValues() {
  return {
    centerX: state.center[0],
    centerY: state.center[1],
    centerZ: state.center[2],
    yawDeg: state.eulerDeg.yawDeg,
    pitchDeg: state.eulerDeg.pitchDeg,
    rollDeg: state.eulerDeg.rollDeg,
  };
}

function makeSnapshot(): CalibrationSnapshot {
  const K = makeIntrinsicMatrix({
    fx: state.fx,
    fy: state.fy,
    cx: state.cx,
    cy: state.cy,
    skew: state.skew,
  });
  const extrinsic = poseToExtrinsic({
    center: state.center,
    quaternion: state.quaternion,
  });

  return { K, extrinsic };
}

function markCalibrationDirty(): void {
  calibrationDirty = true;
}

function clampDepthPlanes(): void {
  state.width = Math.max(1, Math.round(state.width));
  state.height = Math.max(1, Math.round(state.height));
  state.fx = Math.max(1, state.fx);
  state.fy = Math.max(1, state.fy);
  state.near = Math.max(0.001, state.near);
  state.far = Math.max(state.near + 0.001, state.far);
}

let intrinsicPanel: IntrinsicPanel;
let extrinsicPanel: ExtrinsicPanel;
let debugOverlayPanel: DebugOverlayPanel;
let matrixInspector: MatrixInspector;
let pointInspector: PointInspector;

function refreshPanels(): void {
  intrinsicPanel?.refresh(getIntrinsicValues());
  extrinsicPanel?.refresh(getExtrinsicValues());
  debugOverlayPanel?.refresh({
    showPrincipalPoint: state.showPrincipalPoint,
    showProjectedPoint: state.showProjectedPoint,
  });
}

function handleIntrinsicChange(key: IntrinsicPanelKey, value: number): void {
  state = { ...state, [key]: value };
  clampDepthPlanes();
  refreshPanels();
  markCalibrationDirty();
}

function handleExtrinsicChange(key: ExtrinsicPanelKey, value: number): void {
  if (key === 'centerX') {
    state.center = [value, state.center[1], state.center[2]];
  } else if (key === 'centerY') {
    state.center = [state.center[0], value, state.center[2]];
  } else if (key === 'centerZ') {
    state.center = [state.center[0], state.center[1], value];
  } else {
    state.eulerDeg = { ...state.eulerDeg, [key]: value };
    state.quaternion = quaternionFromEulerDegrees(state.eulerDeg);
  }

  refreshPanels();
  markCalibrationDirty();
}

function handleDebugOverlayChange(key: DebugOverlayKey, value: boolean): void {
  state = { ...state, [key]: value };
  markCalibrationDirty();
}

function resetState(): void {
  state = makeDefaultState();
  refreshPanels();
  markCalibrationDirty();
}

intrinsicPanel = createIntrinsicPanel(getIntrinsicValues(), handleIntrinsicChange, resetState);
extrinsicPanel = createExtrinsicPanel(getExtrinsicValues(), handleExtrinsicChange);
debugOverlayPanel = createDebugOverlayPanel(
  {
    showPrincipalPoint: state.showPrincipalPoint,
    showProjectedPoint: state.showProjectedPoint,
  },
  handleDebugOverlayChange,
);
matrixInspector = createMatrixInspector();
pointInspector = createPointInspector(testPoints, state.selectedPointId, (id) => {
  state.selectedPointId = id;
  markCalibrationDirty();
});

controlMount.append(
  intrinsicPanel.element,
  extrinsicPanel.element,
  debugOverlayPanel.element,
  pointInspector.element,
  matrixInspector.element,
);

function makePointInspection(point: TestPoint, snapshot: CalibrationSnapshot): PointInspection {
  const projection = projectWorldToPixel(point.world, snapshot.K, snapshot.extrinsic.R, snapshot.extrinsic.t);
  const pointCameraCv = worldToCameraCv(point.world, snapshot.extrinsic);
  return {
    pointWorld: point.world,
    pointCameraCv,
    normalized: projection.normalized,
    pixel: projection.pixel,
    behindCamera: projection.behindCamera,
    outsideNearFar: pointCameraCv[2] < state.near || pointCameraCv[2] > state.far,
    outsideImageBounds:
      projection.pixel[0] < 0 ||
      projection.pixel[0] > state.width ||
      projection.pixel[1] < 0 ||
      projection.pixel[1] > state.height,
  };
}

function updateCalibrationConsumers(snapshot: CalibrationSnapshot): void {
  targetRenderTarget = createOrResizeRenderTarget(targetRenderTarget, state.width, state.height);
  imageMaterial.map = targetRenderTarget.texture;
  imageMaterial.needsUpdate = true;

  targetCamera.updateFromOpenCvCalibration({
    K: snapshot.K,
    width: state.width,
    height: state.height,
    near: state.near,
    far: state.far,
    R: snapshot.extrinsic.R,
    t: snapshot.extrinsic.t,
  });
  cameraRigHelper.update({
    K: snapshot.K,
    width: state.width,
    height: state.height,
    near: state.near,
    far: state.far,
    extrinsic: snapshot.extrinsic,
  });

  const selectedPoint = testPoints.find((point) => point.id === state.selectedPointId) ?? testPoints[0];
  if (selectedPoint) {
    pointInspector.update(makePointInspection(selectedPoint, snapshot));
  }

  matrixInspector.update({
    K: snapshot.K,
    R: snapshot.extrinsic.R,
    t: snapshot.extrinsic.t,
    Rt: [
      [snapshot.extrinsic.R[0], snapshot.extrinsic.R[1], snapshot.extrinsic.R[2], snapshot.extrinsic.t[0]],
      [snapshot.extrinsic.R[3], snapshot.extrinsic.R[4], snapshot.extrinsic.R[5], snapshot.extrinsic.t[1]],
      [snapshot.extrinsic.R[6], snapshot.extrinsic.R[7], snapshot.extrinsic.R[8], snapshot.extrinsic.t[2]],
    ],
    cameraToWorldCv: makeCameraToWorldCvMatrix(snapshot.extrinsic),
    webGlView: makeOpenCvToWebGlViewMatrix(snapshot.extrinsic.R, snapshot.extrinsic.t),
    webGlProjection: makeWebGLProjectionFromK(snapshot.K, state.width, state.height, state.near, state.far),
  });
}

function resizeRendererToStage(): void {
  const rect = stage.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const canvasWidth = canvas.width / renderer.getPixelRatio();
  const canvasHeight = canvas.height / renderer.getPixelRatio();

  if (canvasWidth !== width || canvasHeight !== height) {
    renderer.setSize(width, height, false);
  }
}

function getViewportForPane(pane: HTMLElement): ViewportRect {
  const stageRect = stage.getBoundingClientRect();
  const paneRect = pane.getBoundingClientRect();
  const style = getComputedStyle(pane);
  const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
  const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
  const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
  const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0;
  const contentLeft = paneRect.left + borderLeft;
  const contentTop = paneRect.top + borderTop;
  const contentWidth = Math.max(1, paneRect.width - borderLeft - borderRight);
  const contentHeight = Math.max(1, paneRect.height - borderTop - borderBottom);

  return {
    x: contentLeft - stageRect.left,
    y: stageRect.bottom - (contentTop + contentHeight),
    width: contentWidth,
    height: contentHeight,
  };
}

function fitImageViewport(viewport: ViewportRect): ViewportRect {
  const imageAspect = state.width / state.height;
  const paneAspect = viewport.width / viewport.height;

  if (paneAspect > imageAspect) {
    const width = viewport.height * imageAspect;
    return {
      x: viewport.x + (viewport.width - width) / 2,
      y: viewport.y,
      width,
      height: viewport.height,
    };
  }

  const height = viewport.width / imageAspect;
  return {
    x: viewport.x,
    y: viewport.y + (viewport.height - height) / 2,
    width: viewport.width,
    height,
  };
}

function setViewportAndScissor({ x, y, width, height }: ViewportRect): void {
  renderer.setViewport(x, y, width, height);
  renderer.setScissor(x, y, width, height);
}

function setRenderTargetPixelViewport(width: number, height: number): void {
  const pixelRatio = renderer.getPixelRatio();
  renderer.setViewport(0, 0, width / pixelRatio, height / pixelRatio);
}

function toCssContentRect(viewport: ViewportRect): DOMRectReadOnly {
  const stageRect = stage.getBoundingClientRect();
  return new DOMRectReadOnly(
    stageRect.left + viewport.x,
    stageRect.top + stageRect.height - viewport.y - viewport.height,
    viewport.width,
    viewport.height,
  );
}

function createMarker(
  point: TestPoint,
  pixel: Vec2,
  contentRect: DOMRectReadOnly,
  overlayRect: DOMRectReadOnly,
  active: boolean,
): HTMLElement {
  const marker = document.createElement('div');
  marker.className = active ? 'projected-marker active' : 'projected-marker';
  marker.style.setProperty('--marker-color', `#${point.color.toString(16).padStart(6, '0')}`);
  marker.style.left = `${contentRect.left - overlayRect.left + (pixel[0] / state.width) * contentRect.width}px`;
  marker.style.top = `${contentRect.top - overlayRect.top + (pixel[1] / state.height) * contentRect.height}px`;
  marker.title = point.label;
  return marker;
}

function updateImageOverlay(snapshot: CalibrationSnapshot, contentViewport: ViewportRect): void {
  const contentRect = toCssContentRect(contentViewport);
  const overlayRect = imageOverlay.getBoundingClientRect();
  imageOverlay.replaceChildren();

  if (state.showPrincipalPoint) {
    const principal = document.createElement('div');
    principal.className = 'principal-point';
    principal.style.left = `${contentRect.left - overlayRect.left + (state.cx / state.width) * contentRect.width}px`;
    principal.style.top = `${contentRect.top - overlayRect.top + (state.cy / state.height) * contentRect.height}px`;
    principal.title = 'Principal point overlay';
    imageOverlay.append(principal);
  }

  const selectedPoint = testPoints.find((point) => point.id === state.selectedPointId);
  if (state.showProjectedPoint && selectedPoint) {
    const point = selectedPoint;
    const projection = projectWorldToPixel(point.world, snapshot.K, snapshot.extrinsic.R, snapshot.extrinsic.t);
    const pointCameraCv = worldToCameraCv(point.world, snapshot.extrinsic);
    const inside =
      !projection.behindCamera &&
      pointCameraCv[2] >= state.near &&
      pointCameraCv[2] <= state.far &&
      projection.pixel[0] >= 0 &&
      projection.pixel[0] <= state.width &&
      projection.pixel[1] >= 0 &&
      projection.pixel[1] <= state.height;

    if (inside) {
      imageOverlay.append(
        createMarker(
          point,
          projection.pixel,
          contentRect,
          overlayRect,
          point.id === state.selectedPointId,
        ),
      );
    }
  }
}

canvas.addEventListener('pointermove', (event) => {
  const rect = observerPane.getBoundingClientRect();
  controls.enabled =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
});

canvas.addEventListener('wheel', (event) => {
  const rect = observerPane.getBoundingClientRect();
  controls.enabled =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
});

function render(): void {
  requestAnimationFrame(render);
  resizeRendererToStage();
  controls.update();

  if (calibrationDirty || !lastSnapshot) {
    lastSnapshot = makeSnapshot();
    updateCalibrationConsumers(lastSnapshot);
    calibrationDirty = false;
  }

  if (!targetRenderTarget || !lastSnapshot) {
    return;
  }

  renderer.setRenderTarget(targetRenderTarget);
  renderer.setScissorTest(false);
  setRenderTargetPixelViewport(state.width, state.height);
  renderer.clear(true, true, true);
  renderer.render(scene, targetCamera);

  renderer.setRenderTarget(null);
  renderer.setScissorTest(true);

  const observerViewport = getViewportForPane(observerPane);
  const imagePaneViewport = getViewportForPane(imagePane);
  const imageViewport = fitImageViewport(imagePaneViewport);

  observerCamera.aspect = observerViewport.width / observerViewport.height;
  observerCamera.updateProjectionMatrix();

  setViewportAndScissor(observerViewport);
  renderer.clear(true, true, true);
  renderer.render(scene, observerCamera);

  setViewportAndScissor(imageViewport);
  renderer.clear(true, true, true);
  renderer.render(imageScene, imageCamera);

  renderer.setScissorTest(false);
  updateImageOverlay(lastSnapshot, imageViewport);
}

refreshPanels();
markCalibrationDirty();
render();
