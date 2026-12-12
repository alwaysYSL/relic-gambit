import type { Outcome } from '../engine/game';
import {
  BISHOP,
  KNIGHT,
  type Move,
  type PieceType,
  QUEEN,
  ROOK,
  moveFrom,
  movePromo,
  moveTo,
  parseSquare,
} from '../engine/types';
import { Match, type MatchConfig } from '../game/match';
import { type TextKey, t } from '../i18n';
import { BoardView, type Highlights } from '../render/boardView';
import { openDialog } from './dialog';
import { el } from './dom';
import { pieceIcon } from '../render/pieceIcon';
import { ICONS } from './icons';

export interface GameNavigation {
  toTitle(): void;
  rematch(): void;
}

const PROMOTIONS: Array<{ type: PieceType; name: TextKey }> = [
  { type: QUEEN, name: 'piece.queen' },
  { type: ROOK, name: 'piece.rook' },
  { type: BISHOP, name: 'piece.bishop' },
  { type: KNIGHT, name: 'piece.knight' },
];

/** Conventional point values, indexed by piece type. Used for the material lead in the HUD. */
const POINTS = [0, 1, 3, 3, 5, 9, 0];

/** How long the final position stays visible before the result dialog covers it. */
const RESULT_DELAY_MS = 1100;

interface SidePanel {
  panel: HTMLElement;
  status: HTMLElement;
  spoils: HTMLElement;
}

/** The match screen: HUD, board and the dialogs that belong to a match. */
export class GameScreen {
  readonly el: HTMLElement;
  private readonly match: Match;
  private readonly view: BoardView;
  private readonly enemy: SidePanel;
  private readonly player: SidePanel;
  private readonly moveValue = el('span', { class: 'value', text: '1' });
  private readonly checkBanner = el('div', { class: 'check-banner', text: t('game.check'), attrs: { hidden: '' } });
  private selected: number | null = null;
  private lastMove: Highlights['lastMove'] = null;
  /** False when the player's piece was dragged to its square and needs no slide animation. */
  private animateNext = true;
  private spoilsShown = -1;
  private dialog: { close: () => void; kind: 'pause' | 'promotion' | 'result' } | null = null;
  private resultTimer = 0;

  constructor(
    private readonly stage: HTMLElement,
    config: MatchConfig,
    private readonly nav: GameNavigation,
  ) {
    this.match = new Match(config);
    this.enemy = this.buildSide('enemy');
    this.player = this.buildSide('player');

    const topViewButton = el('button', {
      class: 'rune-btn',
      html: ICONS.topView,
      attrs: { type: 'button', 'aria-label': t('game.topView'), 'aria-pressed': 'false' },
      onClick: () => {
        const topDown = this.view.toggleTopDown();
        topViewButton.setAttribute('aria-pressed', String(topDown));
        topViewButton.innerHTML = topDown ? ICONS.tilted : ICONS.topView;
      },
    });
    const boardWrap = el('div', { class: 'board-wrap' }, this.checkBanner);

    this.el = el(
      'div',
      { class: 'screen game' },
      el(
        'header',
        { class: 'topbar' },
        el(
          'div',
          { class: 'group' },
          el('button', {
            class: 'rune-btn',
            html: ICONS.pause,
            attrs: { type: 'button', 'aria-label': t('game.pause') },
            onClick: () => this.openPause(),
          }),
        ),
        el('div', { class: 'move-ribbon' }, el('span', { class: 'label', text: t('game.move') }), this.moveValue),
        el(
          'div',
          { class: 'group' },
          el('button', {
            class: 'rune-btn',
            html: ICONS.rotate,
            attrs: { type: 'button', 'aria-label': t('game.rotate') },
            onClick: () => this.view.rotate(),
          }),
          topViewButton,
        ),
      ),
      this.enemy.panel,
      boardWrap,
      this.player.panel,
      el(
        'footer',
        { class: 'legend' },
        el('span', {}, el('i', { attrs: { style: 'background:var(--legal)' } }), t('game.legendLegal')),
        el('span', {}, el('i', { attrs: { style: 'background:var(--blood)' } }), t('game.legendEnemy')),
      ),
    );
    stage.append(this.el);

    this.view = new BoardView(boardWrap, {
      canDrag: (sq) => this.isOwnPiece(sq),
      onTap: (sq) => this.onTap(sq),
      onDragStart: (sq) => {
        this.selected = sq;
        this.refresh();
      },
      onDrop: (from, to) => {
        if (to !== null && to !== from) this.tryMove(from, to, false);
        this.refresh();
      },
    });
    this.view.setOrientation(this.match.playerColor);
    this.view.sync(this.match.game.pos.board);

    this.match.onMove = (move, byPlayer) => {
      this.selected = null;
      this.lastMove = { from: moveFrom(move), to: moveTo(move), byPlayer };
      this.view.applyMove(move, this.match.game.pos.board, byPlayer ? this.animateNext : true);
      this.animateNext = true;
      this.refresh();
    };
    this.match.onChange = () => this.refresh();
    this.refresh();
    this.match.start();

    if (import.meta.env.DEV) {
      // Lets automated checks find a square on screen. Stripped from production builds.
      Object.assign(window, {
        __squarePoint: (name: string, height?: number) => this.view.squareToClient(parseSquare(name), height),
      });
    }
  }

