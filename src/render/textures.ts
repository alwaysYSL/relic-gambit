/** Small deterministic random generator so procedural textures look the same on every run. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TILE = 16;
const DARK: [number, number, number] = [47, 42, 53];
const LIGHT: [number, number, number] = [117, 105, 92];

/**
 * Pixel-art texture for the 64 squares: worn stone tiles with grout lines,
 * a faint bevel and a few cracks. Canvas row 0 is rank 8, column 0 is file a.
 */
export function createBoardTexture(): HTMLCanvasElement {
  const size = TILE * 8;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const random = seededRandom(0x5eed);
  const shade = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tx = x % TILE;
      const ty = y % TILE;
      let s = (random() - 0.5) * 16;
      if (tx === 0 || ty === 0) s -= 20; // grout
      else if (tx === 1 || ty === 1) s += 9; // lit edge
      else if (tx === TILE - 1 || ty === TILE - 1) s -= 8; // shaded edge
      shade[y * size + x] = s;
    }
  }
  // Cracks: short random walks inside some tiles.
  for (let cell = 0; cell < 64; cell++) {
    if (random() > 0.4) continue;
    let x = (cell % 8) * TILE + 3 + Math.floor(random() * 10);
    let y = Math.floor(cell / 8) * TILE + 3 + Math.floor(random() * 10);
    const length = 4 + Math.floor(random() * 6);
    for (let i = 0; i < length; i++) {
      shade[y * size + x] -= 24;
      x += Math.floor(random() * 3) - 1;
      y += random() < 0.7 ? 1 : 0;
      if (x % TILE < 2 || x % TILE > TILE - 2 || y % TILE < 2 || y % TILE > TILE - 2) break;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const file = Math.floor(x / TILE);
      const rank = 7 - Math.floor(y / TILE);
      const base = (file + rank) % 2 === 0 ? DARK : LIGHT;
      const i = (y * size + x) * 4;
      const s = shade[y * size + x];
      image.data[i] = base[0] + s;
      image.data[i + 1] = base[1] + s;
      image.data[i + 2] = base[2] + s;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
