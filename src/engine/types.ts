export const WHITE = 0;
export const BLACK = 1;
export type Color = typeof WHITE | typeof BLACK;

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export type PieceType = 1 | 2 | 3 | 4 | 5 | 6;

/** Piece code: type in the low 3 bits, color in bit 3. 0 means an empty square. */
export const makePiece = (color: Color, type: PieceType): number => type | (color << 3);
export const pieceType = (piece: number): PieceType => (piece & 7) as PieceType;
export const pieceColor = (piece: number): Color => (piece >> 3) as Color;
export const opposite = (color: Color): Color => (color ^ 1) as Color;

/** Squares are numbered 0..63, a1 = 0, h1 = 7, a8 = 56, h8 = 63. */
export const fileOf = (sq: number): number => sq & 7;
export const rankOf = (sq: number): number => sq >> 3;
export const squareAt = (file: number, rank: number): number => rank * 8 + file;
export const squareName = (sq: number): string => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
export const parseSquare = (name: string): number => squareAt(name.charCodeAt(0) - 97, name.charCodeAt(1) - 49);

/** A move packed into one integer: from (6 bits), to (6), promotion type (3), flag (3). */
export type Move = number;

export const FLAG_NONE = 0;
export const FLAG_DOUBLE_PUSH = 1;
export const FLAG_EN_PASSANT = 2;
export const FLAG_CASTLE_KING = 3;
export const FLAG_CASTLE_QUEEN = 4;

export const makeMove = (from: number, to: number, promo = 0, flag = FLAG_NONE): Move =>
  from | (to << 6) | (promo << 12) | (flag << 15);
export const moveFrom = (m: Move): number => m & 63;
export const moveTo = (m: Move): number => (m >> 6) & 63;
export const movePromo = (m: Move): number => (m >> 12) & 7;
export const moveFlag = (m: Move): number => (m >> 15) & 7;

const PROMO_LETTER = ['', '', 'n', 'b', 'r', 'q'];

/** Long algebraic form such as "e2e4" or "e7e8q". */
export const moveToUci = (m: Move): string =>
  squareName(moveFrom(m)) + squareName(moveTo(m)) + PROMO_LETTER[movePromo(m)];