  /** Handles the Android back button. Always consumes it while a match is on screen. */
  back(): void {
    if (!this.dialog) this.openPause();
    else if (this.dialog.kind === 'result') this.nav.toTitle();
    else this.closeDialog();
  }

  dispose(): void {
    clearTimeout(this.resultTimer);
    this.closeDialog();
    this.match.dispose();
    this.view.dispose();
    this.el.remove();
  }

  // ---------- input ----------

  private isOwnPiece(sq: number): boolean {
    const piece = this.match.game.pos.board[sq];
    return this.match.isPlayerTurn && piece !== 0 && piece >> 3 === this.match.playerColor;
  }

  private onTap(sq: number): void {
    if (!this.match.isPlayerTurn) return;
    if (this.selected !== null && sq !== this.selected && this.tryMove(this.selected, sq, true)) return;
    this.selected = this.isOwnPiece(sq) && sq !== this.selected ? sq : null;
    this.refresh();
  }

  /** Plays the move from one square to another if it is legal. Returns whether it was. */
  private tryMove(from: number, to: number, animate: boolean): boolean {
    const candidates = this.match.game.legalMoves().filter((m) => moveFrom(m) === from && moveTo(m) === to);
    if (candidates.length === 0) return false;
    if (candidates.length === 1) this.commit(candidates[0], animate);
    else this.openPromotion(candidates, animate);
    return true;
  }

  private commit(move: Move, animate: boolean): void {
    this.animateNext = animate;
    this.match.playerMove(move);
  }

  // ---------- HUD ----------

  private buildSide(kind: 'enemy' | 'player'): SidePanel {
    const status = el('span');
    const spoils = el('div', { class: 'spoils' });
    const name =
      kind === 'enemy'
        ? el('div', { class: 'name' }, t('game.enemy'), el('em', { text: t('setup.easy') }))
        : el('div', { class: 'name', text: t('game.you') });
    const panel = el(
      'section',
      { class: `plaque side ${kind}` },
      el('div', { class: 'crest', html: kind === 'enemy' ? ICONS.helm : ICONS.crown }),
      el('div', { class: 'who' }, name, el('div', { class: 'status' }, el('i', { class: 'flame' }), status)),
      spoils,
    );
    return { panel, status, spoils };
  }

  private refresh(): void {
    const { game, playerColor, aiColor } = this.match;
    const pos = game.pos;
    const inCheck = pos.inCheck();

    const targets = new Map<number, boolean>();
    if (this.selected !== null) {
      for (const m of game.legalMoves()) {
        if (moveFrom(m) === this.selected) targets.set(moveTo(m), pos.isCapture(m));
      }
    }
    this.view.setHighlights({
      selected: this.selected,
      targets: [...targets].map(([sq, capture]) => ({ sq, capture })),
      lastMove: this.lastMove,
      check: inCheck ? pos.kingSq[pos.turn] : null,
    });

    this.moveValue.textContent = String(pos.fullmove);
    this.checkBanner.hidden = !inCheck || game.outcome !== null;

    const over = game.outcome !== null;
    const playerTurn = !over && pos.turn === playerColor;
    const enemyTurn = !over && pos.turn === aiColor;
    this.player.panel.classList.toggle('active', playerTurn);
    this.enemy.panel.classList.toggle('active', enemyTurn);
    this.player.status.textContent = t(over ? 'game.over' : playerTurn ? 'game.yourTurn' : 'game.waiting');
    this.enemy.status.textContent = t(over ? 'game.over' : enemyTurn ? 'game.thinking' : 'game.waiting');

    const captures = game.captured[0].length + game.captured[1].length;
    if (captures !== this.spoilsShown) {
      this.spoilsShown = captures;
      const worth = (types: PieceType[]) => types.reduce((sum, type) => sum + POINTS[type], 0);
      const lead = worth(game.captured[playerColor]) - worth(game.captured[aiColor]);
      this.fillSpoils(this.player.spoils, game.captured[playerColor], aiColor, lead);
      this.fillSpoils(this.enemy.spoils, game.captured[aiColor], playerColor, -lead);
    }

    if (over && !this.dialog && !this.resultTimer) {
      const delay = game.outcome!.kind === 'resign' ? 0 : RESULT_DELAY_MS;
      this.resultTimer = window.setTimeout(() => this.openResult(game.outcome!), delay);
    }
  }

