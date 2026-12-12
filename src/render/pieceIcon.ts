import { BISHOP, type Color, KING, KNIGHT, PAWN, type PieceType, QUEEN, ROOK } from '../engine/types';

type Point = [x: number, y: number];

const FOOT: Point[] = [[0.34, 0], [0.34, 0.09], [0.24, 0.15]];

/** Right half of each silhouette, bottom to top. Mirrored when drawn. */
const HALF: Record<number, Point[]> = {
  [PAWN]: [...FOOT, [0.11, 0.42], [0.19, 0.47], [0.19, 0.52], [0.1, 0.55]],
  [ROOK]: [...FOOT, [0.2, 0.6], [0.3, 0.66], [0.3, 0.92], [0.19, 0.92], [0.19, 0.82], [0.08, 0.82], [0.08, 0.92]],
  [BISHOP]: [...FOOT, [0.1, 0.5], [0.2, 0.56], [0.2, 0.62], [0.12, 0.66], [0.2, 0.82], [0, 1.08]],
  [QUEEN]: [...FOOT, [0.12, 0.62], [0.22, 0.68], [0.22, 0.74], [0.14, 0.78], [0.3, 1.08], [0.18, 0.96], [0.1, 1.12], [0, 0.98]],
  [KING]: [...FOOT, [0.13, 0.66], [0.24, 0.72], [0.24, 0.78], [0.15, 0.82], [0.27, 1.02], [0.2, 1.08], [0.05, 1.08]],
};

const KNIGHT_OUTLINE: Point[] = [
  [-0.34, 0], [0.34, 0], [0.34, 0.09], [0.24, 0.15], [0.26, 0.45], [0.32, 0.7], [0.22, 0.92], [0.1, 1.04], [0.06, 0.96],
  [-0.02, 0.98], [-0.28, 0.74], [-0.34, 0.6], [-0.28, 0.54], [-0.1, 0.62], [-0.2, 0.36], [-0.24, 0.15], [-0.34, 0.09],
];

const TONES = [
  { light: '#ddd3bc', shade: '#a39981', line: '#0c0a0e' },
  { light: '#463e58', shade: '#231f2e', line: '#a99cc4' },
];

/**
 * Small pixel-art piece silhouette for the HUD and dialogs.
 * `unit` is the size of one board square in canvas pixels; `scale` enlarges it on screen.
 */
export function pieceIcon(type: PieceType, color: Color, unit = 8.5, scale = 2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(unit * 1.2);
  canvas.height = Math.round(unit * 1.55);
  canvas.className = 'piece-icon';
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  const ctx = canvas.getContext('2d')!;
  const baseX = canvas.width / 2;
  const baseY = canvas.height - unit * 0.06;
  const x = (v: number) => baseX + v * unit;
  const y = (v: number) => baseY - v * unit;

  const parts: Path2D[] = [];
  const outline = type === KNIGHT ? KNIGHT_OUTLINE : [...HALF[type], ...[...HALF[type]].reverse().map(([px, py]): Point => [-px, py])];
  const body = new Path2D();
  outline.forEach(([px, py], i) => (i ? body.lineTo(x(px), y(py)) : body.moveTo(x(px), y(py))));
  body.closePath();
  parts.push(body);
  const ball = (height: number, radius: number) => {
    const path = new Path2D();
    path.arc(x(0), y(height), radius * unit, 0, Math.PI * 2);
    parts.push(path);
  };
  const bar = (x0: number, y0: number, x1: number, y1: number) => {
    const path = new Path2D();
    path.rect(x(x0), y(y1), (x1 - x0) * unit, (y1 - y0) * unit);
    parts.push(path);
  };
  if (type === PAWN) ball(0.7, 0.17);
  if (type === BISHOP) ball(1.12, 0.06);
  if (type === QUEEN) ball(1.2, 0.06);
  if (type === KING) {
    bar(-0.045, 1.08, 0.045, 1.36);
    bar(-0.14, 1.2, 0.14, 1.28);
  }

  const tone = TONES[color];
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = tone.line;
  parts.forEach((part) => ctx.stroke(part));
  ctx.fillStyle = tone.light;
  parts.forEach((part) => ctx.fill(part));
  // Two-tone shading: the right side of every part is darker.
  ctx.fillStyle = tone.shade;
  parts.forEach((part) => {
    ctx.save();
    ctx.clip(part);
    ctx.fillRect(baseX + 0.05 * unit, 0, unit, canvas.height);
    ctx.restore();
  });
  return canvas;
}
