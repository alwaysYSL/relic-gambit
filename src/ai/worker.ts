import { Position } from '../engine/position';
import type { Move } from '../engine/types';
import { type Difficulty, chooseMove } from './search';

export interface AiRequest {
  id: number;
  fen: string;
  difficulty: Difficulty;
}

export interface AiResponse {
  id: number;
  move: Move | null;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<AiRequest>) => void) | null;
  postMessage(message: AiResponse): void;
};

scope.onmessage = (event) => {
  const { id, fen, difficulty } = event.data;
  scope.postMessage({ id, move: chooseMove(Position.fromFen(fen), difficulty) });
};