  /** Lists the pieces one side has captured, strongest first, plus its material lead. */
  private fillSpoils(host: HTMLElement, types: PieceType[], victimColor: 0 | 1, lead: number): void {
    host.replaceChildren(
      ...[...types].sort((a, b) => POINTS[b] - POINTS[a]).map((type) => pieceIcon(type, victimColor)),
      ...(lead > 0 ? [el('span', { class: 'lead', text: `+${lead}` })] : []),
    );
  }

  // ---------- dialogs ----------

  private closeDialog(): void {
    this.dialog?.close();
    this.dialog = null;
  }

  private show(kind: 'pause' | 'promotion' | 'result', options: Parameters<typeof openDialog>[1]): void {
    this.closeDialog();
    this.dialog = { kind, close: openDialog(this.stage, options) };
  }

  private openPause(): void {
    if (this.match.game.outcome) return;
    this.show('pause', {
      heading: t('pause.heading'),
      buttons: [
        { label: t('pause.resume'), kind: 'primary', onClick: () => this.closeDialog() },
        { label: t('pause.resign'), kind: 'danger', onClick: () => this.openResignConfirm() },
        { label: t('pause.quit'), kind: 'plain', onClick: () => this.nav.toTitle() },
      ],
    });
  }

  private openResignConfirm(): void {
    this.show('pause', {
      heading: t('pause.confirmHeading'),
      tone: 'loss',
      text: t('pause.confirmText'),
      buttons: [
        {
          label: t('pause.confirmYes'),
          kind: 'danger',
          onClick: () => {
            this.closeDialog();
            this.match.resign();
          },
        },
        { label: t('pause.confirmNo'), kind: 'plain', onClick: () => this.openPause() },
      ],
    });
  }

  private openPromotion(candidates: Move[], animate: boolean): void {
    const tiles = PROMOTIONS.map(({ type, name }) =>
      el(
        'button',
        {
          class: 'choice',
          attrs: { type: 'button' },
          onClick: () => {
            const move = candidates.find((m) => movePromo(m) === type);
            this.closeDialog();
            if (move !== undefined) this.commit(move, animate);
          },
        },
        el('span', { class: 'icons' }, pieceIcon(type, this.match.playerColor, 14, 3)),
        t(name),
      ),
    );
    this.show('promotion', {
      heading: t('promo.heading'),
      text: t('promo.text'),
      content: el('div', { class: 'choices' }, ...tiles),
    });
  }

  private openResult(outcome: Outcome): void {
    const { playerColor, game } = this.match;
    const winner = outcome.kind === 'checkmate' || outcome.kind === 'resign' ? outcome.winner : null;
    const tone = winner === null ? 'draw' : winner === playerColor ? 'win' : 'loss';
    const heading = t(tone === 'win' ? 'result.win' : tone === 'loss' ? 'result.loss' : 'result.draw');
    const text =
      outcome.kind === 'checkmate'
        ? t('result.checkmate', { n: Math.ceil(game.history.length / 2) })
        : t(`result.${outcome.kind}`);
    this.show('result', {
      heading,
      tone,
      text,
      buttons: [
        { label: t('result.again'), kind: 'primary', onClick: () => this.nav.rematch() },
        { label: t('result.toTitle'), kind: 'plain', onClick: () => this.nav.toTitle() },
      ],
    });
  }
}
