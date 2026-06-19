import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { poseToExtrinsic } from '../../camera/extrinsic';
import { makeIntrinsicMatrix } from '../../camera/intrinsic';
import { projectWorldToPixel } from '../../camera/projection';
import type { CameraExtrinsicCv, Matrix3, Quaternion, Vec3 } from '../../camera/types';
import { createTestScene } from '../../scene/createTestScene';
import { CalibratedCamera } from '../../three/CalibratedCamera';
import { CameraRigHelper, type CameraRigHelperVisibility } from '../../three/CameraRigHelper';
import { createOrResizeRenderTarget } from '../../three/renderTargets';
import { formatNumber } from '../../ui/format';
import type { LabDefinition } from '../types';

type RenderMode = 'webgl' | 'cpuRaster';
type CpuRasterBufferVisualization = 'color' | 'depth' | 'barycentric';
type CpuRasterStructureVisualization = 'projection' | 'triangles';
type CpuRasterVisualization = CpuRasterStructureVisualization | CpuRasterBufferVisualization;

interface EulerDegrees {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

interface RenderState {
  mode: RenderMode;
  rasterVisualization: CpuRasterVisualization;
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
  showWireframe: boolean;
  showVertices: boolean;
  showPixelGrid: boolean;
  showPixelCenters: boolean;
}

interface RenderSnapshot {
  K: Matrix3;
  extrinsic: CameraExtrinsicCv;
}

interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PixelSample {
  x: number;
  y: number;
  rgba: [number, number, number, number];
  depth?: number;
  barycentric?: [number, number, number];
}

interface CpuProjectionStats {
  vertices: number;
  edges: number;
  clippedVertices: number;
  triangles: number;
  pixels: number;
  minDepth?: number;
  maxDepth?: number;
}

interface CpuRasterResult {
  canvas: HTMLCanvasElement;
  imageData: ImageData;
  depthBuffer: Float64Array;
  barycentricBuffer: Float32Array;
  stats: CpuProjectionStats;
}

interface Panel {
  element: HTMLElement;
  refresh(): void;
}

type CameraFieldKey =
  | 'width'
  | 'height'
  | 'fx'
  | 'fy'
  | 'cx'
  | 'cy'
  | 'near'
  | 'far'
  | 'centerX'
  | 'centerY'
  | 'centerZ'
  | 'yawDeg'
  | 'pitchDeg'
  | 'rollDeg';

interface FieldDefinition {
  key: CameraFieldKey;
  label: string;
  step: number;
  min: number;
  max: number;
}

const renderModes: { value: RenderMode; label: string }[] = [
  { value: 'webgl', label: 'WebGL Reference' },
  { value: 'cpuRaster', label: 'CPU Raster' },
];

const cpuRasterVisualizations: { value: CpuRasterVisualization; label: string }[] = [
  { value: 'projection', label: '1. Vertex Projection' },
  { value: 'triangles', label: '2. Triangle Assembly' },
  { value: 'barycentric', label: '3. Coverage / Barycentric' },
  { value: 'depth', label: '4. Depth Buffer' },
  { value: 'color', label: '5. Final Color Buffer' },
];

const TARGET_RENDER_LAYER = 0;

const cameraFields: FieldDefinition[] = [
  { key: 'width', label: 'Width', step: 1, min: 160, max: 1920 },
  { key: 'height', label: 'Height', step: 1, min: 90, max: 1080 },
  { key: 'fx', label: 'fx', step: 1, min: 50, max: 2400 },
  { key: 'fy', label: 'fy', step: 1, min: 50, max: 2400 },
  { key: 'cx', label: 'cx', step: 1, min: 0, max: 1280 },
  { key: 'cy', label: 'cy', step: 1, min: 0, max: 720 },
  { key: 'near', label: 'Near', step: 0.01, min: 0.001, max: 10 },
  { key: 'far', label: 'Far', step: 0.1, min: 0.01, max: 100 },
  { key: 'centerX', label: 'Cx world', step: 0.05, min: -8, max: 8 },
  { key: 'centerY', label: 'Cy world', step: 0.05, min: -2, max: 6 },
  { key: 'centerZ', label: 'Cz world', step: 0.05, min: -2, max: 12 },
  { key: 'yawDeg', label: 'Yaw', step: 1, min: -180, max: 180 },
  { key: 'pitchDeg', label: 'Pitch', step: 1, min: -89, max: 89 },
  { key: 'rollDeg', label: 'Roll', step: 1, min: -180, max: 180 },
];

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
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

function makeDefaultState(): RenderState {
  const eulerDeg = { yawDeg: 180, pitchDeg: 0, rollDeg: 180 };
  return {
    mode: 'webgl',
    rasterVisualization: 'projection',
    width: 1280,
    height: 720,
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
    showWireframe: false,
    showVertices: false,
    showPixelGrid: false,
    showPixelCenters: false,
  };
}

function makeHelperVisibility(): CameraRigHelperVisibility {
  return {
    cameraBody: true,
    lensFront: true,
    cvAxes: true,
    imagePlane: true,
    normalizedImagePlane: false,
    imageAxes: false,
    sensorPlane: false,
    sensorAxes: false,
    focalLength: false,
    frustum: true,
    rays: true,
  };
}

function makeSnapshot(state: RenderState): RenderSnapshot {
  return {
    K: makeIntrinsicMatrix({
      fx: state.fx,
      fy: state.fy,
      cx: state.cx,
      cy: state.cy,
      skew: state.skew,
    }),
    extrinsic: poseToExtrinsic({
      center: state.center,
      quaternion: state.quaternion,
    }),
  };
}

function clampState(state: RenderState): void {
  state.width = Math.max(1, Math.round(state.width));
  state.height = Math.max(1, Math.round(state.height));
  state.fx = Math.max(1, state.fx);
  state.fy = Math.max(1, state.fy);
  state.cx = Math.min(state.width, Math.max(0, state.cx));
  state.cy = Math.min(state.height, Math.max(0, state.cy));
  state.near = Math.max(0.001, state.near);
  state.far = Math.max(state.near + 0.001, state.far);
}

function averageFocalLengthMm(state: RenderState): number {
  const sensorWidthMm = 6.4;
  const sensorHeightMm = 3.6;
  const focalX = (state.fx * sensorWidthMm) / state.width;
  const focalY = (state.fy * sensorHeightMm) / state.height;
  return (focalX + focalY) / 2;
}

function modeLabel(mode: RenderMode): string {
  return renderModes.find((entry) => entry.value === mode)?.label ?? mode;
}

function cpuRasterVisualizationLabel(visualization: CpuRasterVisualization): string {
  return cpuRasterVisualizations.find((entry) => entry.value === visualization)?.label ?? visualization;
}

function visualizationUsesCpuRasterBuffer(
  visualization: CpuRasterVisualization,
): visualization is CpuRasterBufferVisualization {
  return visualization !== 'projection' && visualization !== 'triangles';
}

function visualizationUsesCpuStructureOverlay(
  visualization: CpuRasterVisualization,
): visualization is CpuRasterStructureVisualization {
  return visualization === 'projection' || visualization === 'triangles';
}

function cameraValue(state: RenderState, key: CameraFieldKey): number {
  if (key === 'centerX') {
    return state.center[0];
  }
  if (key === 'centerY') {
    return state.center[1];
  }
  if (key === 'centerZ') {
    return state.center[2];
  }
  if (key === 'yawDeg' || key === 'pitchDeg' || key === 'rollDeg') {
    return state.eulerDeg[key];
  }
  return state[key];
}

function fieldMax(state: RenderState, field: FieldDefinition): number {
  if (field.key === 'cx') {
    return state.width;
  }
  if (field.key === 'cy') {
    return state.height;
  }
  if (field.key === 'far') {
    return Math.max(field.max, state.near + 0.001);
  }
  return field.max;
}

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createRenderModeSelect(value: RenderMode, onChange: (mode: RenderMode) => void): HTMLSelectElement {
  const select = document.createElement('select');
  select.className = 'render-mode-select';
  for (const mode of renderModes) {
    const option = document.createElement('option');
    option.value = mode.value;
    option.textContent = mode.label;
    select.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value as RenderMode));
  return select;
}

