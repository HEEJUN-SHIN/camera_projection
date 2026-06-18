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
}

const fields: FieldDefinition[] = [
  { key: 'width', label: 'Width', step: 1, min: 1 },
  { key: 'height', label: 'Height', step: 1, min: 1 },
  { key: 'fx', label: 'fx', step: 5, min: 1 },
  { key: 'fy', label: 'fy', step: 5, min: 1 },
  { key: 'fovXDeg', label: 'FOV x', step: 0.1, min: 0.1, max: 179.9 },
  { key: 'fovYDeg', label: 'FOV y', step: 0.1, min: 0.1, max: 179.9 },
  { key: 'cx', label: 'cx', step: 1 },
  { key: 'cy', label: 'cy', step: 1 },
  { key: 'skew', label: 'skew', step: 1 },
  { key: 'near', label: 'Near', step: 0.01, min: 0.001 },
  { key: 'far', label: 'Far', step: 0.1, min: 0.01 },
];

export function createIntrinsicPanel(
  values: IntrinsicPanelValues,
  onChange: (key: IntrinsicPanelKey, value: number) => void,
  onPrincipalPointToggle: (value: boolean) => void,
): IntrinsicPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>OpenCV Intrinsics</h2>';

  const inputs = new Map<IntrinsicInputKey, HTMLInputElement>();
  for (const field of fields) {
    const label = document.createElement('label');
    label.className = 'field';
    const labelText = document.createElement('span');
    labelText.className = 'field-label';
    labelText.textContent = field.label;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = String(field.step);
    if (field.min !== undefined) {
      input.min = String(field.min);
    }
    if (field.max !== undefined) {
      input.max = String(field.max);
    }
    input.value = String(values[field.key]);
    input.addEventListener('input', () => {
      const nextValue = Number(input.value);
      if (Number.isFinite(nextValue)) {
        onChange(field.key, nextValue);
      }
    });
    label.append(labelText, input);
    section.append(label);
    inputs.set(field.key, input);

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
      inputs.set('showPrincipalPoint', checkbox);
    }
  }

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of inputs) {
        if (key === 'showPrincipalPoint') {
          input.checked = nextValues.showPrincipalPoint;
          continue;
        }
        const value = nextValues[key];
        if (document.activeElement !== input) {
          input.value = String(Number.isInteger(value) ? value : Number(value.toFixed(4)));
        }
      }
    },
  };
}
