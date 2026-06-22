import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import appDesignMarkdown from '../../../docs/app-design.md?raw';
import conceptsMarkdown from '../../../docs/concepts.md?raw';
import { makeIntrinsicMatrix } from '../../camera/intrinsic';
import {
  makeCameraToWorldCvMatrix,
  poseToExtrinsic,
} from '../../camera/extrinsic';
import {
  makeOpenCvToWebGlViewMatrix,
  makeWebGLProjectionFromK,
  projectWorldToPixel,
  worldToCameraCv,
} from '../../camera/projection';
import type { CameraExtrinsicCv, Matrix3, Quaternion, Vec2, Vec3 } from '../../camera/types';
import { CalibratedCamera } from '../../three/CalibratedCamera';
import { CameraRigHelper, type CameraRigHelperVisibility } from '../../three/CameraRigHelper';
import { createLineSegments } from '../../three/ProjectionRayHelper';
import { createOrResizeRenderTarget } from '../../three/renderTargets';
import { createTestScene, type TestPoint } from '../../scene/createTestScene';
import { createIntrinsicPanel, type IntrinsicPanel, type IntrinsicPanelKey } from '../../ui/intrinsicPanel';
import { createExtrinsicPanel, type ExtrinsicPanel, type ExtrinsicPanelKey } from '../../ui/extrinsicPanel';
import { createMatrixInspector, type MatrixInspector } from '../../ui/matrixInspector';
import { createNotesModal } from '../../ui/notesModal';
import {
  createPhysicalCameraPanel,
  type PhysicalCameraPanel,
  type PhysicalCameraPanelKey,
} from '../../ui/physicalCameraPanel';
import { createPointInspector, type PointInspection, type PointInspector } from '../../ui/pointInspector';
import { createRenderingPanel, type RenderingPanel, type RenderingPanelKey } from '../../ui/renderingPanel';
import type { LabDefinition } from '../types';