function createCpuRasterVisualizationSelect(
  value: CpuRasterVisualization,
  onChange: (visualization: CpuRasterVisualization) => void,
): HTMLSelectElement {
  const select = document.createElement('select');
  select.className = 'render-mode-select';
  for (const visualization of cpuRasterVisualizations) {
    const option = document.createElement('option');
    option.value = visualization.value;
    option.textContent = visualization.label;
    select.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value as CpuRasterVisualization));
  return select;
}

function createRenderModePanel(
  state: RenderState,
  onModeChange: (mode: RenderMode) => void,
  onVisualizationChange: (visualization: CpuRasterVisualization) => void,
  onPixelGridChange: (value: boolean) => void,
  onPixelCentersChange: (value: boolean) => void,
): Panel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = `
    <h2>Render Mode</h2>
    <p class="panel-note">Choose the renderer first. CPU Raster can then expose each internal pipeline step.</p>
  `;
  const modeLabelElement = document.createElement('label');
  modeLabelElement.className = 'field single-control-field';
  const modeLabelText = document.createElement('span');
  modeLabelText.className = 'field-label';
  modeLabelText.textContent = 'Mode';
  const modeSelect = createRenderModeSelect(state.mode, onModeChange);
  modeLabelElement.append(modeLabelText, modeSelect);

  const visualizationLabelElement = document.createElement('label');
  visualizationLabelElement.className = 'field single-control-field';
  const visualizationLabelText = document.createElement('span');
  visualizationLabelText.className = 'field-label';
  visualizationLabelText.textContent = 'CPU Step';
  const visualizationSelect = createCpuRasterVisualizationSelect(state.rasterVisualization, onVisualizationChange);
  visualizationLabelElement.append(visualizationLabelText, visualizationSelect);

  const pixelGridLabel = document.createElement('label');
  pixelGridLabel.className = 'checkbox-field';
  const pixelGrid = document.createElement('input');
  pixelGrid.type = 'checkbox';
  pixelGrid.checked = state.showPixelGrid;
  pixelGrid.addEventListener('change', () => onPixelGridChange(pixelGrid.checked));
  pixelGridLabel.append(pixelGrid, 'Pixel grid');

  const pixelCentersLabel = document.createElement('label');
  pixelCentersLabel.className = 'checkbox-field';
  const pixelCenters = document.createElement('input');
  pixelCenters.type = 'checkbox';
  pixelCenters.checked = state.showPixelCenters;
  pixelCenters.addEventListener('change', () => onPixelCentersChange(pixelCenters.checked));
  pixelCentersLabel.append(pixelCenters, 'Pixel centers');

  section.append(modeLabelElement, visualizationLabelElement, pixelGridLabel, pixelCentersLabel);

  return {
    element: section,
    refresh() {
      modeSelect.value = state.mode;
      visualizationSelect.value = state.rasterVisualization;
      pixelGrid.checked = state.showPixelGrid;
      pixelCenters.checked = state.showPixelCenters;
      visualizationLabelElement.style.display = state.mode === 'cpuRaster' ? '' : 'none';
      pixelGridLabel.style.display = state.mode === 'cpuRaster' ? '' : 'none';
      pixelCentersLabel.style.display = state.mode === 'cpuRaster' ? '' : 'none';
    },
  };
}

function createScenePanel(
  state: RenderState,
  onWireframeChange: (value: boolean) => void,
  onVerticesChange: (value: boolean) => void,
): Panel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = `
    <h2>Scene</h2>
    <dl class="kv-list compact-kv-list">
      <div class="kv-row"><dt>Preset</dt><dd><strong>Calibration objects</strong></dd></div>
      <div class="kv-row"><dt>Surfaces</dt><dd><strong>Three.js meshes</strong></dd></div>
    </dl>
  `;

  const wireframeLabel = document.createElement('label');
  wireframeLabel.className = 'checkbox-field';
  const wireframe = document.createElement('input');
  wireframe.type = 'checkbox';
  wireframe.checked = state.showWireframe;
  wireframe.addEventListener('change', () => onWireframeChange(wireframe.checked));
  wireframeLabel.append(wireframe, 'Show wireframe');

  const verticesLabel = document.createElement('label');
  verticesLabel.className = 'checkbox-field';
  const vertices = document.createElement('input');
  vertices.type = 'checkbox';
  vertices.checked = state.showVertices;
  vertices.addEventListener('change', () => onVerticesChange(vertices.checked));
  verticesLabel.append(vertices, 'Show mesh vertices');

  section.append(wireframeLabel, verticesLabel);

  return {
    element: section,
    refresh() {
      wireframe.checked = state.showWireframe;
      vertices.checked = state.showVertices;
    },
  };
}

