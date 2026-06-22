import type { LabDefinition } from '../labs/types';

export interface AppShell {
  stage: HTMLElement;
  controlMount: HTMLElement;
  headerActions: HTMLElement;
  overlayMount: HTMLElement;
  setTitle(title: string): void;
  setActiveLab(id: string): void;
}

function labInitialTitle(labs: LabDefinition[]): string {
  return labs[0]?.title ?? 'Camera Projection Visualizer';
}

export function createAppShell(
  root: HTMLElement,
  labs: LabDefinition[],
  onLabSelect: (id: string) => void,
): AppShell {
  root.innerHTML = `
    <div class="app-shell">
      <div class="lab-switcher" id="labSwitcher">
        <button
          type="button"
          class="lab-switcher-button"
          id="labSwitcherButton"
          aria-haspopup="menu"
          aria-expanded="false"
        >
          <span class="lab-switcher-kicker">Change Lab</span>
          <span class="lab-switcher-current" id="labSwitcherCurrent">${labInitialTitle(labs)}</span>
          <span class="lab-switcher-chevron" aria-hidden="true">v</span>
        </button>
        <div class="lab-menu" id="labMenu" role="menu" hidden></div>
      </div>
      <main class="stage" id="stage"></main>
      <aside class="control-panel">
        <header class="app-header">
          <div class="header-title-group">
            <h1 id="labTitle">${labInitialTitle(labs)}</h1>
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
  const switcher = root.querySelector<HTMLElement>('#labSwitcher')!;
  const switcherButton = root.querySelector<HTMLButtonElement>('#labSwitcherButton')!;
  const currentLabel = root.querySelector<HTMLElement>('#labSwitcherCurrent')!;
  const menu = root.querySelector<HTMLElement>('#labMenu')!;

  const menuItems = new Map<string, HTMLButtonElement>();

  function closeMenu(): void {
    menu.hidden = true;
    switcherButton.setAttribute('aria-expanded', 'false');
  }

  function openMenu(): void {
    menu.hidden = false;
    switcherButton.setAttribute('aria-expanded', 'true');
  }

  for (const lab of labs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lab-menu-item';
    button.setAttribute('role', 'menuitem');

    const titleElement = document.createElement('span');
    titleElement.className = 'lab-menu-item-title';
    titleElement.textContent = lab.title;
    button.append(titleElement);

    if (lab.category || lab.description) {
      const meta = document.createElement('span');
      meta.className = 'lab-menu-item-meta';
      meta.textContent = [lab.category, lab.description].filter(Boolean).join(' - ');
      button.append(meta);
    }

    button.addEventListener('click', () => {
      closeMenu();
      onLabSelect(lab.id);
    });
    menu.append(button);
    menuItems.set(lab.id, button);
  }

  switcherButton.addEventListener('click', () => {
    if (menu.hidden) {
      openMenu();
    } else {
      closeMenu();
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!switcher.contains(event.target as Node)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeMenu();
      switcherButton.focus();
    }
  });

  return {
    stage,
    controlMount,
    headerActions,
    overlayMount,
    setTitle(nextTitle: string): void {
      title.textContent = nextTitle;
      currentLabel.textContent = nextTitle;
    },
    setActiveLab(id: string): void {
      for (const [labId, button] of menuItems) {
        const active = labId === id;
        button.classList.toggle('active', active);
        if (active) {
          button.setAttribute('aria-current', 'true');
        } else {
          button.removeAttribute('aria-current');
        }
      }
    },
  };
}
