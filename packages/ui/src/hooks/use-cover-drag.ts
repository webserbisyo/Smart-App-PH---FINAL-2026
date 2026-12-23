import { useRef, useState, type PointerEvent, type SyntheticEvent } from 'react';

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** How many pixels of the photo hide above and below its frame. */
function roomIn(box: HTMLDivElement): number {
  const img = box.querySelector('img');
  if (!img || img.naturalWidth === 0) return 0;
  const frame = box.getBoundingClientRect();
  return (frame.width * img.naturalHeight) / img.naturalWidth - frame.height;
}

const MIN_ROOM = 8;

/**
 * Dragging a cover photo up and down in its frame (T206): the photo follows the finger, and `y` is how far
 * down the photo the frame looks (0 top, 100 bottom). Put `handlers` on the frame, with `touch-none`
 * so the page doesn't scroll under the finger. A photo no taller than the frame has nowhere
 * to go: `canMove` is false, so nothing invites a drag that does nothing.
 */
export function useCoverDrag({ y, onMove }: { y: number; onMove: (y: number) => void }) {
  const start = useRef<{ at: number; y: number; room: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [canMove, setCanMove] = useState(false);
  const stop = () => {
    start.current = null;
    setDragging(false);
  };
  return {
    dragging,
    canMove,
    handlers: {
      onLoadCapture: (event: SyntheticEvent<HTMLDivElement>) =>
        setCanMove(roomIn(event.currentTarget) >= MIN_ROOM),
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        const box = event.currentTarget;
        const room = roomIn(box);
        if (room < MIN_ROOM) return;
        start.current = { at: event.clientY, y, room };
        setDragging(true);
        box.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        const from = start.current;
        if (!from) return;
        const next = clamp(from.y - ((event.clientY - from.at) / from.room) * 100);
        if (next !== y) onMove(next);
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    },
  };
}
