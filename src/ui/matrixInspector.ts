import type { Matrix3, Matrix4, Vec3 } from '../camera/types';
import { formatNumber } from './format';

export interface MatrixInspectorValues {
  K: Matrix3;
  R: Matrix3;
  t: Vec3;
  Rt: number[][];
  cameraToWorldCv: Matrix4;
  webGlView: Matrix4;
  webGlProjection: Matrix4;
}

export interface MatrixInspector {
  element: HTMLElement;
  update(values: MatrixInspectorValues): void;
}

function matrixTable(rows: number[][]): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'matrix-table';
  for (const row of rows) {
    const tr = document.createElement('tr');
    for (const value of row) {
      const td = document.createElement('td');
      td.textContent = formatNumber(value, 3);
      tr.append(td);
    }
    table.append(tr);
  }
  return table;
}

function matrix3Rows(matrix: Matrix3): number[][] {
  return [
    [matrix[0], matrix[1], matrix[2]],
    [matrix[3], matrix[4], matrix[5]],
    [matrix[6], matrix[7], matrix[8]],
  ];
}

function matrix4Rows(matrix: Matrix4): number[][] {
  return [
    [matrix[0], matrix[1], matrix[2], matrix[3]],
    [matrix[4], matrix[5], matrix[6], matrix[7]],
    [matrix[8], matrix[9], matrix[10], matrix[11]],
    [matrix[12], matrix[13], matrix[14], matrix[15]],
  ];
}

function addBlock(container: HTMLElement, title: string, rows: number[][]): void {
  const details = document.createElement('details');
  details.open = title === 'K' || title === '[R | t]';
  const summary = document.createElement('summary');
  summary.textContent = title;
  details.append(summary, matrixTable(rows));
  container.append(details);
}

export function createMatrixInspector(): MatrixInspector {
  const section = document.createElement('section');
  section.className = 'control-section matrix-section';
  section.innerHTML = '<h2>Matrix Inspector</h2>';
  const content = document.createElement('div');
  section.append(content);

  return {
    element: section,
    update(values) {
      content.replaceChildren();
      addBlock(content, 'K', matrix3Rows(values.K));
      addBlock(content, 'R', matrix3Rows(values.R));
      addBlock(content, 't', [[values.t[0]], [values.t[1]], [values.t[2]]]);
      addBlock(content, '[R | t]', values.Rt);
      addBlock(content, 'camera-to-world CV', matrix4Rows(values.cameraToWorldCv));
      addBlock(content, 'WebGL view', matrix4Rows(values.webGlView));
      addBlock(content, 'WebGL projection', matrix4Rows(values.webGlProjection));
    },
  };
}
