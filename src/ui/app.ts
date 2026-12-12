import { BLACK, type Color, KING, WHITE } from '../engine/types';
import type { MatchConfig } from '../game/match';
import { type TextKey, t } from '../i18n';
import { plaqueButton } from './dialog';
import { el } from './dom';
import { startEmbers } from './embers';
import { GameScreen } from './gameScreen';
import { ICONS, divider, sigil } from './icons';
import { pieceIcon } from '../render/pieceIcon';
import { installStoneTexture } from './stoneTexture';

type ColorChoice = 'white' | 'black' | 'random';

interface Screen {
  /** Handles the back button. Returns false when the screen has nowhere to go back to. */
  back(): boolean;
  dispose(): void;
}

/** Owns the stage and switches between the title, setup and match screens. */
export class App {
  private readonly stage = el('div', { class: 'stage' });
  private screen: Screen | null = null;
  private colorChoice: ColorChoice = 'white';

  constructor(root: HTMLElement) {
    installStoneTexture();
    root.append(this.stage);
    this.showTitle();
  }

  /** Android back button. Returns false when the app should be sent to the background. */
  back(): boolean {
    return this.screen?.back() ?? false;
  }

  private swap(screen: Screen): void {
    this.screen?.dispose();
    this.screen = screen;
  }

  private showTitle(): void {
    const node = el(
      'div',
      { class: 'screen title' },
      el('div', { html: sigil() }),
      el('h1', { class: 'title-gold logo' }, el('span', { text: 'Relic' }), el('span', { text: 'Gambit' })),
      el('div', { html: divider() }),
      el('p', { class: 'tagline', text: t('title.tagline') }),
      el('div', { class: 'spacer' }),
      plaqueButton(t('title.start'), 'primary', () => this.showSetup()),
      el('p', { class: 'version', text: t('title.version') }),
    );
    this.stage.append(node);
    const stopEmbers = startEmbers(node);
    this.swap({
      back: () => false,
      dispose: () => {
        stopEmbers();
        node.remove();
      },
    });
  }

  private showSetup(): void {
    const levels: Array<{ numeral: string; name: TextKey; locked: boolean }> = [
      { numeral: 'I', name: 'setup.easy', locked: false },
      { numeral: 'II', name: 'setup.normal', locked: true },
      { numeral: 'III', name: 'setup.hard', locked: true },
    ];
    const levelTiles = levels.map(({ numeral, name, locked }) =>
      el(
        'button',
        { class: 'choice', attrs: { type: 'button', 'aria-pressed': String(!locked), ...(locked ? { disabled: '' } : {}) } },
        el('span', { class: 'numeral', text: numeral }),
        t(name),
        locked ? el('small', { html: `${ICONS.lock}${t('setup.locked')}` }) : null,
      ),
    );

    const colors: Array<{ choice: ColorChoice; name: TextKey; icons: Color[] }> = [
      { choice: 'white', name: 'setup.white', icons: [WHITE] },
      { choice: 'black', name: 'setup.black', icons: [BLACK] },
      { choice: 'random', name: 'setup.random', icons: [WHITE, BLACK] },
    ];
    const colorTiles = colors.map(({ choice, name, icons }) => {
      const tile = el(
        'button',
        {
          class: 'choice',
          attrs: { type: 'button', 'aria-pressed': String(choice === this.colorChoice) },
          onClick: () => {
            this.colorChoice = choice;
            colorTiles.forEach((other) => other.setAttribute('aria-pressed', String(other === tile)));
          },
        },
        el('span', { class: 'icons' }, ...icons.map((color) => pieceIcon(KING, color, 14, 2))),
        t(name),
      );
      return tile;
    });

    const node = el(
      'div',
      { class: 'screen setup' },
      el('h1', { class: 'title-gold', text: t('setup.heading') }),
      el('div', { html: divider() }),
      el(
        'section',
        { class: 'plaque' },
        el('h2', { class: 'section-label', text: t('setup.difficulty') }),
        el('div', { class: 'choices' }, ...levelTiles),
        el('h2', { class: 'section-label', text: t('setup.color') }),
        el('div', { class: 'choices' }, ...colorTiles),
      ),
      el('div', { class: 'spacer' }),
      el(
        'div',
        { class: 'actions' },
        plaqueButton(t('setup.begin'), 'primary', () => this.startMatch()),
        plaqueButton(t('setup.back'), 'plain', () => this.showTitle()),
      ),
    );
    this.stage.append(node);
    this.swap({
      back: () => {
        this.showTitle();
        return true;
      },
      dispose: () => node.remove(),
    });
  }

  private startMatch(): void {
    const playerColor: Color =
      this.colorChoice === 'random' ? (Math.random() < 0.5 ? WHITE : BLACK) : this.colorChoice === 'white' ? WHITE : BLACK;
    const config: MatchConfig = { playerColor, difficulty: 'easy' };
    if (import.meta.env.DEV) {
      // Development builds can start from any position: ?fen=<FEN>. Stripped from production builds.
      config.startFen = new URLSearchParams(location.search).get('fen') ?? undefined;
    }
    const game = new GameScreen(this.stage, config, {
      toTitle: () => this.showTitle(),
      rematch: () => this.startMatch(),
    });
    this.swap({
      back: () => {
        game.back();
        return true;
      },
      dispose: () => game.dispose(),
    });
  }
}
