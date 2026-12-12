import { Position, START_FEN } from './position';
import { type Color, FLAG_EN_PASSANT, KING, type Move, type PieceType, moveFlag, moveTo, moveToUci, opposite } from './types';

export type Outcome =
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'resign'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'repetition' }
  | { kind: 'fiftyMoves' }
  | { kind: 'bareKings' };

/** One match: a position plus the history needed for draw rules and the HUD. */
export class Game {
  readonly pos: Position;
  readonly history: Move[] = [];
  /** Piece types captured by each color, in capture order. */
  readonly captured: [PieceType[], PieceType[]] = [[], []];
  outcome: Outcome | null = null;
  private readonly seen = new Map<string, number>();
  private legalCache: Move[] | null = null;

  constructor(fen: string = START_FEN) {
    this.pos = Position.fromFen(fen);
    this.seen.set(this.pos.repetitionKey(), 1);
    this.outcome = this.findOutcome(1);
  }

  get lastMove(): Move | null {
    return this.history.length ? this.history[this.history.length - 1] : null;
  }

  legalMoves(): Move[] {
    if (this.outcome) return [];
    return (this.legalCache ??= this.pos.legalMoves());
  }

  findMove(uci: string): Move | undefined {
    return this.legalMoves().find((m) => moveToUci(m) === uci);
  }

  play(m: Move): void {
    if (!this.legalMoves().includes(m)) throw new Error(`Illegal move ${moveToUci(m)}`);
    const pos = this.pos;
    const mover = pos.turn;
    const capSq = moveFlag(m) === FLAG_EN_PASSANT ? (mover === 0 ? moveTo(m) - 8 : moveTo(m) + 8) : moveTo(m);
    const victim = pos.board[capSq];
    if (victim !== 0) this.captured[mover].push((victim & 7) as PieceType);

    pos.make(m);
    this.history.push(m);
    this.legalCache = null;
    const key = pos.repetitionKey();
    const count = (this.seen.get(key) ?? 0) + 1;
    this.seen.set(key, count);
    this.outcome = this.findOutcome(count);
  }

  resign(color: Color): void {
    if (!this.outcome) this.outcome = { kind: 'resign', winner: opposite(color) };
  }

  private findOutcome(repetitions: number): Outcome | null {
    const pos = this.pos;
    if (pos.legalMoves().length === 0) {
      return pos.inCheck() ? { kind: 'checkmate', winner: opposite(pos.turn) } : { kind: 'stalemate' };
    }
    // Relics can let unusual material deliver mate, so only bare kings are a dead draw.
    if (pos.board.every((piece) => piece === 0 || (piece & 7) === KING)) return { kind: 'bareKings' };
    if (repetitions >= 3) return { kind: 'repetition' };
    if (pos.halfmove >= 100) return { kind: 'fiftyMoves' };
    return null;
  }
}
