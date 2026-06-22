export interface MountedLab {
  dispose(): void;
}

export interface LabContext {
  stage: HTMLElement;
  controlMount: HTMLElement;
  headerActions: HTMLElement;
  overlayMount: HTMLElement;
  setTitle(title: string): void;
}

export interface LabDefinition {
  id: string;
  title: string;
  category?: string;
  description?: string;
  mount(context: LabContext): MountedLab;
}
