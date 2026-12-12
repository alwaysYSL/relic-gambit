import {
  BISHOP,
  BLACK,
  type Color,
  FLAG_CASTLE_KING,
  FLAG_CASTLE_QUEEN,
  FLAG_DOUBLE_PUSH,
  FLAG_EN_PASSANT,
  KING,
  KNIGHT,
  type Move,
  PAWN,
  type PieceType,
  QUEEN,
  ROOK,
  WHITE,
  makeMove,
  makePiece,
  moveFlag,
  moveFrom,
  movePromo,
  moveTo,
  parseSquare,
  squareName,
} from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const CASTLE_WK = 1;
const CASTLE_WQ = 2;
const CASTLE_BK = 4;
const CASTLE_BQ = 8;

/** [file step, rank step]. Indexes 0..3 are orthogonal, 4..7 are diagonal. */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [0, -1], [1, 0], [-1, 0],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const KNIGHT_STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];

const KNIGHT_TARGETS: number[][] = [];
const KING_TARGETS: number[][] = [];
/** RAYS[square][direction] lists the squares along that direction, nearest first. */
const RAYS: number[][][] = [];
/** Castling rights that survive a move touching this square. */
const CASTLE_KEEP = new Uint8Array(64).fill(15);

for (let sq = 0; sq < 64; sq++) {
  const f = sq & 7;
  const r = sq >> 3;
  const inside = (nf: number, nr: number) => nf >= 0 && nf < 8 && nr >= 0 && nr < 8;
  KNIGHT_TARGETS[sq] = [];
  for (const [df, dr] of KNIGHT_STEPS) {
    if (inside(f + df, r + dr)) KNIGHT_TARGETS[sq].push((r + dr) * 8 + f + df);
  }
  KING_TARGETS[sq] = [];
  RAYS[sq] = [];
  for (const [df, dr] of DIRS) {
    if (inside(f + df, r + dr)) KING_TARGETS[sq].push((r + dr) * 8 + f + df);
    const ray: number[] = [];
    for (let nf = f + df, nr = r + dr; inside(nf, nr); nf += df, nr += dr) ray.push(nr * 8 + nf);
    RAYS[sq].push(ray);
  }
}
CASTLE_KEEP[0] = 15 & ~CASTLE_WQ;
CASTLE_KEEP[4] = 15 & ~(CASTLE_WK | CASTLE_WQ);
CASTLE_KEEP[7] = 15 & ~CASTLE_WK;
CASTLE_KEEP[56] = 15 & ~CASTLE_BQ;
CASTLE_KEEP[60] = 15 & ~(CASTLE_BK | CASTLE_BQ);
CASTLE_KEEP[63] = 15 & ~CASTLE_BK;

const FEN_PIECES = ' pnbrqk';

/**
 * Board state with make/unmake. Pure logic, no rendering.
 * Stage 1 covers standard chess; relic hooks attach here in stage 3.
 */
export class Position {
  readonly board = new Int8Array(64);
  turn: Color = WHITE;
  castling = 0;
  /** En passant target square, or -1. */
  ep = -1;
  /** Half moves since the last capture or pawn move (50-move rule). */
  halfmove = 0;
  fullmove = 1;
  readonly kingSq: [number, number] = [-1, -1];
  /** Flat stack: move, captured piece, castling, ep, halfmove. */
  private readonly undo: number[] = [];

  static fromFen(fen: string): Position {
    const pos = new Position();
    const [placement, turn = 'w', castling = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    let sq = 56;
    for (const ch of placement) {
      if (ch === '/') {
        sq -= 16;
      } else if (ch >= '1' && ch <= '8') {
        sq += Number(ch);
      } else {
        const type = FEN_PIECES.indexOf(ch.toLowerCase());
        if (type < 1) throw new Error(`Invalid FEN piece "${ch}"`);
        const color = ch === ch.toLowerCase() ? BLACK : WHITE;
        pos.board[sq] = makePiece(color, type as PieceType);
        if (type === KING) pos.kingSq[color] = sq;
        sq++;
      }
    }
    if (pos.kingSq[WHITE] < 0 || pos.kingSq[BLACK] < 0) throw new Error('FEN needs both kings');
    pos.turn = turn === 'b' ? BLACK : WHITE;
    if (castling.includes('K')) pos.castling |= CASTLE_WK;
    if (castling.includes('Q')) pos.castling |= CASTLE_WQ;
    if (castling.includes('k')) pos.castling |= CASTLE_BK;
    if (castling.includes('q')) pos.castling |= CASTLE_BQ;
    pos.ep = ep === '-' ? -1 : parseSquare(ep);
    pos.halfmove = Number(half) || 0;
    pos.fullmove = Number(full) || 1;
    return pos;
  }

  toFen(): string {
    const rows: string[] = [];
    for (let r = 7; r >= 0; r--) {
      let row = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const piece = this.board[r * 8 + f];
        if (piece === 0) {
          empty++;
          continue;
        }
        if (empty) row += empty;
        empty = 0;
        const letter = FEN_PIECES[piece & 7];
        row += piece >> 3 === WHITE ? letter.toUpperCase() : letter;
      }
      rows.push(empty ? row + empty : row);
    }
    const castling =
      (this.castling & CASTLE_WK ? 'K' : '') +
      (this.castling & CASTLE_WQ ? 'Q' : '') +
      (this.castling & CASTLE_BK ? 'k' : '') +
      (this.castling & CASTLE_BQ ? 'q' : '');
    return [
      rows.join('/'),
      this.turn === WHITE ? 'w' : 'b',
      castling || '-',
      this.ep < 0 ? '-' : squareName(this.ep),
      this.halfmove,
      this.fullmove,
    ].join(' ');
  }