interface EulerDegrees {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

interface AppState {
  width: number;
  height: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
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
  points: TestPoint[];
  selectedPointId: string;
  showPrincipalPoint: boolean;
  showProjectedPoint: boolean;
  helperVisibility: CameraRigHelperVisibility;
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

export const calibrationLab: LabDefinition = {
  id: 'calibration',
  title: 'Camera Projection Lab',
  category: 'Camera Model',
  description: 'Intrinsics, pose, projection, and calibrated WebGL camera',
  mount({ stage, controlMount, headerActions, overlayMount }) {
stage.innerHTML = `
  <canvas id="webglCanvas"></canvas>
  <div class="view-grid">
    <section class="view-frame" id="observerPane">
      <div class="view-title">Observer View</div>
      <div class="observer-help" aria-label="Observer helper legend">
        <div class="observer-help-title">Helpers</div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="cameraBody" aria-label="Toggle camera body" checked>
          <span class="legend-swatch legend-camera"></span>
          <span>Camera body</span>
          <button type="button" class="help-dot" aria-label="Camera body explanation">?</button>
          <span class="help-tooltip">Wireframe body drawn around the calibrated camera pose. Rays meet at the optical center, which is the camera-coordinate origin.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="lensFront" aria-label="Toggle lens front" checked>
          <span class="legend-swatch legend-lens"></span>
          <span>Lens front</span>
          <button type="button" class="help-dot" aria-label="Lens front explanation">?</button>
          <span class="help-tooltip">Visual front ring attached to the body. It only shows the +Zcv viewing direction, not a physical lens model.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="cvAxes" aria-label="Toggle CV axes" checked>
          <span class="legend-swatch legend-axis"></span>
          <span>CV axes</span>
          <button type="button" class="help-dot" aria-label="OpenCV axes explanation">?</button>
          <span class="help-tooltip">Camera-local OpenCV axes from the optical center: +X right, +Y down, +Z forward through the lens front.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="imagePlane" aria-label="Toggle image plane" checked>
          <span class="legend-swatch legend-plane"></span>
          <span>Image plane</span>
          <button type="button" class="help-dot" aria-label="Image plane explanation">?</button>
          <span class="help-tooltip">Near clipping image plane at Pc.z = near. Objects closer than this plane are clipped from the camera image.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="normalizedImagePlane" aria-label="Toggle normalized image plane" checked>
          <span class="legend-swatch legend-normalized-plane"></span>
          <span>Normalized plane</span>
          <button type="button" class="help-dot" aria-label="Normalized image plane explanation">?</button>
          <span class="help-tooltip">OpenCV normalized image plane at Zcv = 1. Points on this plane use coordinates x = X/Z and y = Y/Z before K maps them to pixels.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="imageAxes" aria-label="Toggle image axes" checked>
          <span class="legend-swatch legend-image-axis"></span>
          <span>Image axes</span>
          <button type="button" class="help-dot" aria-label="Image axes explanation">?</button>
          <span class="help-tooltip">+u and +v directions drawn on the near image plane. The axis origin is where the principal-point ray meets the plane.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="sensorPlane" aria-label="Toggle sensor plane">
          <span class="legend-swatch legend-sensor"></span>
          <span>Sensor plane</span>
          <button type="button" class="help-dot" aria-label="Sensor plane explanation">?</button>
          <span class="help-tooltip">Physical sensor plane behind the optical center. Its size comes from Sensor W/H and is scaled for display.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="sensorAxes" aria-label="Toggle sensor axes">
          <span class="legend-swatch legend-sensor-axis"></span>
          <span>Sensor axes</span>
          <button type="button" class="help-dot" aria-label="Sensor axes explanation">?</button>
          <span class="help-tooltip">Physical sensor +x and +y directions in the sensor plane. They correspond to image right and image down.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="focalLength" aria-label="Toggle focal length">
          <span class="legend-swatch legend-focal"></span>
          <span>Focal length</span>
          <button type="button" class="help-dot" aria-label="Focal length explanation">?</button>
          <span class="help-tooltip">Physical distance from the optical center to the sensor plane. Pixel focal values are computed from this distance and sensor size.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="frustum" aria-label="Toggle frustum" checked>
          <span class="legend-swatch legend-frustum"></span>
          <span>Frustum</span>
          <button type="button" class="help-dot" aria-label="Frustum explanation">?</button>
          <span class="help-tooltip">Camera view volume derived from K, image size, near, and far. The blue plane is near; the orange end is far.</span>
        </div>
        <div class="observer-help-row">
          <input type="checkbox" class="helper-toggle" data-helper="rays" aria-label="Toggle rays" checked>
          <span class="legend-swatch legend-rays"></span>
          <span>Rays</span>
          <button type="button" class="help-dot" aria-label="Projection rays explanation">?</button>
          <span class="help-tooltip">Projection rays from the optical center. White passes through (cx, cy); purple rays pass through image corners.</span>
        </div>
      </div>
    </section>
    <section class="view-frame" id="imagePane">
      <div class="view-title">Camera Image View</div>
      <div class="image-overlay" id="imageOverlay"></div>
    </section>
  </div>
`;

headerActions.innerHTML = `
  <button type="button" class="header-secondary-button" id="notesButton">Notes</button>
  <button type="button" class="header-secondary-button" id="appDesignButton">App Design</button>
  <button type="button" class="header-reset-button" id="resetAllButton">Reset All</button>
`;

const notesButton = headerActions.querySelector<HTMLButtonElement>('#notesButton')!;
const appDesignButton = headerActions.querySelector<HTMLButtonElement>('#appDesignButton')!;
const resetAllButton = headerActions.querySelector<HTMLButtonElement>('#resetAllButton')!;
const observerPane = stage.querySelector<HTMLElement>('#observerPane')!;
const imagePane = stage.querySelector<HTMLElement>('#imagePane')!;
const imageOverlay = stage.querySelector<HTMLElement>('#imageOverlay')!;
const helperToggleInputs = Array.from(stage.querySelectorAll<HTMLInputElement>('.helper-toggle'));
const canvas = stage.querySelector<HTMLCanvasElement>('#webglCanvas')!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.setClearColor(0x10131a, 1);

const { scene } = createTestScene();
const notesModal = createNotesModal(conceptsMarkdown, 'Concept Notes');
const appDesignModal = createNotesModal(appDesignMarkdown, 'App Design Notes');
overlayMount.append(notesModal.element, appDesignModal.element);
const targetCamera = new CalibratedCamera();
const cameraRigHelper = new CameraRigHelper();
scene.add(cameraRigHelper.group);
const inspectionPointHelpers = new THREE.Group();
inspectionPointHelpers.name = 'User inspection point helpers';
inspectionPointHelpers.layers.set(1);
scene.add(inspectionPointHelpers);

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
let nextPointIndex = 1;
let animationFrameId = 0;
let disposed = false;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function degrees(radiansValue: number): number {
  return (radiansValue * 180) / Math.PI;
}

function focalLengthFromFov(size: number, fovDeg: number): number {
  const clampedFov = Math.min(179.9, Math.max(0.1, fovDeg));
  return size / (2 * Math.tan(radians(clampedFov) / 2));
}

function fovFromFocalLength(size: number, focalLength: number): number {
  return degrees(2 * Math.atan(size / (2 * focalLength)));
}

function focalLengthMmFromFx(widthPx: number, sensorWidthMm: number, fx: number): number {
  return (fx * sensorWidthMm) / widthPx;
}

function focalLengthMmFromFy(heightPx: number, sensorHeightMm: number, fy: number): number {
  return (fy * sensorHeightMm) / heightPx;
}

function focalPixelsFromPhysical(focalLengthMm: number, sensorSizeMm: number, imageSizePx: number): number {
  return (focalLengthMm * imageSizePx) / sensorSizeMm;
}

function averagePhysicalFocalLengthMm(appState: AppState): number {
  const focalX = focalLengthMmFromFx(appState.width, appState.sensorWidthMm, appState.fx);
  const focalY = focalLengthMmFromFy(appState.height, appState.sensorHeightMm, appState.fy);
  return (focalX + focalY) / 2;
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

function makeDefaultHelperVisibility(): CameraRigHelperVisibility {
  return {
    cameraBody: true,
    lensFront: true,
    cvAxes: true,
    imagePlane: true,
    normalizedImagePlane: true,
    imageAxes: true,
    sensorPlane: false,
    sensorAxes: false,
    focalLength: false,
    frustum: true,
    rays: true,
  };
}

function makeDefaultState(): AppState {
  const eulerDeg = { yawDeg: 180, pitchDeg: 0, rollDeg: 180 };
  return {
    width: 1280,
    height: 720,
    sensorWidthMm: 6.4,
    sensorHeightMm: 3.6,
    fx: 900,
    fy: 900,
    cx: 640,
    cy: 360,
    skew: 0,
    near: 0.1,
    far: 30,
    center: [0, 1, 5],
    quaternion: quaternionFromEulerDegrees(eulerDeg),
    eulerDeg,
    points: [],
    selectedPointId: '',
    showPrincipalPoint: false,
    showProjectedPoint: false,
    helperVisibility: makeDefaultHelperVisibility(),
  };
}

let state = makeDefaultState();

function getIntrinsicValues() {
  return {
    width: state.width,
    height: state.height,
    fx: state.fx,
    fy: state.fy,
    fovXDeg: fovFromFocalLength(state.width, state.fx),
    fovYDeg: fovFromFocalLength(state.height, state.fy),
    cx: state.cx,
    cy: state.cy,
    skew: state.skew,
    showPrincipalPoint: state.showPrincipalPoint,
  };
}

function getPhysicalCameraValues() {
  return {
    sensorWidthMm: state.sensorWidthMm,
    sensorHeightMm: state.sensorHeightMm,
    focalLengthMm: averagePhysicalFocalLengthMm(state),
    pixelWidthUm: (state.sensorWidthMm * 1000) / state.width,
    pixelHeightUm: (state.sensorHeightMm * 1000) / state.height,
  };
}

function getRenderingValues() {
  return {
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

function clampState(): void {
  state.width = Math.max(1, Math.round(state.width));
  state.height = Math.max(1, Math.round(state.height));
  state.fx = Math.max(1, state.fx);
  state.fy = Math.max(1, state.fy);
  state.cx = Math.min(state.width, Math.max(0, state.cx));
  state.cy = Math.min(state.height, Math.max(0, state.cy));
  state.sensorWidthMm = Math.max(0.1, state.sensorWidthMm);
  state.sensorHeightMm = Math.max(0.1, state.sensorHeightMm);
  state.near = Math.max(0.001, state.near);
  state.far = Math.max(state.near + 0.001, state.far);
}

let intrinsicPanel: IntrinsicPanel;
let physicalCameraPanel: PhysicalCameraPanel;
let renderingPanel: RenderingPanel;
let extrinsicPanel: ExtrinsicPanel;
let matrixInspector: MatrixInspector;
let pointInspector: PointInspector;

function refreshPanels(): void {
  physicalCameraPanel?.refresh(getPhysicalCameraValues());
  intrinsicPanel?.refresh(getIntrinsicValues());
  renderingPanel?.refresh(getRenderingValues());
  extrinsicPanel?.refresh(getExtrinsicValues());
  pointInspector?.refresh({
    points: state.points,
    selectedPointId: state.selectedPointId,
    showProjectedPoint: state.showProjectedPoint,
  });
}

function isHelperVisibilityKey(value: string): value is keyof CameraRigHelperVisibility {
  return value in state.helperVisibility;
}

function refreshHelperToggles(): void {
  for (const input of helperToggleInputs) {
    const helper = input.dataset.helper;
    if (helper && isHelperVisibilityKey(helper)) {
      input.checked = state.helperVisibility[helper];
    }
  }
}

function handleIntrinsicChange(key: IntrinsicPanelKey, value: number): void {
  if (key === 'fovXDeg') {
    state = { ...state, fx: focalLengthFromFov(state.width, value) };
  } else if (key === 'fovYDeg') {
    state = { ...state, fy: focalLengthFromFov(state.height, value) };
  } else if (key === 'width') {
    const focalLengthMm = averagePhysicalFocalLengthMm(state);
    const nextWidth = Math.max(1, Math.round(value));
    const widthRatio = nextWidth / state.width;
    state = {
      ...state,
      width: nextWidth,
      cx: state.cx * widthRatio,
      fx: focalPixelsFromPhysical(focalLengthMm, state.sensorWidthMm, nextWidth),
    };
  } else if (key === 'height') {
    const focalLengthMm = averagePhysicalFocalLengthMm(state);
    const nextHeight = Math.max(1, Math.round(value));
    const heightRatio = nextHeight / state.height;
    state = {
      ...state,
      height: nextHeight,
      cy: state.cy * heightRatio,
      fy: focalPixelsFromPhysical(focalLengthMm, state.sensorHeightMm, nextHeight),
    };
  } else {
    state = { ...state, [key]: value };
  }
  clampState();
  refreshPanels();
  markCalibrationDirty();
}

function handlePhysicalCameraChange(key: PhysicalCameraPanelKey, value: number): void {
  if (key === 'focalLengthMm') {
    const focalLengthMm = Math.max(0.1, value);
    state = {
      ...state,
      fx: focalPixelsFromPhysical(focalLengthMm, state.sensorWidthMm, state.width),
      fy: focalPixelsFromPhysical(focalLengthMm, state.sensorHeightMm, state.height),
    };
  } else if (key === 'sensorWidthMm') {
    const focalLengthMm = averagePhysicalFocalLengthMm(state);
    const sensorWidthMm = Math.max(0.1, value);
    state = {
      ...state,
      sensorWidthMm,
      fx: focalPixelsFromPhysical(focalLengthMm, sensorWidthMm, state.width),
    };
  } else {
    const focalLengthMm = averagePhysicalFocalLengthMm(state);
    const sensorHeightMm = Math.max(0.1, value);
    state = {
      ...state,
      sensorHeightMm,
      fy: focalPixelsFromPhysical(focalLengthMm, sensorHeightMm, state.height),
    };
  }

  clampState();
  refreshPanels();
  markCalibrationDirty();
}

function handleRenderingChange(key: RenderingPanelKey, value: number): void {
  state = { ...state, [key]: value };
  clampState();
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

function handlePrincipalPointToggle(value: boolean): void {
  state = { ...state, showPrincipalPoint: value };
  refreshPanels();
  markCalibrationDirty();
}

function makeUserPoint(): TestPoint {
  const index = nextPointIndex;
  nextPointIndex += 1;
  const colors = [0xf59e0b, 0x22c55e, 0x3b82f6, 0xa78bfa, 0xef4444, 0x14b8a6];
  return {
    id: `point-${index}`,
    label: `Point ${index}`,
    world: [0, 0, 0],
    color: colors[(index - 1) % colors.length],
  };
}

function handleAddPoint(): void {
  const point = makeUserPoint();
  state = {
    ...state,
    points: [...state.points, point],
    selectedPointId: point.id,
  };
  refreshPanels();
  markCalibrationDirty();
}

function handlePointSelect(id: string): void {
  state = { ...state, selectedPointId: id };
  refreshPanels();
  markCalibrationDirty();
}

function handlePointWorldChange(id: string, axis: 0 | 1 | 2, value: number): void {
  state = {
    ...state,
    points: state.points.map((point) => {
      if (point.id !== id) {
        return point;
      }
      const world: Vec3 = [
        axis === 0 ? value : point.world[0],
        axis === 1 ? value : point.world[1],
        axis === 2 ? value : point.world[2],
      ];
      return { ...point, world };
    }),
  };
  refreshPanels();
  markCalibrationDirty();
}

function handleProjectedPointToggle(value: boolean): void {
  state = { ...state, showProjectedPoint: value };
  refreshPanels();
  markCalibrationDirty();
}

function resetState(): void {
  state = makeDefaultState();
  nextPointIndex = 1;
  refreshPanels();
  refreshHelperToggles();
  markCalibrationDirty();
}

physicalCameraPanel = createPhysicalCameraPanel(getPhysicalCameraValues(), handlePhysicalCameraChange);
intrinsicPanel = createIntrinsicPanel(getIntrinsicValues(), handleIntrinsicChange, handlePrincipalPointToggle);
renderingPanel = createRenderingPanel(getRenderingValues(), handleRenderingChange);
extrinsicPanel = createExtrinsicPanel(getExtrinsicValues(), handleExtrinsicChange);
matrixInspector = createMatrixInspector();
pointInspector = createPointInspector({
  points: state.points,
  selectedPointId: state.selectedPointId,
  showProjectedPoint: state.showProjectedPoint,
}, {
  onSelect: handlePointSelect,
  onAdd: handleAddPoint,
  onWorldChange: handlePointWorldChange,
  onProjectionToggle: handleProjectedPointToggle,
});

controlMount.append(
  physicalCameraPanel.element,
  intrinsicPanel.element,
  renderingPanel.element,
  extrinsicPanel.element,
  pointInspector.element,
  matrixInspector.element,
);
notesButton.addEventListener('click', notesModal.open);
appDesignButton.addEventListener('click', appDesignModal.open);
resetAllButton.addEventListener('click', resetState);
for (const input of helperToggleInputs) {
  input.addEventListener('change', () => {
    const helper = input.dataset.helper;
    if (!helper || !isHelperVisibilityKey(helper)) {
      return;
    }
    state = {
      ...state,
      helperVisibility: {
        ...state.helperVisibility,
        [helper]: input.checked,
      },
    };
    markCalibrationDirty();
  });
}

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

function selectedPoint(): TestPoint | undefined {
  return state.points.find((point) => point.id === state.selectedPointId) ?? state.points[0];
}

function setLayerRecursive(object: THREE.Object3D, layer: number): void {
  object.traverse((child) => child.layers.set(layer));
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((entry) => entry.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

function clearGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeObject(child);
  }
}

function updateInspectionPointHelpers(): void {
  clearGroup(inspectionPointHelpers);

  for (const point of state.points) {
    const isSelected = point.id === state.selectedPointId;
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(isSelected ? 0.08 : 0.055, 20, 10),
      new THREE.MeshBasicMaterial({
        color: point.color,
        depthTest: true,
      }),
    );
    marker.name = `${point.label} world marker`;
    marker.position.set(point.world[0], point.world[1], point.world[2]);
    inspectionPointHelpers.add(marker);
  }

  const point = selectedPoint();
  if (state.showProjectedPoint && point) {
    const ray = createLineSegments([[state.center, point.world]], point.color, 0.95);
    ray.name = `${point.label} camera-to-point ray`;
    inspectionPointHelpers.add(ray);
  }

  setLayerRecursive(inspectionPointHelpers, 1);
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
    sensorWidthMm: state.sensorWidthMm,
    sensorHeightMm: state.sensorHeightMm,
    focalLengthMm: averagePhysicalFocalLengthMm(state),
    near: state.near,
    far: state.far,
    extrinsic: snapshot.extrinsic,
    visibility: state.helperVisibility,
  });

  const point = selectedPoint();
  pointInspector.update(point ? makePointInspection(point, snapshot) : undefined);
  updateInspectionPointHelpers();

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

  const point = selectedPoint();
  if (state.showProjectedPoint && point) {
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

function updateControlsEnabled(event: PointerEvent | WheelEvent): void {
  const rect = observerPane.getBoundingClientRect();
  controls.enabled =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
}

function handleCanvasPointerMove(event: PointerEvent): void {
  updateControlsEnabled(event);
}

function handleCanvasWheel(event: WheelEvent): void {
  updateControlsEnabled(event);
}

canvas.addEventListener('pointermove', handleCanvasPointerMove);
canvas.addEventListener('wheel', handleCanvasWheel);

function render(): void {
  if (disposed) {
    return;
  }

  animationFrameId = requestAnimationFrame(render);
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
refreshHelperToggles();
markCalibrationDirty();
render();

return {
  dispose(): void {
    disposed = true;
    cancelAnimationFrame(animationFrameId);
    canvas.removeEventListener('pointermove', handleCanvasPointerMove);
    canvas.removeEventListener('wheel', handleCanvasWheel);
    notesButton.removeEventListener('click', notesModal.open);
    appDesignButton.removeEventListener('click', appDesignModal.open);
    resetAllButton.removeEventListener('click', resetState);
    notesModal.dispose();
    appDesignModal.dispose();
    targetRenderTarget?.dispose();
    controls.dispose();
    disposeObject(scene);
    disposeObject(imageScene);
    renderer.dispose();
    imageOverlay.replaceChildren();
    stage.replaceChildren();
    controlMount.replaceChildren();
    headerActions.replaceChildren();
  },
};
  },
};
