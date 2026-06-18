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

export interface PointInspector {
  element: HTMLElement;
  selectedId(): string;
  update(inspection: PointInspection): void;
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

export function createPointInspector(
  points: TestPoint[],
  initialPointId: string,
  onSelect: (id: string) => void,
): PointInspector {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Point Inspector</h2>';

  const select = document.createElement('select');
  select.className = 'point-select';
  for (const point of points) {
    const option = document.createElement('option');
    option.value = point.id;
    option.textContent = point.label;
    select.append(option);
  }
  select.value = initialPointId;
  select.addEventListener('change', () => onSelect(select.value));
  section.append(select);

  const content = document.createElement('div');
  content.className = 'kv-list';
  section.append(content);

  return {
    element: section,
    selectedId: () => select.value,
    update(inspection) {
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