  /**
   * Identity of the position for threefold repetition: placement, side to move,
   * castling rights, and the en passant square only when a capture onto it exists.
   */
  repetitionKey(): string {
    let key = '';
    for (let sq = 0; sq < 64; sq++) key += String.fromCharCode(65 + this.board[sq]);
    let ep = -1;
    if (this.ep >= 0) {
      const pawn = makePiece(this.turn, PAWN);
      const from = this.turn === WHITE ? this.ep - 8 : this.ep + 8;
      const f = this.ep & 7;
      if ((f > 0 && this.board[from - 1] === pawn) || (f < 7 && this.board[from + 1] === pawn)) ep = this.ep;
    }
    return `${key}${this.turn}${this.castling},${ep}`;
  }

  isAttacked(sq: number, by: Color): boolean {
    const board = this.board;
    const f = sq & 7;
    const pawn = makePiece(by, PAWN);
    if (by === WHITE) {
      if (f > 0 && sq >= 9 && board[sq - 9] === pawn) return true;
      if (f < 7 && sq >= 7 && board[sq - 7] === pawn) return true;
    } else {
      if (f > 0 && sq + 7 < 64 && board[sq + 7] === pawn) return true;
      if (f < 7 && sq + 9 < 64 && board[sq + 9] === pawn) return true;
    }
    const knight = makePiece(by, KNIGHT);
    for (const t of KNIGHT_TARGETS[sq]) if (board[t] === knight) return true;
    const king = makePiece(by, KING);
    for (const t of KING_TARGETS[sq]) if (board[t] === king) return true;
    const rook = makePiece(by, ROOK);
    const bishop = makePiece(by, BISHOP);
    const queen = makePiece(by, QUEEN);
    const rays = RAYS[sq];
    for (let d = 0; d < 8; d++) {
      const slider = d < 4 ? rook : bishop;
      for (const t of rays[d]) {
        const piece = board[t];
        if (piece === 0) continue;
        if (piece === slider || piece === queen) return true;
        break;
      }
    }
    return false;
  }

  inCheck(color: Color = this.turn): boolean {
    return this.isAttacked(this.kingSq[color], (color ^ 1) as Color);
  }

  /** Moves that follow piece movement rules but may leave the own king in check. */
  private generatePseudo(out: Move[]): void {
    const board = this.board;
    const us = this.turn;
    const them = (us ^ 1) as Color;
    for (let sq = 0; sq < 64; sq++) {
      const piece = board[sq];
      if (piece === 0 || piece >> 3 !== us) continue;
      const type = piece & 7;
      if (type === PAWN) {
        this.generatePawn(sq, out);
      } else if (type === KNIGHT || type === KING) {
        for (const t of type === KNIGHT ? KNIGHT_TARGETS[sq] : KING_TARGETS[sq]) {
          const target = board[t];
          if (target === 0 || target >> 3 !== us) out.push(makeMove(sq, t));
        }
      } else {
        const first = type === BISHOP ? 4 : 0;
        const last = type === ROOK ? 4 : 8;
        for (let d = first; d < last; d++) {
          for (const t of RAYS[sq][d]) {
            const target = board[t];
            if (target === 0) {
              out.push(makeMove(sq, t));
              continue;
            }
            if (target >> 3 !== us) out.push(makeMove(sq, t));
            break;
          }
        }
      }
    }

    // Castling: rights intact, squares between empty, king not in or through check.
    const home = us === WHITE ? 0 : 56;
    const kingSide = us === WHITE ? CASTLE_WK : CASTLE_BK;
    const queenSide = us === WHITE ? CASTLE_WQ : CASTLE_BQ;
    if (this.castling & (kingSide | queenSide) && !this.isAttacked(home + 4, them)) {
      if (
        this.castling & kingSide &&
        board[home + 5] === 0 &&
        board[home + 6] === 0 &&
        !this.isAttacked(home + 5, them) &&
        !this.isAttacked(home + 6, them)
      ) {
        out.push(makeMove(home + 4, home + 6, 0, FLAG_CASTLE_KING));
      }
      if (
        this.castling & queenSide &&
        board[home + 1] === 0 &&
        board[home + 2] === 0 &&
        board[home + 3] === 0 &&
        !this.isAttacked(home + 3, them) &&
        !this.isAttacked(home + 2, them)
      ) {
        out.push(makeMove(home + 4, home + 2, 0, FLAG_CASTLE_QUEEN));
      }
    }
  }

