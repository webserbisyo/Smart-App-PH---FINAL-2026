// Confetti for the two happy moments. canvas-confetti loads only when one is called, and never fires under
// reduced motion (disableForReducedMotion).

import type { CreateTypes } from 'canvas-confetti';

export interface Point {
  // 0..1 of the viewport, like canvas-confetti's origin.
  x: number;
  y: number;
}

// One instance that draws on the page itself. The library's default runs in a blob: worker, which the
// dashboard's Content Security Policy (worker-src 'self') blocks with a console error.
let instance: CreateTypes | null = null;

async function confetti() {
  if (instance) return instance;
  const mod = await import('canvas-confetti');
  instance = mod.default.create(undefined, { resize: true, useWorker: false });
  return instance;
}

const Z_CONFETTI = 70; // --z-confetti

/** A small burst where a stamp lands (about 20 particles). */
export async function stampBurst(origin: Point): Promise<void> {
  const fire = await confetti();
  await fire({
    particleCount: 20,
    spread: 45,
    startVelocity: 22,
    scalar: 0.7,
    ticks: 90,
    origin,
    zIndex: Z_CONFETTI,
    disableForReducedMotion: true,
  });
}

/** The stamp hits its slot halfway through --duration-stamp: the burst waits for it, with a short buzz on Android. */
export function stampLanded(slot: Element | null): void {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) return;
  setTimeout(() => {
    const box = slot?.getBoundingClientRect();
    if ('vibrate' in navigator) navigator.vibrate(20);
    void stampBurst(
      box
        ? {
            x: (box.left + box.width / 2) / window.innerWidth,
            y: (box.top + box.height / 2) / window.innerHeight,
          }
        : { x: 0.5, y: 0.4 },
    );
  }, 400);
}

/** Side cannons, once, when a reward is ready. */
export async function rewardReady(): Promise<void> {
  const fire = await confetti();
  const shared = {
    particleCount: 60,
    spread: 60,
    startVelocity: 45,
    ticks: 160,
    zIndex: Z_CONFETTI,
    disableForReducedMotion: true,
  };
  await Promise.all([
    fire({ ...shared, angle: 60, origin: { x: 0, y: 0.7 } }),
    fire({ ...shared, angle: 120, origin: { x: 1, y: 0.7 } }),
  ]);
}
