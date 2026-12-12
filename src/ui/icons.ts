/** Inline SVG artwork. Everything is drawn in code, so no image files are needed. */

const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z"/></svg>`,
  rotate: `<svg viewBox="0 0 24 24" ${stroke}><path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.5 4v4.2h-4.2"/></svg>`,
  topView: `<svg viewBox="0 0 24 24" ${stroke}><path d="M12 3l9 9-9 9-9-9z"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>`,
  tilted: `<svg viewBox="0 0 24 24" ${stroke}><path d="M6 8h12l3.5 10h-19z"/><path d="M9.3 8L7.5 18M14.7 8l1.8 10M4.4 12.7h15.2"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" ${stroke}><path d="M6.5 11h11v9h-11z"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>`,
  /** Crown: the player's crest. */
  crown: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 16.5l-1.5-9 5 4 4-7 4 7 5-4-1.5 9z"/><path d="M4.5 18.2h15v2h-15z"/></svg>`,
  /** Horned helm: the opponent's crest. */
  helm: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5.5c-3.2 0-5.2 2.4-5.2 5.8v3.2l2 2V20h6.4v-3.5l2-2v-3.2c0-3.4-2-5.800-5.2-5.800zM9 12h2.300v1.600H9zm3.700 0H15v1.600h-2.300z" fill-rule="evenodd"/><path d="M6.600 9.300C3.600 8.600 2.500 5.800 3 3c1 2.300 2.600 3.400 4.800 3.700zM17.400 9.300c3-.7 4.100-3.500 3.600-6.300-1 2.300-2.600 3.400-4.800 3.700z"/></svg>`,
};

let gradientId = 0;

/** Ornamental rule: a line broken by three diamonds. */
export function divider(): string {
  return `<svg class="divider" viewBox="0 0 220 14" aria-hidden="true">
    <path d="M4 7h82M134 7h82" stroke="#6e5a2a" stroke-width="1"/>
    <path d="M0 7l4-2.500L8 7l-4 2.500zM212 7l4-2.500 4 2.500-4 2.500z" fill="#6e5a2a"/>
    <path d="M110 1l6 6-6 6-6-6z" fill="#c9a24a" stroke="#1a1408" stroke-width=".6"/>
    <path d="M95 7l4-3 4 3-4 3zM117 7l4-3 4 3-4 3z" fill="#8a6f2e"/>
  </svg>`;
}

/** Title crest: a crowned sigil inside a double diamond. */
export function sigil(): string {
  const gold = `sigil-gold-${gradientId++}`;
  return `<svg class="sigil" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <linearGradient id="${gold}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f6e3a8"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#6e5a2a"/>
      </linearGradient>
    </defs>
    <path d="M60 2v14M60 104v14M2 60h14M104 60h14" stroke="#6e5a2a" stroke-width="2"/>
    <path d="M60 8l52 52-52 52L8 60z" fill="#131017" stroke="url(#${gold})" stroke-width="3"/>
    <path d="M60 20l40 40-40 40-40-40z" fill="none" stroke="#6e5a2a" stroke-width="1"/>
    <path d="M38 72l-4-27 14 11 12-21 12 21 14-11-4 27z" fill="url(#${gold})" stroke="#1a1408" stroke-width="1.200"/>
    <path d="M38 76h44v6H38z" fill="url(#${gold})" stroke="#1a1408" stroke-width="1.200"/>
    <path d="M60 46l5 7-5 7-5-7z" fill="#c23b44" stroke="#1a1408" stroke-width="1"/>
    <path d="M60 8l5 5-5 5-5-5zM60 102l5 5-5 5-5-5zM8 60l5-5 5 5-5 5zM102 60l5-5 5 5-5 5z" fill="url(#${gold})" stroke="#1a1408" stroke-width=".800"/>
  </svg>`;
}
