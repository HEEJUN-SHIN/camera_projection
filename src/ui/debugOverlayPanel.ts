export interface DebugOverlayValues {
  showPrincipalPoint: boolean;
  showProjectedPoint: boolean;
}

export type DebugOverlayKey = keyof DebugOverlayValues;

export interface DebugOverlayPanel {
  element: HTMLElement;
  refresh(values: DebugOverlayValues): void;
}

const fields: Array<{ key: DebugOverlayKey; label: string }> = [
  { key: 'showPrincipalPoint', label: 'Principal point overlay' },
  { key: 'showProjectedPoint', label: 'Selected point projection' },
];

export function createDebugOverlayPanel(
  values: DebugOverlayValues,
  onChange: (key: DebugOverlayKey, value: boolean) => void,
): DebugOverlayPanel {
  const section = document.createElement('section');
  section.className = 'control-section';
  section.innerHTML = '<h2>Debug Overlays</h2>';

  const inputs = new Map<DebugOverlayKey, HTMLInputElement>();
  for (const field of fields) {
    const label = document.createElement('label');
    label.className = 'checkbox-field';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = values[field.key];
    input.addEventListener('change', () => onChange(field.key, input.checked));
    const text = document.createElement('span');
    text.textContent = field.label;
    label.append(input, text);
    section.append(label);
    inputs.set(field.key, input);
  }

  return {
    element: section,
    refresh(nextValues) {
      for (const [key, input] of inputs) {
        input.checked = nextValues[key];
      }
    },
  };
}
