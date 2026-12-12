import type { Move } from '../engine/types';
import type { Difficulty } from './search';
import type { AiRequest, AiResponse } from './worker';

/** Runs the search in a Web Worker so the board keeps animating while the AI thinks. */
export class AiClient {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly pending = new Map<number, (move: Move | null) => void>();
  private nextId = 1;

  constructor() {
    this.worker.onmessage = (event: MessageEvent<AiResponse>) => {
      const resolve = this.pending.get(event.data.id);
      this.pending.delete(event.data.id);
      resolve?.(event.data.move);
    };
  }

  think(fen: string, difficulty: Difficulty): Promise<Move | null> {
    return new Promise((resolve) => {
      const request: AiRequest = { id: this.nextId++, fen, difficulty };
      this.pending.set(request.id, resolve);
      this.worker.postMessage(request);
    });
  }

  dispose(): void {
    this.worker.terminate();
    this.pending.clear();
  }
}
