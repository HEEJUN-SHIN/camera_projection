import { calibrationLab } from './calibration/CalibrationLab';
import { renderLab } from './render/RenderLab';
import type { LabDefinition } from './types';

export const labs: LabDefinition[] = [calibrationLab, renderLab];