function createCameraPanel(state: RenderState, onChange: (key: CameraFieldKey, value: number) => void): Panel {
  const section = document.createElement('section');
  section.className = 'control-section render-camera-section';
  section.innerHTML = '<h2>Camera</h2>';

  const numberInputs = new Map<CameraFieldKey, HTMLInputElement>();
  const rangeInputs = new Map<CameraFieldKey, HTMLInputElement>();
  for (const field of cameraFields) {
    const label = document.createElement('label');
    label.className = 'field';
    const labelText = document.createElement('span');
    labelText.className = 'field-label';
    labelText.textContent = field.label;
    const controls = document.createElement('span');
    controls.className = 'field-controls';

    const range = document.createElement('input');
    range.type = 'range';
    range.step = String(field.step);
    range.min = String(field.min);
    range.max = String(fieldMax(state, field));
    range.value = String(clampToSlider(cameraValue(state, field.key), field.min, fieldMax(state, field)));
    range.addEventListener('input', () => {
      const nextValue = Number(range.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });

    const number = document.createElement('input');
    number.className = 'field-number';
    number.type = 'number';
    number.step = String(field.step);
    number.min = String(field.min);
    number.max = String(fieldMax(state, field));
    number.value = String(cameraValue(state, field.key));
    number.addEventListener('input', () => {
      const nextValue = Number(number.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });

    controls.append(range, number);
    label.append(labelText, controls);
    section.append(label);
    numberInputs.set(field.key, number);
    rangeInputs.set(field.key, range);
  }

  return {
    element: section,
    refresh() {
      for (const field of cameraFields) {
        const value = cameraValue(state, field.key);
        const max = fieldMax(state, field);
        const number = numberInputs.get(field.key);
        const range = rangeInputs.get(field.key);
        if (number) {
          number.max = String(max);
          if (document.activeElement !== number) {
            number.value = String(Number(value.toFixed(4)));
          }
        }
        if (range) {
          range.max = String(max);
          if (document.activeElement !== range) {
            range.value = String(clampToSlider(value, field.min, max));
          }
        }
      }
    },
  };
}

function createPipelinePanel(
  state: RenderState,
  statsRef: () => CpuProjectionStats,
): Panel {
  const section = document.createElement('section');
  section.className = 'control-section';
  const modeValue = document.createElement('strong');
  const visualizationValue = document.createElement('strong');
  const implementationValue = document.createElement('strong');
  const targetValue = document.createElement('strong');
  const cpuVerticesValue = document.createElement('strong');
  const cpuEdgesValue = document.createElement('strong');
  const cpuTrianglesValue = document.createElement('strong');
  const shadedPixelsValue = document.createElement('strong');
  const depthRangeValue = document.createElement('strong');
  const noteValue = document.createElement('p');
  noteValue.className = 'panel-note';
  const modeRow = makeKvRow('Mode', modeValue);
  const visualizationRow = makeKvRow('Visualization', visualizationValue);
  const statusRow = makeKvRow('Status', implementationValue);
  const targetRow = makeKvRow('Target', targetValue);
  const cpuVerticesRow = makeKvRow('CPU vertices', cpuVerticesValue);
  const cpuEdgesRow = makeKvRow('CPU edges', cpuEdgesValue);
  const cpuTrianglesRow = makeKvRow('CPU triangles', cpuTrianglesValue);
  const shadedPixelsRow = makeKvRow('Shaded pixels', shadedPixelsValue);
  const depthRangeRow = makeKvRow('Depth range', depthRangeValue);
  section.innerHTML = '<h2>Raster Pipeline</h2>';
  section.append(
    modeRow,
    visualizationRow,
    statusRow,
    targetRow,
    cpuVerticesRow,
    cpuEdgesRow,
    cpuTrianglesRow,
    shadedPixelsRow,
    depthRangeRow,
    noteValue,
  );

  return {
    element: section,
    refresh() {
      modeValue.textContent = modeLabel(state.mode);
      implementationValue.textContent = 'Active';
      visualizationValue.textContent = state.mode === 'cpuRaster'
        ? cpuRasterVisualizationLabel(state.rasterVisualization)
        : '-';
      targetValue.textContent = `${state.width} x ${state.height}`;
      const stats = statsRef();
      const showCpuRaster = state.mode === 'cpuRaster';
      const showStructureStats =
        state.mode === 'cpuRaster' && visualizationUsesCpuStructureOverlay(state.rasterVisualization);
      const showRasterStats =
        state.mode === 'cpuRaster' && visualizationUsesCpuRasterBuffer(state.rasterVisualization);
      const showCpuStats = showStructureStats || showRasterStats;
      visualizationRow.style.display = showCpuRaster ? '' : 'none';
      cpuVerticesRow.style.display = showCpuStats ? '' : 'none';
      cpuEdgesRow.style.display =
        state.mode === 'cpuRaster' && state.rasterVisualization === 'triangles' ? '' : 'none';
      cpuTrianglesRow.style.display =
        state.mode === 'cpuRaster' && state.rasterVisualization !== 'projection' ? '' : 'none';
      shadedPixelsRow.style.display = showRasterStats ? '' : 'none';
      depthRangeRow.style.display = showRasterStats ? '' : 'none';
      cpuVerticesValue.textContent = showCpuStats
        ? `${stats.vertices} visible, ${stats.clippedVertices} clipped`
        : '-';
      cpuEdgesValue.textContent = state.rasterVisualization === 'triangles' ? String(stats.edges) : '-';
      cpuTrianglesValue.textContent = state.rasterVisualization !== 'projection' ? String(stats.triangles) : '-';
      shadedPixelsValue.textContent = showRasterStats ? String(stats.pixels) : '-';
      depthRangeValue.textContent = showRasterStats && stats.minDepth !== undefined && stats.maxDepth !== undefined
        ? `${formatNumber(stats.minDepth, 3)} .. ${formatNumber(stats.maxDepth, 3)}`
        : '-';
      if (state.mode === 'webgl') {
        noteValue.textContent = 'The scene is rendered through the calibrated WebGL projection matrix.';
      } else if (state.rasterVisualization === 'projection') {
        noteValue.textContent = 'Vertex Projection transforms mesh vertices with OpenCV R, t, and K before any triangle fill happens.';
      } else if (state.rasterVisualization === 'triangles') {
        noteValue.textContent = 'Triangle Assembly connects projected vertices into mesh triangles before any pixel coverage test happens.';
      } else if (state.rasterVisualization === 'color') {
        noteValue.textContent = 'Final Color Buffer fills projected triangles and resolves visibility with the CPU z-buffer.';
      } else if (state.rasterVisualization === 'depth') {
        noteValue.textContent = 'Depth Buffer maps each visible pixel depth to grayscale after the CPU z-buffer resolves front-most surfaces.';
      } else if (state.rasterVisualization === 'barycentric') {
        noteValue.textContent = 'Barycentric shows the three screen-space triangle weights used by coverage and interpolation.';
      } else {
        noteValue.textContent = '';
      }
    },
  };
}

function createPixelInspectorPanel(sampleRef: () => PixelSample | undefined): Panel {
  const section = document.createElement('section');
  section.className = 'control-section';
  const pixelValue = document.createElement('strong');
  const colorValue = document.createElement('strong');
  const alphaValue = document.createElement('strong');
  const depthValue = document.createElement('strong');
  const barycentricValue = document.createElement('strong');
  section.innerHTML = '<h2>Pixel Inspector</h2>';
  section.append(
    makeKvRow('Pixel', pixelValue),
    makeKvRow('RGBA', colorValue),
    makeKvRow('Alpha', alphaValue),
    makeKvRow('Depth', depthValue),
    makeKvRow('Barycentric', barycentricValue),
    makeParagraph('Move over Camera Image View to sample the rendered target.'),
  );

  return {
    element: section,
    refresh() {
      const sample = sampleRef();
      if (!sample) {
        pixelValue.textContent = '-';
        colorValue.textContent = '-';
        alphaValue.textContent = '-';
        depthValue.textContent = '-';
        barycentricValue.textContent = '-';
        return;
      }
      pixelValue.textContent = `${sample.x}, ${sample.y}`;
      colorValue.textContent = `${sample.rgba[0]}, ${sample.rgba[1]}, ${sample.rgba[2]}, ${sample.rgba[3]}`;
      alphaValue.textContent = formatNumber(sample.rgba[3] / 255, 3);
      depthValue.textContent = sample.depth === undefined ? '-' : formatNumber(sample.depth, 4);
      barycentricValue.textContent = sample.barycentric === undefined
        ? '-'
        : sample.barycentric.map((value) => formatNumber(value, 3)).join(', ');
    },
  };
}

function makeKvRow(label: string, valueElement: HTMLElement): HTMLElement {
  const row = document.createElement('div');
  row.className = 'kv-row';
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.append(valueElement);
  row.append(term, description);
  return row;
}

function makeParagraph(text: string): HTMLElement {
  const paragraph = document.createElement('p');
  paragraph.className = 'panel-note';
  paragraph.textContent = text;
  return paragraph;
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

function setLayerRecursive(object: THREE.Object3D, layer: number): void {
  object.traverse((child) => child.layers.set(layer));
}

function isRenderLabHelper(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (current.userData.renderLabHelper) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

function isTargetRenderMesh(object: THREE.Object3D): object is THREE.Mesh {
  return object instanceof THREE.Mesh &&
    object.layers.isEnabled(TARGET_RENDER_LAYER) &&
    !isRenderLabHelper(object);
}

function setSceneWireframe(scene: THREE.Scene, enabled: boolean): void {
  scene.traverse((object) => {
    if (!isTargetRenderMesh(object)) {
      return;
    }
    const material = object.material as THREE.Material | THREE.Material[] | undefined;
    const updateMaterial = (entry: THREE.Material) => {
      if ('wireframe' in entry) {
        (entry as THREE.Material & { wireframe: boolean }).wireframe = enabled;
      }
    };
    if (Array.isArray(material)) {
      material.forEach(updateMaterial);
    } else if (material) {
      updateMaterial(material);
    }
  });
}

function rebuildVertexMarkers(scene: THREE.Scene, target: THREE.Group, enabled: boolean): void {
  clearGroup(target);
  if (!enabled) {
    return;
  }

  scene.updateMatrixWorld(true);
  const positions: number[] = [];
  scene.traverse((object) => {
    if (!isTargetRenderMesh(object)) {
      return;
    }
    const geometry = object.geometry as THREE.BufferGeometry | undefined;
    const position = geometry?.attributes.position;
    if (!geometry || !position) {
      return;
    }
    const vertex = new THREE.Vector3();
    for (let index = 0; index < position.count; index += 1) {
      vertex.fromBufferAttribute(position, index);
      vertex.applyMatrix4(object.matrixWorld);
      positions.push(vertex.x, vertex.y, vertex.z);
    }
  });

  if (positions.length === 0) {
    return;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xfacc15,
    size: 0.045,
    sizeAttenuation: true,
    depthTest: true,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Render Lab vertex markers';
  points.userData.renderLabHelper = true;
  target.add(points);
  setLayerRecursive(target, 0);
}

function collectTriangleEdges(geometry: THREE.BufferGeometry): [number, number][] {
  const position = geometry.attributes.position;
  if (!position) {
    return [];
  }

  const edges = new Set<string>();
  const addEdge = (a: number, b: number) => {
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    edges.add(`${low}:${high}`);
  };
  const index = geometry.index;

  if (index) {
    for (let triangle = 0; triangle + 2 < index.count; triangle += 3) {
      const a = index.getX(triangle);
      const b = index.getX(triangle + 1);
      const c = index.getX(triangle + 2);
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }
  } else {
    for (let triangle = 0; triangle + 2 < position.count; triangle += 3) {
      addEdge(triangle, triangle + 1);
      addEdge(triangle + 1, triangle + 2);
      addEdge(triangle + 2, triangle);
    }
  }

  return [...edges].map((edge) => {
    const [a, b] = edge.split(':').map(Number);
    return [a, b];
  });
}

function collectTriangleIndices(geometry: THREE.BufferGeometry): [number, number, number][] {
  const position = geometry.attributes.position;
  if (!position) {
    return [];
  }

  const triangles: [number, number, number][] = [];
  const index = geometry.index;
  if (index) {
    for (let triangle = 0; triangle + 2 < index.count; triangle += 3) {
      triangles.push([index.getX(triangle), index.getX(triangle + 1), index.getX(triangle + 2)]);
    }
  } else {
    for (let triangle = 0; triangle + 2 < position.count; triangle += 3) {
      triangles.push([triangle, triangle + 1, triangle + 2]);
    }
  }

  return triangles;
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(tagName: K): SVGElementTagNameMap[K] {
  return document.createElementNS('http://www.w3.org/2000/svg', tagName);
}

function placeOverlayElement(
  element: HTMLElement | SVGElement,
  contentRect: DOMRectReadOnly,
  overlayRect: DOMRectReadOnly,
): void {
  element.style.left = `${contentRect.left - overlayRect.left}px`;
  element.style.top = `${contentRect.top - overlayRect.top}px`;
  element.style.width = `${contentRect.width}px`;
  element.style.height = `${contentRect.height}px`;
}

function pixelCenterSampleStep(state: RenderState): number {
  return state.width * state.height <= 60000 ? 1 : 16;
}

function createPixelGridOverlay({
  state,
  contentRect,
  overlayRect,
}: {
  state: RenderState;
  contentRect: DOMRectReadOnly;
  overlayRect: DOMRectReadOnly;
}): SVGSVGElement | undefined {
  if (!state.showPixelGrid && !state.showPixelCenters) {
    return undefined;
  }

  const svg = createSvgElement('svg');
  svg.classList.add('cpu-pixel-grid-overlay');
  svg.setAttribute('viewBox', `0 0 ${state.width} ${state.height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  placeOverlayElement(svg, contentRect, overlayRect);

  const defs = createSvgElement('defs');
  svg.append(defs);

  if (state.showPixelGrid) {
    const gridPattern = createSvgElement('pattern');
    gridPattern.id = 'cpuPixelGridPattern';
    gridPattern.setAttribute('width', '1');
    gridPattern.setAttribute('height', '1');
    gridPattern.setAttribute('patternUnits', 'userSpaceOnUse');
    const gridPath = createSvgElement('path');
    gridPath.classList.add('cpu-pixel-grid-pattern-line');
    gridPath.setAttribute('d', 'M 1 0 L 0 0 0 1');
    gridPattern.append(gridPath);
    defs.append(gridPattern);

    const gridFill = createSvgElement('rect');
    gridFill.classList.add('cpu-pixel-grid-fill');
    gridFill.setAttribute('x', '0');
    gridFill.setAttribute('y', '0');
    gridFill.setAttribute('width', String(state.width));
    gridFill.setAttribute('height', String(state.height));
    gridFill.setAttribute('fill', 'url(#cpuPixelGridPattern)');
    svg.append(gridFill);
  }

  if (state.showPixelCenters) {
    const centerStep = pixelCenterSampleStep(state);
    const centerRadius = centerStep === 1 ? 0.28 : Math.min(1.8, centerStep * 0.08);
    const centerPattern = createSvgElement('pattern');
    centerPattern.id = 'cpuPixelCenterPattern';
    centerPattern.setAttribute('width', String(centerStep));
    centerPattern.setAttribute('height', String(centerStep));
    centerPattern.setAttribute('patternUnits', 'userSpaceOnUse');
    const centerCircle = createSvgElement('circle');
    centerCircle.classList.add('cpu-pixel-center-dot');
    centerCircle.setAttribute('cx', '0.5');
    centerCircle.setAttribute('cy', '0.5');
    centerCircle.setAttribute('r', String(centerRadius));
    centerPattern.append(centerCircle);
    defs.append(centerPattern);

    const centerFill = createSvgElement('rect');
    centerFill.classList.add('cpu-pixel-center-fill');
    centerFill.setAttribute('x', '0');
    centerFill.setAttribute('y', '0');
    centerFill.setAttribute('width', String(state.width));
    centerFill.setAttribute('height', String(state.height));
    centerFill.setAttribute('fill', 'url(#cpuPixelCenterPattern)');
    svg.append(centerFill);
  }

  return svg;
}

function createCpuProjectionOverlay({
  scene,
  state,
  snapshot,
  visualization,
  contentRect,
  overlayRect,
}: {
  scene: THREE.Scene;
  state: RenderState;
  snapshot: RenderSnapshot;
  visualization: CpuRasterStructureVisualization;
  contentRect: DOMRectReadOnly;
  overlayRect: DOMRectReadOnly;
}): { element: SVGSVGElement; stats: CpuProjectionStats } {
  const svg = createSvgElement('svg');
  svg.classList.add('cpu-projection-overlay');
  svg.setAttribute('viewBox', `0 0 ${state.width} ${state.height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  placeOverlayElement(svg, contentRect, overlayRect);

  const stats: CpuProjectionStats = {
    vertices: 0,
    edges: 0,
    clippedVertices: 0,
    triangles: 0,
    pixels: 0,
  };
  const background = createSvgElement('rect');
  background.classList.add('cpu-structure-background');
  background.setAttribute('x', '0');
  background.setAttribute('y', '0');
  background.setAttribute('width', String(state.width));
  background.setAttribute('height', String(state.height));

  const vertexGroup = createSvgElement('g');
  const edgeGroup = createSvgElement('g');
  const triangleGroup = createSvgElement('g');
  edgeGroup.classList.add('cpu-projection-edges');
  triangleGroup.classList.add('cpu-triangle-assembly');
  vertexGroup.classList.add('cpu-projection-vertices');
  svg.append(background, triangleGroup, edgeGroup, vertexGroup);

  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!isTargetRenderMesh(object)) {
      return;
    }
    const geometry = object.geometry as THREE.BufferGeometry | undefined;
    const position = geometry?.attributes.position;
    if (!geometry || !position) {
      return;
    }

    const projections: {
      u: number;
      v: number;
      projectable: boolean;
      insideImage: boolean;
    }[] = [];
    const worldPoint = new THREE.Vector3();

    for (let index = 0; index < position.count; index += 1) {
      worldPoint.fromBufferAttribute(position, index);
      worldPoint.applyMatrix4(object.matrixWorld);
      const projected = projectWorldToPixel(
        [worldPoint.x, worldPoint.y, worldPoint.z],
        snapshot.K,
        snapshot.extrinsic.R,
        snapshot.extrinsic.t,
      );
      const z = projected.cameraCoordinate[2];
      const projectable = !projected.behindCamera && z >= state.near && z <= state.far;
      const [u, v] = projected.pixel;
      const insideImage = projectable && u >= 0 && u <= state.width && v >= 0 && v <= state.height;
      projections.push({ u, v, projectable, insideImage });

      if (insideImage) {
        stats.vertices += 1;
      } else {
        stats.clippedVertices += 1;
      }
    }

    if (visualization === 'triangles') {
      for (const [ia, ib, ic] of collectTriangleIndices(geometry)) {
        const a = projections[ia];
        const b = projections[ib];
        const c = projections[ic];
        if (!a?.projectable || !b?.projectable || !c?.projectable) {
          continue;
        }
        const area = edgeFunction(a.u, a.v, b.u, b.v, c.u, c.v);
        if (Math.abs(area) < 1e-7) {
          continue;
        }
        const polygon = createSvgElement('polygon');
        polygon.classList.add('cpu-triangle-outline');
        polygon.setAttribute('points', `${a.u},${a.v} ${b.u},${b.v} ${c.u},${c.v}`);
        triangleGroup.append(polygon);
        stats.triangles += 1;
      }

      for (const [a, b] of collectTriangleEdges(geometry)) {
        const start = projections[a];
        const end = projections[b];
        if (!start?.projectable || !end?.projectable) {
          continue;
        }
        const line = createSvgElement('line');
        line.classList.add('cpu-projection-edge');
        line.setAttribute('x1', String(start.u));
        line.setAttribute('y1', String(start.v));
        line.setAttribute('x2', String(end.u));
        line.setAttribute('y2', String(end.v));
        edgeGroup.append(line);
        stats.edges += 1;
      }
    }

    for (const projection of projections) {
      if (!projection.insideImage) {
        continue;
      }
      const circle = createSvgElement('circle');
      circle.classList.add('cpu-projection-vertex');
      circle.setAttribute('cx', String(projection.u));
      circle.setAttribute('cy', String(projection.v));
      circle.setAttribute('r', visualization === 'projection' ? '3.4' : '2.2');
      vertexGroup.append(circle);
    }
  });

  return { element: svg, stats };
}

function materialToRgb(material: THREE.Material | THREE.Material[] | undefined): [number, number, number] {
  const entry = Array.isArray(material) ? material[0] : material;
  if (entry && 'color' in entry && entry.color instanceof THREE.Color) {
    return [
      Math.round(entry.color.r * 255),
      Math.round(entry.color.g * 255),
      Math.round(entry.color.b * 255),
    ];
  }

  return [248, 250, 252];
}

function edgeFunction(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  // Signed twice-area of triangle ABC. The sign tells which side of AB point C is on.
  return (cx - ax) * (by - ay) - (cy - ay) * (bx - ax);
}
/*
* scene mesh
-> triangle vertex 가져오기
-> world 좌표로 변환
-> OpenCV projection으로 pixel 좌표 계산
-> triangle bounding box 잡기
-> 각 pixel center가 triangle 안인지 검사
-> depth buffer로 앞/뒤 판정
-> imageData RGBA에 색 쓰기
-> canvas에 putImageData
*
*/
function createCpuRasterResult(
  scene: THREE.Scene,
  state: RenderState,
  snapshot: RenderSnapshot,
  visualization: CpuRasterBufferVisualization,
): CpuRasterResult {
  const canvas = document.createElement('canvas');
  canvas.className = 'cpu-raster-canvas';
  canvas.width = state.width;
  canvas.height = state.height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not create CPU raster canvas context');
  }

  // Color, depth, and barycentric buffers. The CPU rasterizer owns every pixel.
  const imageData = context.createImageData(state.width, state.height);
  const depthBuffer = new Float64Array(state.width * state.height);
  const barycentricBuffer = new Float32Array(state.width * state.height * 3);
  depthBuffer.fill(Number.POSITIVE_INFINITY);
  barycentricBuffer.fill(Number.NaN);

  // Match the WebGL scene background so unfilled pixels do not look transparent.
  for (let offset = 0; offset < imageData.data.length; offset += 4) {
    imageData.data[offset] = 11;
    imageData.data[offset + 1] = 16;
    imageData.data[offset + 2] = 32;
    imageData.data[offset + 3] = 255;
  }

  const stats: CpuProjectionStats = {
    vertices: 0,
    edges: 0,
    clippedVertices: 0,
    triangles: 0,
    pixels: 0,
  };
  const worldPoint = new THREE.Vector3();

  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    // Only rasterize the actual camera-image scene meshes, not observer helpers.
    if (!isTargetRenderMesh(object)) {
      return;
    }
    const geometry = object.geometry as THREE.BufferGeometry | undefined;
    const position = geometry?.attributes.position;
    if (!geometry || !position) {
      return;
    }

    const rgb = materialToRgb(object.material as THREE.Material | THREE.Material[] | undefined);
    const vertices: {
      u: number;
      v: number;
      z: number;
      invZ: number;
      projectable: boolean;
      insideImage: boolean;
    }[] = [];

    // Project every mesh vertex with the same OpenCV math used by the calibration lab.
    for (let index = 0; index < position.count; index += 1) {
      worldPoint.fromBufferAttribute(position, index);
      worldPoint.applyMatrix4(object.matrixWorld);
      const projected = projectWorldToPixel(
        [worldPoint.x, worldPoint.y, worldPoint.z],
        snapshot.K,
        snapshot.extrinsic.R,
        snapshot.extrinsic.t,
      );
      /*
      < math > 
      Pc = R * Pw + t
      x = X / Z
      y = Y / Z
      u = fx * x + skew * y + cx
      v = fy * y + cy
      */
      const z = projected.cameraCoordinate[2];
      const [u, v] = projected.pixel;
      const projectable = !projected.behindCamera && z >= state.near && z <= state.far;
      const insideImage = projectable && u >= 0 && u <= state.width && v >= 0 && v <= state.height;
      vertices.push({
        u,
        v,
        z,
        invZ: z > 0 ? 1 / z : 0,
        projectable,
        insideImage,
      });

      if (insideImage) {
        stats.vertices += 1;
      } else {
        stats.clippedVertices += 1;
      }
    }

    // Rasterize each triangle independently into the CPU color/depth buffers.
    for (const [ia, ib, ic] of collectTriangleIndices(geometry)) {
      const a = vertices[ia];
      const b = vertices[ib];
      const c = vertices[ic];
      if (!a?.projectable || !b?.projectable || !c?.projectable) {
        continue;
      }

      const area = edgeFunction(a.u, a.v, b.u, b.v, c.u, c.v);
      if (Math.abs(area) < 1e-7) {
        continue;
      }

      // Limit the expensive per-pixel test to the triangle's screen-space bounds.
      const minX = Math.max(0, Math.floor(Math.min(a.u, b.u, c.u)));
      const maxX = Math.min(state.width - 1, Math.ceil(Math.max(a.u, b.u, c.u)));
      const minY = Math.max(0, Math.floor(Math.min(a.v, b.v, c.v)));
      const maxY = Math.min(state.height - 1, Math.ceil(Math.max(a.v, b.v, c.v)));
      if (maxX < minX || maxY < minY) {
        continue;
      }

      stats.triangles += 1;
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          // Test pixel centers. If all barycentric weights are non-negative,
          // the pixel center lies inside the projected triangle.
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = edgeFunction(b.u, b.v, c.u, c.v, px, py) / area;
          const w1 = edgeFunction(c.u, c.v, a.u, a.v, px, py) / area;
          const w2 = edgeFunction(a.u, a.v, b.u, b.v, px, py) / area;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) {
            continue;
          }

          // Interpolate inverse depth. This is the same perspective-friendly
          // quantity we will reuse for attributes in later labs.
          const invZ = w0 * a.invZ + w1 * b.invZ + w2 * c.invZ;
          if (invZ <= 0) {
            continue;
          }
          const z = 1 / invZ;
          const pixelIndex = y * state.width + x;
          // Smaller camera-space z is closer to the camera in OpenCV coordinates.
          if (z >= depthBuffer[pixelIndex]) {
            continue;
          }

          // Flat color for v1: one material color per triangle, no lighting yet.
          depthBuffer[pixelIndex] = z;
          const barycentricOffset = pixelIndex * 3;
          barycentricBuffer[barycentricOffset] = w0;
          barycentricBuffer[barycentricOffset + 1] = w1;
          barycentricBuffer[barycentricOffset + 2] = w2;
          const offset = pixelIndex * 4;
          if (visualization === 'barycentric') {
            imageData.data[offset] = Math.round(w0 * 255);
            imageData.data[offset + 1] = Math.round(w1 * 255);
            imageData.data[offset + 2] = Math.round(w2 * 255);
          } else if (visualization === 'color') {
            imageData.data[offset] = rgb[0];
            imageData.data[offset + 1] = rgb[1];
            imageData.data[offset + 2] = rgb[2];
          }
          imageData.data[offset + 3] = 255;
          stats.pixels += 1;
        }
      }
    }
  });

  let minDepth = Number.POSITIVE_INFINITY;
  let maxDepth = Number.NEGATIVE_INFINITY;
  for (let pixelIndex = 0; pixelIndex < depthBuffer.length; pixelIndex += 1) {
    const depth = depthBuffer[pixelIndex];
    if (!Number.isFinite(depth)) {
      continue;
    }
    minDepth = Math.min(minDepth, depth);
    maxDepth = Math.max(maxDepth, depth);
  }

  if (Number.isFinite(minDepth) && Number.isFinite(maxDepth)) {
    stats.minDepth = minDepth;
    stats.maxDepth = maxDepth;
  }

  if (visualization === 'depth' && stats.minDepth !== undefined && stats.maxDepth !== undefined) {
    const depthRange = Math.max(1e-9, stats.maxDepth - stats.minDepth);
    for (let pixelIndex = 0; pixelIndex < depthBuffer.length; pixelIndex += 1) {
      const depth = depthBuffer[pixelIndex];
      if (!Number.isFinite(depth)) {
        continue;
      }
      const normalizedDepth = (depth - stats.minDepth) / depthRange;
      const shade = Math.round((1 - normalizedDepth) * 255);
      const offset = pixelIndex * 4;
      imageData.data[offset] = shade;
      imageData.data[offset + 1] = shade;
      imageData.data[offset + 2] = shade;
      imageData.data[offset + 3] = 255;
    }
  }

  context.putImageData(imageData, 0, 0);
  return { canvas, imageData, depthBuffer, barycentricBuffer, stats };
}

