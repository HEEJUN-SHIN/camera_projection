export interface IntrinsicPanelValues {
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  skew: number;
  near: number;
  far: number;
}

export type IntrinsicPanelKey = keyof IntrinsicPanelValues;

export interface IntrinsicPanel {
  element: HTMLElement;
  refresh(values: IntrinsicPanelValues): void;
}

interface FieldDefinition {
  key: IntrinsicPanelKey;
  label: string;
  step: number;
  min?: number;
}

const fields: FieldDefinition[] = [
  { key: 'width', label: 'Width', step: 1, min: 1 },
  { key: 'height', label: 'Height', step: 1, min: 1 },
  { key: 'fx', label: 'fx', step: 5, min: 1 },
  { key: 'fy', label: 'fy', step: 5, min: 1 },
  { key: 'cx', label: 'cx', step: 1 },
  { key: 'cy', label: 'cy', step: 1 },
  { key: 'skew', label: 'skew', step: 1 },
  { key: 'near', label: 'Near', step: 0.01, min: 0.001 },
  { key: 'far', label: 'Far', step: 0.1, min: 0.01 },
];

export function createIntrinsicPanel(
  values: IntrinsicPanelValues,
  onChange: (key: IntrinsicPanelKey, value: number) => void,
  onReset: () => void,
): IntrinsicPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>OpenCV Intrinsics</h2>';

  const inputs = new Map<IntrinsicPanelKey, HTMLInputElement>();
  for (const field of fields) {
    const label = document.createElement('label');
    label.className = 'field';
    label.innerHTML = `<span>${field.label}</span>`;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = String(field.step);
    if (field.min !== undefined) {
      input.min = String(field.min);
    }
    input.value = String(values[field.key]);
    input.addEventListener('input', () => {
      const nextValue = Number(input.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });
    label.append(input);
    section.append(label);
    inputs.set(field.key, input);
  }

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'reset-button';
  reset.textContent = 'Reset';
  reset.addEventListener('click', onReset);
  section.append(reset);

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of inputs) {
        const value = nextValues[key];
        if (document.activeElement !== input) {
          input.value = String(Number.isInteger(value) ? value : Number(value.toFixed(4)));
        }
      }
    },
  };
}
