import { el } from './dom';
import { divider } from './icons';

export type ButtonKind = 'plain' | 'primary' | 'danger';

/** Engraved plaque button with a gem stud at each end. */
export function plaqueButton(label: string, kind: ButtonKind, onClick: () => void): HTMLButtonElement {
  return el(
    'button',
    { class: kind === 'plain' ? 'btn' : `btn ${kind}`, attrs: { type: 'button' }, onClick },
    el('span', { class: 'gem' }),
    label,
    el('span', { class: 'gem' }),
  );
}

export interface DialogOptions {
  heading: string;
  /** Colours the heading: gold for a win (default), red for a loss, bone for a draw. */
  tone?: 'win' | 'loss' | 'draw';
  text?: string;
  content?: Node;
  buttons?: Array<{ label: string; kind: ButtonKind; onClick: () => void }>;
}

/** Shows a framed dialog over the stage. Returns a function that closes it. */
export function openDialog(stage: HTMLElement, options: DialogOptions): () => void {
  const dialog = el(
    'div',
    { class: `plaque dialog ${options.tone ?? 'win'}`, attrs: { role: 'dialog', 'aria-modal': 'true' } },
    el('h2', { class: 'title-gold', text: options.heading }),
    el('div', { html: divider() }),
    options.text ? el('p', { text: options.text }) : null,
    options.content,
    options.buttons?.length
      ? el('div', { class: 'buttons' }, ...options.buttons.map((b) => plaqueButton(b.label, b.kind, b.onClick)))
      : null,
  );
  const scrim = el('div', { class: 'scrim' }, dialog);
  stage.append(scrim);
  return () => scrim.remove();
}
