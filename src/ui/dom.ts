type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  html?: string;
  text?: string;
  attrs?: Record<string, string>;
  onClick?: (event: MouseEvent) => void;
}

/** Tiny element builder: `el('div', { class: 'x' }, child, 'text')`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.html !== undefined) node.innerHTML = props.html;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.attrs) for (const [name, value] of Object.entries(props.attrs)) node.setAttribute(name, value);
  if (props.onClick) (node as HTMLElement).addEventListener('click', props.onClick);
  for (const child of children) if (child) node.append(child);
  return node;
}
