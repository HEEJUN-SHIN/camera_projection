import type { LabDefinition } from '../labs/types';

export interface AppShell {
  stage: HTMLElement;
  controlMount: HTMLElement;
  headerActions: HTMLElement;
  overlayMount: HTMLElement;
  setTitle(title: string): void;
  setActiveLab(id: string): void;
}

export function createAppShell(
  root: HTMLElement,
  labs: LabDefinition[],
  onLabSelect: (id: string) => void,
): AppShell {
  root.innerHTML = `
    <div class="app-shell">
      <main class="stage" id="stage"></main>
      <aside class="control-panel">
        <header class="app-header">
          <div class="header-title-group">
            <h1 id="labTitle">Camera Parameter Edit</h1>
            <nav class="lab-tabs" aria-label="Labs"></nav>
          </div>
          <div class="header-actions" id="headerActions"></div>
        </header>
        <div id="controlMount"></div>
      </aside>
      <div id="overlayMount"></div>
    </div>
  `;

  const stage = root.querySelector<HTMLElement>('#stage')!;
  const controlMount = root.querySelector<HTMLElement>('#controlMount')!;
  const headerActions = root.querySelector<HTMLElement>('#headerActions')!;
  const overlayMount = root.querySelector<HTMLElement>('#overlayMount')!;
  const title = root.querySelector<HTMLHeadingElement>('#labTitle')!;
  const tabList = root.querySelector<HTMLElement>('.lab-tabs')!;

  const tabButtons = new Map<string, HTMLButtonElement>();
  for (const lab of labs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lab-tab';
    button.textContent = lab.title;
    button.addEventListener('click', () => onLabSelect(lab.id));
    tabList.append(button);
    tabButtons.set(lab.id, button);
  }

  return {
    stage,
    controlMount,
    headerActions,
    overlayMount,
    setTitle(nextTitle: string): void {
      title.textContent = nextTitle;
    },
    setActiveLab(id: string): void {
      for (const [labId, button] of tabButtons) {
        const active = labId === id;
        button.classList.toggle('active', active);
        if (active) {
          button.setAttribute('aria-current', 'page');
        } else {
          button.removeAttribute('aria-current');
        }
      }
    },
  };
}
