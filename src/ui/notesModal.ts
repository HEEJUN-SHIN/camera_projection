export interface NotesModal {
  element: HTMLElement;
  open(): void;
  close(): void;
  dispose(): void;
}

let nextDialogId = 1;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderInline(value: string): string {
  return escapeHtml(value).replace(/`([^`]+)`/g, '<code>$1</code>');
}

function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let codeLines: string[] = [];
  let inCode = false;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      html.push(`<p>${renderInline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      html.push(`<ul>${listItems.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ul>`);
      listItems = [];
    }
  };

  for (const line of lines) {
    if (line.startsWith('```')) {
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        flushParagraph();
        flushList();
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    if (trimmed.startsWith('# ')) {
      flushParagraph();
      flushList();
      html.push(`<h1>${renderInline(trimmed.slice(2))}</h1>`);
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      flushList();
      html.push(`<h2>${renderInline(trimmed.slice(3))}</h2>`);
      continue;
    }

    if (trimmed.startsWith('- ')) {
      flushParagraph();
      listItems.push(trimmed.slice(2));
      continue;
    }

    paragraph.push(trimmed);
  }

  flushParagraph();
  flushList();

  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }

  return html.join('');
}

export function createNotesModal(markdown: string, title = 'Notes'): NotesModal {
  const titleId = `notesTitle${nextDialogId}`;
  nextDialogId += 1;
  const backdrop = document.createElement('div');
  backdrop.className = 'notes-backdrop';
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <section class="notes-dialog" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <header class="notes-header">
        <h2 id="${titleId}">${escapeHtml(title)}</h2>
        <button type="button" class="notes-close-button" aria-label="Close concept notes">Close</button>
      </header>
      <article class="notes-content"></article>
    </section>
  `;

  const content = backdrop.querySelector<HTMLElement>('.notes-content')!;
  const closeButton = backdrop.querySelector<HTMLButtonElement>('.notes-close-button')!;
  content.innerHTML = renderMarkdown(markdown);

  const close = () => {
    backdrop.hidden = true;
  };

  const open = () => {
    backdrop.hidden = false;
    closeButton.focus();
  };

  const handleBackdropClick = (event: MouseEvent) => {
    if (event.target === backdrop) {
      close();
    }
  };
  const handleKeydown = (event: KeyboardEvent) => {
    if (!backdrop.hidden && event.key === 'Escape') {
      close();
    }
  };

  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', handleBackdropClick);
  window.addEventListener('keydown', handleKeydown);

  return {
    element: backdrop,
    open,
    close,
    dispose(): void {
      closeButton.removeEventListener('click', close);
      backdrop.removeEventListener('click', handleBackdropClick);
      window.removeEventListener('keydown', handleKeydown);
      backdrop.remove();
    },
  };
}
