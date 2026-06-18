export function formatNumber(value: number, precision = 4): string {
  if (!Number.isFinite(value)) {
    return String(value);
  }

  const absolute = Math.abs(value);
  if (absolute > 0 && (absolute < 0.001 || absolute >= 10000)) {
    return value.toExponential(3);
  }

  return value.toFixed(precision).replace(/\.?0+$/, '');
}

export function formatBoolean(value: boolean): string {
  return value ? 'yes' : 'no';
}
