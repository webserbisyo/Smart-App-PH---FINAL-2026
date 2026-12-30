// The sound of a new order. One audio context for the whole page: a tablet that stays open for weeks would run out of
// them, and a browser that blocks sound until the first tap only has to be asked once.

export const SOUND_KEY = 'smartapp:order-sound-enabled';

/** What this device picked; null when nobody chose yet. */
export function savedSound(): boolean | null {
  try {
    const saved = window.localStorage.getItem(SOUND_KEY);
    return saved === null ? null : saved === 'true';
  } catch {
    return null;
  }
}

export function saveSound(on: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, String(on));
  } catch {
    // Private mode: it counts until the page closes.
  }
}

// A sound held back this long is old news: ringing at the next tap would only confuse.
const STILL_NEW_MS = 500;

let shared: AudioContext | null = null;

function audio(): AudioContext | null {
  // Nobody tapped yet: asking now only fills the console with warnings. An older browser can't tell, so it is asked.
  if ('userActivation' in navigator && !navigator.userActivation.hasBeenActive) return null;
  // Safari has had the unprefixed AudioContext since 14.1.
  if (typeof window.AudioContext !== 'function') return null;
  try {
    shared ??= new window.AudioContext();
    return shared;
  } catch {
    return null;
  }
}

/** Asks the browser to let this page make sound; false while it still wants a tap first. */
export async function wakeSound(): Promise<boolean> {
  const context = audio();
  if (!context) return false;
  if (context.state !== 'running') {
    // Before the first tap this promise never settles, so don't wait for it alone.
    const waited = new Promise((resolve) => window.setTimeout(resolve, STILL_NEW_MS));
    await Promise.race([context.resume().catch(() => undefined), waited]);
  }
  return context.state === 'running';
}

// D5 then A5; the kitchen's rings twice, with a fuller tone that carries over a fan.
const RINGS = {
  soft: { tone: 'sine', level: 0.12, at: [0] },
  loud: { tone: 'triangle', level: 0.5, at: [0, 0.6] },
} as const;

/** soft: at a desk or a counter. loud: a tablet on a kitchen wall (T228). */
export function chime(kind: keyof typeof RINGS = 'soft'): void {
  void wakeSound().then((awake) => {
    const context = audio();
    if (!awake || !context) return;
    const ring = RINGS[kind];
    for (const wait of ring.at) {
      const start = context.currentTime + wait;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = ring.tone;
      osc.frequency.setValueAtTime(587.33, start);
      osc.frequency.setValueAtTime(880, start + 0.1);
      gain.gain.setValueAtTime(ring.level, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    }
  });
}
