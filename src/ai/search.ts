import type { Position } from '../engine/position';
import { type Move, moveFrom, movePromo, moveTo } from '../engine/types';
import { PIECE_VALUE, evaluate } from './evaluate';

export type Difficulty = 'easy';

interface Level {
  /** Search depth in plies. */
  depth: number;
  /** Chance of deliberately playing a move that is not the best one. */
  slipChance: number;
  /** A slip only picks moves at most this many centipawns worse than the best. */
  slipMargin: number;
}

const LEVELS: Record<Difficulty, Level> = {
  easy: { depth: 2, slipChance: 0.35, slipMargin: 150 },
};

const MATE = 100_000;
const INFINITY = 1_000_000;

/** Captures first, most valuable victim taken by the least valuable attacker. */
function orderMoves(pos: Position, moves: Move[]): Move[] {
  const board = pos.board;
  const score = (m: Move) => {
    const victim = board[moveTo(m)] & 7;
    const promo = movePromo(m);
    return (victim ? PIECE_VALUE[victim] * 10 - PIECE_VALUE[board[moveFrom(m)] & 7] : 0) + PIECE_VALUE[promo];
  };
  return moves
    .map((m) => ({ m, s: score(m) }))
    .sort((a, b) => b.s - a.s)
    .map((entry) => entry.m);
}

/** Keeps searching captures so the score is not taken in the middle of an exchange. */
function quiesce(pos: Position, alpha: number, beta: number): number {
  const standPat = evaluate(pos);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  const noisy = pos.legalMoves().filter((m) => pos.isCapture(m) || movePromo(m) !== 0);
  for (const m of orderMoves(pos, noisy)) {
    pos.make(m);
    const score = -quiesce(pos, -beta, -alpha);
    pos.unmake();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(pos: Position, depth: number, alpha: number, beta: number, ply: number): number {
  if (pos.halfmove >= 100) return 0;
  if (depth === 0) return quiesce(pos, alpha, beta);
  const moves = pos.legalMoves();
  if (moves.length === 0) return pos.inCheck() ? -MATE + ply : 0;
  for (const m of orderMoves(pos, moves)) {
    pos.make(m);
    const score = -negamax(pos, depth - 1, -beta, -alpha, ply + 1);
    pos.unmake();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

/**
 * Picks a move for the side to move, or null when there is none.
 * `random` is injectable so the choice can be made deterministic.
 */
export function chooseMove(pos: Position, difficulty: Difficulty, random: () => number = Math.random): Move | null {
  const level = LEVELS[difficulty];
  const moves = pos.legalMoves();
  if (moves.length === 0) return null;

  // Every root move gets a full window so the scores are exact and comparable.
  const scored = moves.map((move) => {
    pos.make(move);
    const score = -negamax(pos, level.depth - 1, -INFINITY, INFINITY, 1);
    pos.unmake();
    return { move, score };
  });
  const best = Math.max(...scored.map((s) => s.score));
  const margin = random() < level.slipChance ? level.slipMargin : 0;
  const pool = scored.filter((s) => s.score >= best - margin);
  return pool[Math.floor(random() * pool.length)].move;
}
