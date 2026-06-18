export interface RenderingPanelValues {
  near: number;
  far: number;
}

export type RenderingPanelKey = keyof RenderingPanelValues;

export interface RenderingPanel {
  element: HTMLElement;
  refresh(values: RenderingPanelValues): void;
}

interface FieldDefinition {
  key: RenderingPanelKey;
  label: string;
  step: number;
  min: number;
  sliderMin: number;
  sliderMax: number;
}

const fields: FieldDefinition[] = [
  { key: 'near', label: 'Near', step: 0.01, min: 0.001, sliderMin: 0.001, sliderMax: 10 },
  { key: 'far', label: 'Far', step: 0.1, min: 0.01, sliderMin: 1, sliderMax: 100 },
];

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createRenderingPanel(
  values: RenderingPanelValues,
  onChange: (key: RenderingPanelKey, value: number) => void,
): RenderingPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Rendering / Clipping</h2>';

  const numberInputs = new Map<RenderingPanelKey, HTMLInputElement>();
  const rangeInputs = new Map<RenderingPanelKey, HTMLInputElement>();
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
    input.min = String(field.min);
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
