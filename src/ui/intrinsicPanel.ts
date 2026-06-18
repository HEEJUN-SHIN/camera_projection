export interface IntrinsicPanelValues {
  width: number;
  height: number;
  fx: number;
  fy: number;
  fovXDeg: number;
  fovYDeg: number;
  cx: number;
  cy: number;
  skew: number;
  near: number;
  far: number;
  showPrincipalPoint: boolean;
}

export type IntrinsicPanelKey = Exclude<keyof IntrinsicPanelValues, 'showPrincipalPoint'>;
type IntrinsicInputKey = IntrinsicPanelKey | 'showPrincipalPoint';
type SliderBound = number | ((values: IntrinsicPanelValues) => number);

export interface IntrinsicPanel {
  element: HTMLElement;
  refresh(values: IntrinsicPanelValues): void;
}

interface FieldDefinition {
  key: IntrinsicPanelKey;
  label: string;
  step: number;
  min?: number;
  max?: number;
  sliderMin: SliderBound;
  sliderMax: SliderBound;
}

const fields: FieldDefinition[] = [
  { key: 'width', label: 'Width', step: 1, min: 1, sliderMin: 320, sliderMax: 3840 },
  { key: 'height', label: 'Height', step: 1, min: 1, sliderMin: 240, sliderMax: 2160 },
  { key: 'fx', label: 'fx', step: 5, min: 1, sliderMin: 50, sliderMax: 3000 },
  { key: 'fy', label: 'fy', step: 5, min: 1, sliderMin: 50, sliderMax: 3000 },
  { key: 'fovXDeg', label: 'FOV x', step: 0.1, min: 0.1, max: 179.9, sliderMin: 10, sliderMax: 160 },
  { key: 'fovYDeg', label: 'FOV y', step: 0.1, min: 0.1, max: 179.9, sliderMin: 10, sliderMax: 160 },
  { key: 'cx', label: 'cx', step: 1, sliderMin: 0, sliderMax: (values) => values.width },
  { key: 'cy', label: 'cy', step: 1, sliderMin: 0, sliderMax: (values) => values.height },
  { key: 'skew', label: 'skew', step: 1, sliderMin: -500, sliderMax: 500 },
  { key: 'near', label: 'Near', step: 0.01, min: 0.001, sliderMin: 0.001, sliderMax: 10 },
  { key: 'far', label: 'Far', step: 0.1, min: 0.01, sliderMin: 1, sliderMax: 100 },
];

function sliderBound(bound: SliderBound, values: IntrinsicPanelValues): number {
  return typeof bound === 'function' ? bound(values) : bound;
}

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createIntrinsicPanel(
  values: IntrinsicPanelValues,
  onChange: (key: IntrinsicPanelKey, value: number) => void,
  onPrincipalPointToggle: (value: boolean) => void,
): IntrinsicPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>OpenCV Intrinsics</h2>';

  const numberInputs = new Map<IntrinsicInputKey, HTMLInputElement>();
  const rangeInputs = new Map<IntrinsicPanelKey, HTMLInputElement>();
  for (const field of fields) {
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
    range.min = String(sliderBound(field.sliderMin, values));
    range.max = String(sliderBound(field.sliderMax, values));
    range.value = String(clampToSlider(values[field.key], Number(range.min), Number(range.max)));
    const input = document.createElement('input');
    input.className = 'field-number';
    input.type = 'number';
    input.step = String(field.step);
    if (field.min !== undefined) {
      input.min = String(field.min);
    }
    if (field.max !== undefined) {
      input.max = String(field.max);
    }
    input.value = String(values[field.key]);
    range.addEventListener('input', () => {
      const nextValue = Number(range.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });
    input.addEventListener('input', () => {
      const nextValue = Number(input.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });
    controls.append(range, input);
    label.append(labelText, controls);
    section.append(label);
    numberInputs.set(field.key, input);
    rangeInputs.set(field.key, range);

    if (field.key === 'cy') {
      const principalPointToggle = document.createElement('label');
      principalPointToggle.className = 'checkbox-field intrinsic-checkbox';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = values.showPrincipalPoint;
      checkbox.addEventListener('change', () => onPrincipalPointToggle(checkbox.checked));
      const text = document.createElement('span');
      text.textContent = 'Principal point overlay';
      principalPointToggle.append(checkbox, text);
      section.append(principalPointToggle);
      numberInputs.set('showPrincipalPoint', checkbox);
    }
  }

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of numberInputs) {
        if (key === 'showPrincipalPoint') {
          input.checked = nextValues.showPrincipalPoint;
          continue;
        }
        const value = nextValues[key];
        if (document.activeElement !== input) {
          input.value = String(Number.isInteger(value) ? value : Number(value.toFixed(4)));
        }
      }
      for (const field of fields) {
        const range = rangeInputs.get(field.key);
        if (!range) {
          continue;
        }
        const min = sliderBound(field.sliderMin, nextValues);
        const max = sliderBound(field.sliderMax, nextValues);
        range.min = String(min);
        range.max = String(max);
        if (document.activeElement !== range) {
          range.value = String(clampToSlider(nextValues[field.key], min, max));
        }
      }
    },
  };
}