export const renderLab: LabDefinition = {
  id: 'render',
  title: 'Render Lab',
  mount({ stage, controlMount, headerActions }) {
    stage.innerHTML = `
      <canvas id="renderLabCanvas"></canvas>
      <div class="view-grid">
        <section class="view-frame" id="renderObserverPane">
          <div class="view-title">Observer View</div>
        </section>
        <section class="view-frame" id="renderImagePane">
          <div class="view-title">Camera Image View</div>
          <div class="render-view-toolbar" id="renderViewToolbar"></div>
          <div class="image-overlay" id="renderImageOverlay"></div>
        </section>
      </div>
    `;
    headerActions.innerHTML = '<button type="button" class="header-reset-button" id="renderResetButton">Reset Lab</button>';

    const canvas = stage.querySelector<HTMLCanvasElement>('#renderLabCanvas')!;
    const observerPane = stage.querySelector<HTMLElement>('#renderObserverPane')!;
    const imagePane = stage.querySelector<HTMLElement>('#renderImagePane')!;
    const imageOverlay = stage.querySelector<HTMLElement>('#renderImageOverlay')!;
    const toolbar = stage.querySelector<HTMLElement>('#renderViewToolbar')!;
    const resetButton = headerActions.querySelector<HTMLButtonElement>('#renderResetButton')!;

    let state = makeDefaultState();
    let snapshot = makeSnapshot(state);
    let calibrationDirty = true;
    let targetRenderTarget: THREE.WebGLRenderTarget | undefined;
    let animationFrameId = 0;
    let disposed = false;
    let lastImageViewport: ViewportRect | undefined;
    let pixelSample: PixelSample | undefined;
    let cpuRasterDirty = true;
    let cpuRasterResult: CpuRasterResult | undefined;
    let cpuPipelineStats: CpuProjectionStats = {
      vertices: 0,
      edges: 0,
      clippedVertices: 0,
      triangles: 0,
      pixels: 0,
    };

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
    renderer.setClearColor(0x10131a, 1);

    const { scene } = createTestScene();
    const targetCamera = new CalibratedCamera();
    const cameraRigHelper = new CameraRigHelper();
    const vertexMarkers = new THREE.Group();
    vertexMarkers.name = 'Render Lab vertex markers group';
    cameraRigHelper.group.userData.renderLabHelper = true;
    vertexMarkers.userData.renderLabHelper = true;
    scene.add(cameraRigHelper.group, vertexMarkers);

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

    const panels: Panel[] = [];
    const toolbarModeSelect = createRenderModeSelect(state.mode, setRenderMode);
    const toolbarVisualizationSelect = createCpuRasterVisualizationSelect(
      state.rasterVisualization,
      setRasterVisualization,
    );
    const toolbarVisualizationControl = document.createElement('div');
    toolbarVisualizationControl.className = 'render-toolbar-step';
    toolbarVisualizationControl.append(toolbarVisualizationSelect);
    toolbar.append(toolbarModeSelect, toolbarVisualizationControl);

    const renderModePanel = createRenderModePanel(
      state,
      setRenderMode,
      setRasterVisualization,
      setPixelGrid,
      setPixelCenters,
    );
    const scenePanel = createScenePanel(state, setWireframe, setVertices);
    const cameraPanel = createCameraPanel(state, handleCameraChange);
    const pipelinePanel = createPipelinePanel(state, () => cpuPipelineStats);
    const pixelInspectorPanel = createPixelInspectorPanel(() => pixelSample);
    panels.push(renderModePanel, scenePanel, cameraPanel, pipelinePanel, pixelInspectorPanel);
    controlMount.append(...panels.map((panel) => panel.element));

    function refreshPanels(): void {
      toolbarModeSelect.value = state.mode;
      toolbarVisualizationSelect.value = state.rasterVisualization;
      toolbarVisualizationControl.style.display = state.mode === 'cpuRaster' ? '' : 'none';
      for (const panel of panels) {
        panel.refresh();
      }
    }

    function resetCpuPipelineStats(): void {
      cpuPipelineStats = {
        vertices: 0,
        edges: 0,
        clippedVertices: 0,
        triangles: 0,
        pixels: 0,
      };
    }

    function markCalibrationDirty(): void {
      calibrationDirty = true;
      cpuRasterDirty = true;
      cpuRasterResult = undefined;
    }

    function setRenderMode(mode: RenderMode): void {
      state.mode = mode;
      cpuRasterDirty = true;
      cpuRasterResult = undefined;
      resetCpuPipelineStats();
      refreshPanels();
    }

    function setRasterVisualization(visualization: CpuRasterVisualization): void {
      state.rasterVisualization = visualization;
      cpuRasterDirty = true;
      cpuRasterResult = undefined;
      resetCpuPipelineStats();
      refreshPanels();
    }

    function setPixelGrid(value: boolean): void {
      state.showPixelGrid = value;
      refreshPanels();
    }

    function setPixelCenters(value: boolean): void {
      state.showPixelCenters = value;
      refreshPanels();
    }

    function setWireframe(value: boolean): void {
      state.showWireframe = value;
      setSceneWireframe(scene, state.showWireframe);
      refreshPanels();
    }

    function setVertices(value: boolean): void {
      state.showVertices = value;
      rebuildVertexMarkers(scene, vertexMarkers, state.showVertices);
      refreshPanels();
    }

    function handleCameraChange(key: CameraFieldKey, value: number): void {
      if (key === 'centerX') {
        state.center = [value, state.center[1], state.center[2]];
      } else if (key === 'centerY') {
        state.center = [state.center[0], value, state.center[2]];
      } else if (key === 'centerZ') {
        state.center = [state.center[0], state.center[1], value];
      } else if (key === 'yawDeg' || key === 'pitchDeg' || key === 'rollDeg') {
        state.eulerDeg = { ...state.eulerDeg, [key]: value };
        state.quaternion = quaternionFromEulerDegrees(state.eulerDeg);
      } else if (key === 'width') {
        const nextWidth = Math.max(1, Math.round(value));
        const ratio = nextWidth / state.width;
        state.width = nextWidth;
        state.cx *= ratio;
      } else if (key === 'height') {
        const nextHeight = Math.max(1, Math.round(value));
        const ratio = nextHeight / state.height;
        state.height = nextHeight;
        state.cy *= ratio;
      } else if (key === 'fx') {
        state.fx = value;
      } else if (key === 'fy') {
        state.fy = value;
      } else if (key === 'cx') {
        state.cx = value;
      } else if (key === 'cy') {
        state.cy = value;
      } else if (key === 'near') {
        state.near = value;
      } else if (key === 'far') {
        state.far = value;
      } else {
        const exhaustiveCheck: never = key;
        throw new Error(`Unhandled camera field: ${exhaustiveCheck}`);
      }
      clampState(state);
      refreshPanels();
      markCalibrationDirty();
    }

    function resetState(): void {
      Object.assign(state, makeDefaultState());
      pixelSample = undefined;
      setSceneWireframe(scene, state.showWireframe);
      rebuildVertexMarkers(scene, vertexMarkers, state.showVertices);
      refreshPanels();
      markCalibrationDirty();
    }

    function updateCalibrationConsumers(nextSnapshot: RenderSnapshot): void {
      targetRenderTarget = createOrResizeRenderTarget(targetRenderTarget, state.width, state.height);
      imageMaterial.map = targetRenderTarget.texture;
      imageMaterial.needsUpdate = true;

      targetCamera.updateFromOpenCvCalibration({
        K: nextSnapshot.K,
        width: state.width,
        height: state.height,
        near: state.near,
        far: state.far,
        R: nextSnapshot.extrinsic.R,
        t: nextSnapshot.extrinsic.t,
      });

      cameraRigHelper.update({
        K: nextSnapshot.K,
        width: state.width,
        height: state.height,
        sensorWidthMm: 6.4,
        sensorHeightMm: 3.6,
        focalLengthMm: averageFocalLengthMm(state),
        near: state.near,
        far: state.far,
        extrinsic: nextSnapshot.extrinsic,
        visibility: makeHelperVisibility(),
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

    function updateImageOverlay(contentViewport: ViewportRect): void {
      const contentRect = toCssContentRect(contentViewport);
      const overlayRect = imageOverlay.getBoundingClientRect();
      imageOverlay.replaceChildren();

      const appendPixelGridOverlay = () => {
        const pixelGridOverlay = createPixelGridOverlay({ state, contentRect, overlayRect });
        if (pixelGridOverlay) {
          imageOverlay.append(pixelGridOverlay);
        }
      };

      if (
        state.mode === 'cpuRaster' &&
        visualizationUsesCpuStructureOverlay(state.rasterVisualization)
      ) {
        const overlay = createCpuProjectionOverlay({
          scene,
          state,
          snapshot,
          visualization: state.rasterVisualization,
          contentRect,
          overlayRect,
        });
        cpuPipelineStats = overlay.stats;
        imageOverlay.append(overlay.element);
        appendPixelGridOverlay();
        pipelinePanel.refresh();
        return;
      }

      if (
        state.mode === 'cpuRaster' &&
        visualizationUsesCpuRasterBuffer(state.rasterVisualization)
      ) {
        if (cpuRasterDirty || !cpuRasterResult) {
          cpuRasterResult = createCpuRasterResult(scene, state, snapshot, state.rasterVisualization);
          cpuPipelineStats = cpuRasterResult.stats;
          cpuRasterDirty = false;
        }
        placeOverlayElement(cpuRasterResult.canvas, contentRect, overlayRect);
        imageOverlay.append(cpuRasterResult.canvas);
        appendPixelGridOverlay();
        pipelinePanel.refresh();
        return;
      }
    }

    function samplePixelFromEvent(event: PointerEvent): void {
      if (!lastImageViewport || !targetRenderTarget) {
        pixelSample = undefined;
        pixelInspectorPanel.refresh();
        return;
      }

      const contentRect = toCssContentRect(lastImageViewport);
      const inside =
        event.clientX >= contentRect.left &&
        event.clientX <= contentRect.right &&
        event.clientY >= contentRect.top &&
        event.clientY <= contentRect.bottom;
      if (!inside) {
        pixelSample = undefined;
        pixelInspectorPanel.refresh();
        return;
      }

      const x = clampToSlider(
        Math.floor(((event.clientX - contentRect.left) / contentRect.width) * state.width),
        0,
        state.width - 1,
      );
      const y = clampToSlider(
        Math.floor(((event.clientY - contentRect.top) / contentRect.height) * state.height),
        0,
        state.height - 1,
      );

      if (
        state.mode === 'cpuRaster' &&
        visualizationUsesCpuStructureOverlay(state.rasterVisualization)
      ) {
        pixelSample = undefined;
        pixelInspectorPanel.refresh();
        return;
      }

      if (
        state.mode === 'cpuRaster' &&
        visualizationUsesCpuRasterBuffer(state.rasterVisualization) &&
        cpuRasterResult
      ) {
        const pixelIndex = y * state.width + x;
        const offset = pixelIndex * 4;
        const data = cpuRasterResult.imageData.data;
        const depth = cpuRasterResult.depthBuffer[pixelIndex];
        const barycentricOffset = pixelIndex * 3;
        const b0 = cpuRasterResult.barycentricBuffer[barycentricOffset];
        const b1 = cpuRasterResult.barycentricBuffer[barycentricOffset + 1];
        const b2 = cpuRasterResult.barycentricBuffer[barycentricOffset + 2];
        const barycentric = Number.isFinite(b0) && Number.isFinite(b1) && Number.isFinite(b2)
          ? [b0, b1, b2] as [number, number, number]
          : undefined;
        pixelSample = {
          x,
          y,
          rgba: [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]],
          depth: Number.isFinite(depth) ? depth : undefined,
          barycentric,
        };
        pixelInspectorPanel.refresh();
        return;
      }

      const rgba = new Uint8Array(4);
      renderer.readRenderTargetPixels(targetRenderTarget, x, state.height - 1 - y, 1, 1, rgba);
      pixelSample = { x, y, rgba: [rgba[0], rgba[1], rgba[2], rgba[3]] };
      pixelInspectorPanel.refresh();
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
      samplePixelFromEvent(event);
    }

    function handleCanvasWheel(event: WheelEvent): void {
      updateControlsEnabled(event);
    }

    function render(): void {
      if (disposed) {
        return;
      }

      animationFrameId = requestAnimationFrame(render);
      resizeRendererToStage();
      controls.update();

      if (calibrationDirty) {
        snapshot = makeSnapshot(state);
        updateCalibrationConsumers(snapshot);
        calibrationDirty = false;
      }

      if (!targetRenderTarget) {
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
      lastImageViewport = imageViewport;

      observerCamera.aspect = observerViewport.width / observerViewport.height;
      observerCamera.updateProjectionMatrix();

      setViewportAndScissor(observerViewport);
      renderer.clear(true, true, true);
      renderer.render(scene, observerCamera);

      setViewportAndScissor(imageViewport);
      renderer.clear(true, true, true);
      renderer.render(imageScene, imageCamera);

      renderer.setScissorTest(false);
      updateImageOverlay(imageViewport);
    }

    resetButton.addEventListener('click', resetState);
    canvas.addEventListener('pointermove', handleCanvasPointerMove);
    canvas.addEventListener('wheel', handleCanvasWheel);
    refreshPanels();
    markCalibrationDirty();
    render();

    return {
      dispose(): void {
        disposed = true;
        cancelAnimationFrame(animationFrameId);
        resetButton.removeEventListener('click', resetState);
        canvas.removeEventListener('pointermove', handleCanvasPointerMove);
        canvas.removeEventListener('wheel', handleCanvasWheel);
        targetRenderTarget?.dispose();
        controls.dispose();
        disposeObject(scene);
        disposeObject(imageScene);
        renderer.dispose();
        stage.replaceChildren();
        controlMount.replaceChildren();
        headerActions.replaceChildren();
      },
    };
  },
};
