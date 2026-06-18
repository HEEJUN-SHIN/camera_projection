export interface ExtrinsicPanelValues {
  centerX: number;
  centerY: number;
  centerZ: number;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

export type ExtrinsicPanelKey = keyof ExtrinsicPanelValues;

export interface ExtrinsicPanel {
  element: HTMLElement;
  refresh(values: ExtrinsicPanelValues): void;
}

interface FieldDefinition {
  key: ExtrinsicPanelKey;
  label: string;
  step: number;
  sliderMin: number;
  sliderMax: number;
}

const fields: FieldDefinition[] = [
  { key: 'centerX', label: 'Cw.x', step: 0.05, sliderMin: -10, sliderMax: 10 },
  { key: 'centerY', label: 'Cw.y', step: 0.05, sliderMin: -5, sliderMax: 10 },
  { key: 'centerZ', label: 'Cw.z', step: 0.05, sliderMin: -10, sliderMax: 20 },
  { key: 'yawDeg', label: 'Yaw', step: 1, sliderMin: -180, sliderMax: 180 },
  { key: 'pitchDeg', label: 'Pitch', step: 1, sliderMin: -180, sliderMax: 180 },
  { key: 'rollDeg', label: 'Roll', step: 1, sliderMin: -180, sliderMax: 180 },
];

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createExtrinsicPanel(
  values: ExtrinsicPanelValues,
  onChange: (key: ExtrinsicPanelKey, value: number) => void,
): ExtrinsicPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Camera Pose (World)</h2>';

  const numberInputs = new Map<ExtrinsicPanelKey, HTMLInputElement>();
  const rangeInputs = new Map<ExtrinsicPanelKey, HTMLInputElement>();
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
    range.min = String(field.sliderMin);
    range.max = String(field.sliderMax);
    range.value = String(clampToSlider(values[field.key], field.sliderMin, field.sliderMax));
    const input = document.createElement('input');
    input.className = 'field-number';
    input.type = 'number';
    input.step = String(field.step);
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
  }

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of numberInputs) {
        const value = nextValues[key];
        if (document.activeElement !== input) {
          input.value = String(Number(value.toFixed(4)));
        }
      }
      for (const field of fields) {
        const range = rangeInputs.get(field.key);
        if (range && document.activeElement !== range) {
          range.value = String(clampToSlider(nextValues[field.key], field.sliderMin, field.sliderMax));
        }
      }
    },
  };
}
