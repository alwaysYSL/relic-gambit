import { describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game';
import { BLACK, PAWN, QUEEN, WHITE } from '../src/engine/types';

function play(game: Game, moves: string): void {
  for (const uci of moves.split(' ')) {
    const move = game.findMove(uci);
    if (move === undefined) throw new Error(`${uci} is not legal here`);
    game.play(move);
  }
}

describe('game end rules', () => {
  it('detects checkmate', () => {
    const game = new Game();
    play(game, 'f2f3 e7e5 g2g4 d8h4');
    expect(game.outcome).toEqual({ kind: 'checkmate', winner: BLACK });
    expect(game.legalMoves()).toEqual([]);
  });

  it('detects stalemate', () => {
    const game = new Game('7k/5Q2/8/8/8/8/8/K7 w - - 0 1');
    play(game, 'f7g6');
    expect(game.outcome).toEqual({ kind: 'stalemate' });
  });

  it('draws on the third repetition of a position', () => {
    const game = new Game();
    play(game, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(game.outcome).toBeNull();
    play(game, 'f6g8');
    expect(game.outcome).toEqual({ kind: 'repetition' });
  });

  it('draws after fifty moves without a capture or pawn move', () => {
    const game = new Game('4k3/8/8/8/8/8/4R3/4K3 w - - 99 80');
    play(game, 'e2d2');
    expect(game.outcome).toEqual({ kind: 'fiftyMoves' });
  });

  it('draws when only the kings remain, and not before', () => {
    const game = new Game('4k3/8/8/8/8/8/3q4/4K3 w - - 0 1');
    expect(game.outcome).toBeNull();
    play(game, 'e1d2');
    expect(game.outcome).toEqual({ kind: 'bareKings' });
    expect(game.captured[WHITE]).toEqual([QUEEN]);
  });

  it('records en passant captures', () => {
    const game = new Game();
    play(game, 'e2e4 a7a6 e4e5 d7d5 e5d6');
    expect(game.captured[WHITE]).toEqual([PAWN]);
    expect(game.pos.board[35]).toBe(0);
  });

  it('lets a player resign', () => {
    const game = new Game();
    game.resign(WHITE);
    expect(game.outcome).toEqual({ kind: 'resign', winner: BLACK });
  });
});
