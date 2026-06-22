import './style.css';
import { labs } from './labs/registry';
import type { MountedLab } from './labs/types';
import { createAppShell } from './ui/AppShell';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Missing #app root element');
}

if (labs.length === 0) {
  throw new Error('No labs registered');
}

let activeLab: MountedLab | undefined;
let activeLabId: string | undefined;

const shell = createAppShell(app, labs, activateLab);

function clearLabContainers(): void {
  shell.stage.replaceChildren();
  shell.controlMount.replaceChildren();
  shell.headerActions.replaceChildren();
  shell.overlayMount.replaceChildren();
}

function activateLab(id: string): void {
  if (id === activeLabId) {
    return;
  }

  const lab = labs.find((entry) => entry.id === id);
  if (!lab) {
    throw new Error(`Unknown lab: ${id}`);
  }

  const previousLab = activeLab;
  activeLab = undefined;
  activeLabId = undefined;

  try {
    previousLab?.dispose();
  } catch (error) {
    console.error('Failed to dispose active lab before switching.', error);
  } finally {
    clearLabContainers();
  }

  shell.setTitle(lab.title);
  shell.setActiveLab(lab.id);

  activeLab = lab.mount({
    stage: shell.stage,
    controlMount: shell.controlMount,
    headerActions: shell.headerActions,
    overlayMount: shell.overlayMount,
    setTitle: shell.setTitle,
  });
  activeLabId = lab.id;
}

activateLab(labs[0].id);