  private generatePawn(sq: number, out: Move[]): void {
    const board = this.board;
    const us = this.turn;
    const forward = us === WHITE ? 8 : -8;
    const startRank = us === WHITE ? 1 : 6;
    const promoRank = us === WHITE ? 7 : 0;
    const f = sq & 7;
    const ahead = sq + forward;
    const promotes = ahead >> 3 === promoRank;
    const push = (to: number, flag = 0) => {
      if (promotes) {
        out.push(makeMove(sq, to, QUEEN), makeMove(sq, to, ROOK), makeMove(sq, to, BISHOP), makeMove(sq, to, KNIGHT));
      } else {
        out.push(makeMove(sq, to, 0, flag));
      }
    };
    if (board[ahead] === 0) {
      push(ahead);
      if (sq >> 3 === startRank && board[ahead + forward] === 0) push(ahead + forward, FLAG_DOUBLE_PUSH);
    }
    for (const df of [-1, 1]) {
      if (f + df < 0 || f + df > 7) continue;
      const to = ahead + df;
      const target = board[to];
      if (target !== 0) {
        if (target >> 3 !== us) push(to);
      } else if (to === this.ep) {
        out.push(makeMove(sq, to, 0, FLAG_EN_PASSANT));
      }
    }
  }

  legalMoves(): Move[] {
    const pseudo: Move[] = [];
    this.generatePseudo(pseudo);
    const us = this.turn;
    const them = (us ^ 1) as Color;
    const legal: Move[] = [];
    for (const m of pseudo) {
      this.make(m);
      if (!this.isAttacked(this.kingSq[us], them)) legal.push(m);
      this.unmake();
    }
    return legal;
  }

  /** True when the move takes a piece, including en passant. */
  isCapture(m: Move): boolean {
    return this.board[moveTo(m)] !== 0 || moveFlag(m) === FLAG_EN_PASSANT;
  }

  make(m: Move): void {
    const board = this.board;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flag = moveFlag(m);
    const promo = movePromo(m);
    const us = this.turn;
    const piece = board[from];
    let captured = board[to];

    board[from] = 0;
    board[to] = promo ? makePiece(us, promo as PieceType) : piece;
    if (flag === FLAG_EN_PASSANT) {
      const capSq = us === WHITE ? to - 8 : to + 8;
      captured = board[capSq];
      board[capSq] = 0;
    } else if (flag === FLAG_CASTLE_KING) {
      board[to - 1] = board[to + 1];
      board[to + 1] = 0;
    } else if (flag === FLAG_CASTLE_QUEEN) {
      board[to + 1] = board[to - 2];
      board[to - 2] = 0;
    }
    this.undo.push(m, captured, this.castling, this.ep, this.halfmove);

    if ((piece & 7) === KING) this.kingSq[us] = to;
    this.castling &= CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.ep = flag === FLAG_DOUBLE_PUSH ? (from + to) >> 1 : -1;
    this.halfmove = (piece & 7) === PAWN || captured !== 0 ? 0 : this.halfmove + 1;
    if (us === BLACK) this.fullmove++;
    this.turn = (us ^ 1) as Color;
  }

  unmake(): void {
    const undo = this.undo;
    this.halfmove = undo.pop()!;
    this.ep = undo.pop()!;
    this.castling = undo.pop()!;
    const captured = undo.pop()!;
    const m = undo.pop()!;

    const board = this.board;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flag = moveFlag(m);
    const us = (this.turn ^ 1) as Color;
    this.turn = us;
    if (us === BLACK) this.fullmove--;

    const piece = movePromo(m) ? makePiece(us, PAWN) : board[to];
    board[from] = piece;
    if (flag === FLAG_EN_PASSANT) {
      board[to] = 0;
      board[us === WHITE ? to - 8 : to + 8] = captured;
    } else {
      board[to] = captured;
      if (flag === FLAG_CASTLE_KING) {
        board[to + 1] = board[to - 1];
        board[to - 1] = 0;
      } else if (flag === FLAG_CASTLE_QUEEN) {
        board[to - 2] = board[to + 1];
        board[to + 1] = 0;
      }
    }
    if ((piece & 7) === KING) this.kingSq[us] = from;
  }
}

/** Counts leaf positions at the given depth. Used to verify move generation. */
export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = pos.legalMoves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    pos.make(m);
    nodes += perft(pos, depth - 1);
    pos.unmake();
  }
  return nodes;
}
