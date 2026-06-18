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

const fields: Array<{ key: ExtrinsicPanelKey; label: string; step: number }> = [
  { key: 'centerX', label: 'Cw.x', step: 0.05 },
  { key: 'centerY', label: 'Cw.y', step: 0.05 },
  { key: 'centerZ', label: 'Cw.z', step: 0.05 },
  { key: 'yawDeg', label: 'Yaw', step: 1 },
  { key: 'pitchDeg', label: 'Pitch', step: 1 },
  { key: 'rollDeg', label: 'Roll', step: 1 },
];

export function createExtrinsicPanel(
  values: ExtrinsicPanelValues,
  onChange: (key: ExtrinsicPanelKey, value: number) => void,
): ExtrinsicPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Camera Pose (World)</h2>';

  const inputs = new Map<ExtrinsicPanelKey, HTMLInputElement>();
  for (const field of fields) {
    const label = document.createElement('label');
    label.className = 'field';
    label.innerHTML = `<span>${field.label}</span>`;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = String(field.step);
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

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of inputs) {
        const value = nextValues[key];
        if (document.activeElement !== input) {
          input.value = String(Number(value.toFixed(4)));
        }
      }
    },
  };
}
