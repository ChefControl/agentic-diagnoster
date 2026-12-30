import type { Line } from './content';

const el = (id: string) => document.getElementById(id)!;

const node = (tag: string, text = '', className = ''): HTMLElement => {
  const n = document.createElement(tag);
  n.textContent = text;
  if (className) n.className = className;
  return n;
};

export interface Screen {
  heading?: string;
  text?: string;
  extra?: HTMLElement[];
  buttons: [label: string, action: () => void][];
  /** Let the room show through. */
  over?: boolean;
}

export class UI {
  private readonly screen = el('screen');
  private readonly prompt = el('prompt');
  private readonly sub = el('subtitle');
  private readonly blackout = el('black');
  private promptKey = '';

  show({ heading, text, extra = [], buttons, over = false }: Screen): void {
    const body = node('div');
    if (heading) body.append(node('h1', heading));
    if (text) body.append(node('p', text));
    body.append(...extra);
    for (const [label, action] of buttons) {
      const b = node('button', label);
      b.addEventListener('click', action);
      body.append(b);
    }
    this.screen.replaceChildren(body);
    this.screen.classList.toggle('over', over);
    this.screen.setAttribute('aria-label', heading ?? text ?? '');
    this.screen.hidden = false;
    this.screen.scrollTop = 0;
    body.querySelector('button')?.focus({ preventScroll: true });
  }

  hide(): void {
    this.screen.hidden = true;
    this.screen.replaceChildren();
  }

  /** A key and what it does, with an optional quieter second line. `low` clears the held object. */
  setPrompt(key: string, label: string, hint = '', low = false): void {
    const id = `${key}|${label}|${hint}`;
    if (id === this.promptKey) return;
    this.promptKey = id;
    this.prompt.replaceChildren();
    this.prompt.classList.toggle('low', low);
    if (key) this.prompt.append(node('kbd', key));
    if (label) this.prompt.append(label);
    if (hint) this.prompt.append(node('small', hint));
  }

  subtitle(line: Line | null): void {
    this.sub.replaceChildren();
    if (line) this.sub.append(node('b', line.speaker), line.text);
  }

  black(on: boolean, seconds: number): void {
    this.blackout.style.transition = seconds > 0 ? `opacity ${seconds}s ease-in-out` : 'none';
    this.blackout.style.opacity = on ? '1' : '0';
  }

  dot(visible: boolean): void {
    el('dot').hidden = !visible;
  }
}

export function supportPanel(support: {
  isPlaceholder: boolean;
  notice: string;
  resources: { name: string; detail: string }[];
}): HTMLElement {
  const panel = node('div', '', support.isPlaceholder ? 'support placeholder' : 'support');
  if (support.isPlaceholder) panel.append(node('strong', support.notice));
  for (const r of support.resources) {
    const row = node('div', r.name);
    row.append(node('span', r.detail));
    panel.append(row);
  }
  return panel;
}
