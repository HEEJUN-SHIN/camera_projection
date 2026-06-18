export interface PhysicalCameraPanelValues {
  sensorWidthMm: number;
  sensorHeightMm: number;
  focalLengthMm: number;
  pixelWidthUm: number;
  pixelHeightUm: number;
}

export type PhysicalCameraPanelKey = Exclude<keyof PhysicalCameraPanelValues, 'pixelWidthUm' | 'pixelHeightUm'>;

export interface PhysicalCameraPanel {
  element: HTMLElement;
  refresh(values: PhysicalCameraPanelValues): void;
}

interface FieldDefinition {
  key: PhysicalCameraPanelKey;
  label: string;
  step: number;
  min: number;
  sliderMin: number;
  sliderMax: number;
}

const fields: FieldDefinition[] = [
  { key: 'sensorWidthMm', label: 'Sensor W', step: 0.1, min: 0.1, sliderMin: 1, sliderMax: 50 },
  { key: 'sensorHeightMm', label: 'Sensor H', step: 0.1, min: 0.1, sliderMin: 1, sliderMax: 40 },
  { key: 'focalLengthMm', label: 'Focal mm', step: 0.1, min: 0.1, sliderMin: 1, sliderMax: 100 },
];

function clampToSlider(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createPhysicalCameraPanel(
  values: PhysicalCameraPanelValues,
  onChange: (key: PhysicalCameraPanelKey, value: number) => void,
): PhysicalCameraPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Physical Camera</h2>';

  const numberInputs = new Map<PhysicalCameraPanelKey, HTMLInputElement>();
  const rangeInputs = new Map<PhysicalCameraPanelKey, HTMLInputElement>();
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

  const derivedList = document.createElement('dl');
  derivedList.className = 'derived-list';
  const pixelWidthValue = document.createElement('strong');
  const pixelHeightValue = document.createElement('strong');
  derivedList.innerHTML = `
    <div class="derived-row">
      <dt>Pixel W</dt>
      <dd></dd>
    </div>
    <div class="derived-row">
      <dt>Pixel H</dt>
      <dd></dd>
    </div>
  `;
  derivedList.querySelectorAll('dd')[0].append(pixelWidthValue);
  derivedList.querySelectorAll('dd')[1].append(pixelHeightValue);
  section.append(derivedList);

  function refreshDerivedValues(nextValues: PhysicalCameraPanelValues): void {
    pixelWidthValue.textContent = `${nextValues.pixelWidthUm.toFixed(3)} um/px`;
    pixelHeightValue.textContent = `${nextValues.pixelHeightUm.toFixed(3)} um/px`;
  }

  refreshDerivedValues(values);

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
      refreshDerivedValues(nextValues);
    },
  };
}
