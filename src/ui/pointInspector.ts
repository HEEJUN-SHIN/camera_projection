import type { Vec2, Vec3 } from '../camera/types';
import type { TestPoint } from '../scene/createTestScene';
import { formatBoolean, formatNumber } from './format';

export interface PointInspection {
  pointWorld: Vec3;
  pointCameraCv: Vec3;
  normalized: Vec2;
  pixel: Vec2;
  behindCamera: boolean;
  outsideNearFar: boolean;
  outsideImageBounds: boolean;
}

export interface PointInspectorValues {
  points: TestPoint[];
  selectedPointId: string;
  showProjectedPoint: boolean;
}

export interface PointInspector {
  element: HTMLElement;
  selectedId(): string;
  refresh(values: PointInspectorValues): void;
  update(inspection?: PointInspection): void;
}

interface PointInspectorCallbacks {
  onSelect(id: string): void;
  onAdd(): void;
  onWorldChange(id: string, axis: 0 | 1 | 2, value: number): void;
  onProjectionToggle(value: boolean): void;
}

function row(label: string, value: string): HTMLElement {
  const item = document.createElement('div');
  item.className = 'kv-row';
  const key = document.createElement('span');
  key.textContent = label;
  const val = document.createElement('strong');
  val.textContent = value;
  item.append(key, val);
  return item;
}

function vec2(value: Vec2): string {
  return `${formatNumber(value[0])}, ${formatNumber(value[1])}`;
}

function vec3(value: Vec3): string {
  return `${formatNumber(value[0])}, ${formatNumber(value[1])}, ${formatNumber(value[2])}`;
}

function pointAxisBounds(axis: number): { min: number; max: number } {
  if (axis === 1) {
    return { min: -2, max: 6 };
  }
  return { min: -6, max: 6 };
}

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createPointInspector(
  initialValues: PointInspectorValues,
  callbacks: PointInspectorCallbacks,
): PointInspector {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Point Inspector</h2>';

  const toolbar = document.createElement('div');
  toolbar.className = 'point-toolbar';

  const select = document.createElement('select');
  select.className = 'point-select';
  select.addEventListener('change', () => callbacks.onSelect(select.value));

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.textContent = 'Add Point';
  addButton.addEventListener('click', callbacks.onAdd);
  toolbar.append(select, addButton);
  section.append(toolbar);

  const worldEditor = document.createElement('div');
  worldEditor.className = 'point-coordinate-grid';
  const worldInputs = [0, 1, 2].map((axis) => {
    const bounds = pointAxisBounds(axis);
    const label = document.createElement('label');
    label.className = 'point-coordinate-field';
    const text = document.createElement('span');
    text.textContent = axis === 0 ? 'Pw.x' : axis === 1 ? 'Pw.y' : 'Pw.z';
    const controls = document.createElement('span');
    controls.className = 'point-coordinate-controls';
    const range = document.createElement('input');
    range.type = 'range';
    range.step = '0.05';
    range.min = String(bounds.min);
    range.max = String(bounds.max);
    const input = document.createElement('input');
    input.className = 'field-number';
    input.type = 'number';
    input.step = '0.05';
    range.addEventListener('input', () => {
      const value = Number(range.value);
      if (Number.isFinite(value) && select.value) {
        callbacks.onWorldChange(select.value, axis as 0 | 1 | 2, value);
      }
    });
    input.addEventListener('input', () => {
      const value = Number(input.value);
      if (Number.isFinite(value) && select.value) {
        callbacks.onWorldChange(select.value, axis as 0 | 1 | 2, value);
      }
    });
    controls.append(range, input);
    label.append(text, controls);
    worldEditor.append(label);
    return { input, range };
  });
  section.append(worldEditor);

  const projectionToggle = document.createElement('label');
  projectionToggle.className = 'checkbox-field';
  const projectionInput = document.createElement('input');
  projectionInput.type = 'checkbox';
  projectionInput.addEventListener('change', () => callbacks.onProjectionToggle(projectionInput.checked));
  const projectionText = document.createElement('span');
  projectionText.textContent = 'Selected point projection';
  projectionToggle.append(projectionInput, projectionText);
  section.append(projectionToggle);

  const content = document.createElement('div');
  content.className = 'kv-list';
  section.append(content);

  function selectedPoint(values: PointInspectorValues): TestPoint | undefined {
    return values.points.find((point) => point.id === values.selectedPointId) ?? values.points[0];
  }

  function refreshOptions(values: PointInspectorValues): void {
    const point = selectedPoint(values);
    select.replaceChildren();
    for (const entry of values.points) {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.label;
      select.append(option);
    }

    select.disabled = values.points.length === 0;
    select.value = point?.id ?? '';
    projectionInput.checked = values.showProjectedPoint;

    for (let axis = 0; axis < worldInputs.length; axis += 1) {
      const { input, range } = worldInputs[axis];
      const bounds = pointAxisBounds(axis);
      input.disabled = !point;
      range.disabled = !point;
      if (document.activeElement !== input) {
        input.value = point ? String(formatNumber(point.world[axis])) : '';
      }
      if (document.activeElement !== range) {
        range.value = point ? String(clampToSlider(point.world[axis], bounds.min, bounds.max)) : '0';
      }
    }
  }

  refreshOptions(initialValues);

  return {
    element: section,
    selectedId: () => select.value,
    refresh: refreshOptions,
    update(inspection) {
      if (!inspection) {
        content.replaceChildren(
          row('Pw', '-'),
          row('Pc', '-'),
          row('x/z, y/z', '-'),
          row('u, v', '-'),
          row('Behind camera', '-'),
          row('Outside near/far', '-'),
          row('Outside image', '-'),
        );
        return;
      }

      content.replaceChildren(
        row('Pw', vec3(inspection.pointWorld)),
        row('Pc', vec3(inspection.pointCameraCv)),
        row('x/z, y/z', vec2(inspection.normalized)),
        row('u, v', vec2(inspection.pixel)),
        row('Behind camera', formatBoolean(inspection.behindCamera)),
        row('Outside near/far', formatBoolean(inspection.outsideNearFar)),
        row('Outside image', formatBoolean(inspection.outsideImageBounds)),
      );
    },
  };
}
