import { AiClient } from '../ai/client';
import type { Difficulty } from '../ai/search';
import { Game } from '../engine/game';
import { type Color, type Move, opposite } from '../engine/types';

export interface MatchConfig {
  playerColor: Color;
  difficulty: Difficulty;
  /** Position to start from instead of the standard one. Used by automated checks. */
  startFen?: string;
}

/** Shortest time the AI appears to think, so its reply does not land instantly. */
const MIN_THINK_MS = 650;

/** Turn flow for one match between the player and the AI. */
export class Match {
  readonly game: Game;
  readonly playerColor: Color;
  readonly aiColor: Color;
  thinking = false;
  /** Called after every move with the move and whether the player made it. */
  onMove: (move: Move, byPlayer: boolean) => void = () => {};
  /** Called whenever turn, thinking state or outcome changes without a move. */
  onChange: () => void = () => {};
  private readonly ai = new AiClient();
  private readonly difficulty: Difficulty;
  private disposed = false;

  constructor(config: MatchConfig) {
    this.game = new Game(config.startFen);
    this.playerColor = config.playerColor;
    this.aiColor = opposite(config.playerColor);
    this.difficulty = config.difficulty;
  }

  get isPlayerTurn(): boolean {
    return !this.game.outcome && !this.thinking && this.game.pos.turn === this.playerColor;
  }

  start(): void {
    if (this.game.pos.turn === this.aiColor) void this.aiTurn();
  }

  playerMove(move: Move): void {
    if (!this.isPlayerTurn) return;
    this.game.play(move);
    this.onMove(move, true);
    if (!this.game.outcome) void this.aiTurn();
  }

  resign(): void {
    this.game.resign(this.playerColor);
    this.thinking = false;
    this.onChange();
  }

  dispose(): void {
    this.disposed = true;
    this.ai.dispose();
  }

  private async aiTurn(): Promise<void> {
    this.thinking = true;
    this.onChange();
    const [move] = await Promise.all([
      this.ai.think(this.game.pos.toFen(), this.difficulty),
      new Promise((resolve) => setTimeout(resolve, MIN_THINK_MS)),
    ]);
    // The player may have resigned or left the match while the AI was thinking.
    if (this.disposed || this.game.outcome) return;
    this.thinking = false;
    if (move === null) return;
    this.game.play(move);
    this.onMove(move, false);
  }
}
