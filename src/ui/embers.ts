interface Ember {
  x: number;
  y: number;
  speed: number;
  drift: number;
  phase: number;
  size: number;
}

/** Canvas pixels are this many times larger than screen pixels, to match the pixel look of the board. */
const PIXEL = 3;
const COUNT = 34;

/**
 * Slow rising embers behind a screen. Returns a function that stops and removes them.
 * Skipped when the system asks for reduced motion.
 */
export function startEmbers(host: HTMLElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'embers';
  host.prepend(canvas);
  const ctx = canvas.getContext('2d')!;
  const embers: Ember[] = [];
  let frame = 0;
  let last = performance.now();

  const spawn = (anywhere: boolean): Ember => ({
    x: Math.random() * canvas.width,
    y: anywhere ? Math.random() * canvas.height : canvas.height + 2,
    speed: 5 + Math.random() * 11,
    drift: 2 + Math.random() * 5,
    phase: Math.random() * Math.PI * 2,
    size: Math.random() < 0.25 ? 2 : 1,
  });

  const resize = () => {
    canvas.width = Math.max(1, Math.round(host.clientWidth / PIXEL));
    canvas.height = Math.max(1, Math.round(host.clientHeight / PIXEL));
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  for (let i = 0; i < COUNT; i++) embers.push(spawn(true));

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    embers.forEach((ember, i) => {
      ember.y -= ember.speed * dt;
      ember.phase += dt * 1.6;
      ember.x += Math.sin(ember.phase) * ember.drift * dt;
      if (ember.y < -2) embers[i] = spawn(false);
      // Embers cool from orange to dark red as they rise, and flicker.
      const height = 1 - ember.y / canvas.height;
      const flicker = 0.55 + 0.45 * Math.sin(ember.phase * 3.1);
      const alpha = Math.max(0, 1 - height * 1.15) * flicker;
      ctx.fillStyle = `rgba(${Math.round(240 - height * 60)}, ${Math.round(140 - height * 90)}, ${Math.round(60 - height * 20)}, ${alpha.toFixed(3)})`;
      ctx.fillRect(Math.round(ember.x), Math.round(ember.y), ember.size, ember.size);
    });
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.remove();
  };
}
