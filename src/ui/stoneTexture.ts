import { seededRandom } from '../render/textures';

/**
 * Paints a small tile of dark stone grain and exposes it to CSS as `--tex-stone`.
 * Panels and buttons layer it under their gradients so surfaces are not flat colour.
 */
export function installStoneTexture(): void {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const random = seededRandom(0xc0ffee);

  // Coarse blotches, wrapped at the edges so the tile repeats without seams.
  const cells = 8;
  const blotch = Array.from({ length: cells * cells }, () => (random() - 0.5) * 14);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cells;
      const gy = (y / size) * cells;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const at = (cx: number, cy: number) => blotch[(cy % cells) * cells + (cx % cells)];
      const coarse =
        at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
      const grain = (random() - 0.5) * 12;
      const pit = random() < 0.012 ? -16 : 0;
      const value = coarse + grain + pit;
      const i = (y * size + x) * 4;
      image.data[i] = 128 + value;
      image.data[i + 1] = 124 + value;
      image.data[i + 2] = 132 + value;
      // Mid-grey with low alpha: darkens or lightens whatever colour lies underneath.
      image.data[i + 3] = 46;
    }
  }
  ctx.putImageData(image, 0, 0);
  document.documentElement.style.setProperty('--tex-stone', `url(${canvas.toDataURL('image/png')})`);
}
