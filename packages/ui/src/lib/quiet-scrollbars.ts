// Quiet scrollbars (T211): a list's bar shows while the list moves or right after the mouse points at it, then
// fades. The browser's own bar keeps a strip free beside every list, also when it is hidden, so photos and
// lines stopped short of the edge. This draws the bar over the list instead: nothing is kept free. One bar per
// direction for the whole page, because only the list under the mouse needs one.

/** How long a bar stays after the last move. */
const STAY_MS = 900;
const THICK = 6;
const GAP = 3;
const SHORTEST = 28;
/** How close to the edge a press takes hold of the bar. */
const REACH = 12;
// Lists that hide their bar on purpose (swipe rows), and installed scroll areas that draw their own.
const NO_BAR =
  '.scrollbar-none, .no-scrollbar, [class*="scrollbar-width:none"], [data-slot="scroll-area-viewport"], [data-slot="data-grid-scroll-area"]';

type Direction = 'y' | 'x';

interface Bar {
  readonly direction: Direction;
  readonly el: HTMLElement;
  list: HTMLElement | null;
  timer: number;
  // Where the bar is drawn and how far it can go, in page pixels.
  start: number;
  length: number;
  room: number;
  edge: number;
}

function makeBar(direction: Direction): Bar {
  const el = document.createElement('div');
  el.dataset.slot = 'quiet-scrollbar';
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  return { direction, el, list: null, timer: 0, start: 0, length: 0, room: 0, edge: 0 };
}

function hide(bar: Bar): void {
  delete bar.el.dataset.shown;
}

function draw(bar: Bar, list: HTMLElement): void {
  const y = bar.direction === 'y';
  const page = list === document.documentElement;
  const box = list.getBoundingClientRect();
  const view = y ? list.clientHeight : list.clientWidth;
  const all = y ? list.scrollHeight : list.scrollWidth;
  if (all - view < 2) return hide(bar);
  const at = (y ? list.scrollTop : list.scrollLeft) / (all - view);
  const track = view - GAP * 2;
  bar.list = list;
  bar.length = Math.max(SHORTEST, (track * view) / all);
  bar.room = track - bar.length;
  bar.start = (page ? 0 : y ? box.top : box.left) + GAP + bar.room * at;
  bar.edge = page ? (y ? window.innerWidth : window.innerHeight) : y ? box.right : box.bottom;
  const across = bar.edge - GAP - THICK;
  bar.el.style.transform = y
    ? `translate(${across}px, ${bar.start}px)`
    : `translate(${bar.start}px, ${across}px)`;
  bar.el.style.width = `${y ? THICK : bar.length}px`;
  bar.el.style.height = `${y ? bar.length : THICK}px`;
  bar.el.dataset.shown = '';
  window.clearTimeout(bar.timer);
  bar.timer = window.setTimeout(() => hide(bar), STAY_MS);
}

/** The nearest list around an element that has more to scroll to. */
function listAround(from: Element): HTMLElement | null {
  for (let el: Element | null = from; el; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) continue;
    if (el === document.documentElement) return el;
    const { overflowX, overflowY } = window.getComputedStyle(el);
    if (/auto|scroll/.test(`${overflowX} ${overflowY}`)) return el;
  }
  return null;
}

function scrolls(list: HTMLElement, direction: Direction): boolean {
  if (list === document.documentElement) return true;
  const { overflowX, overflowY } = window.getComputedStyle(list);
  return /auto|scroll/.test(direction === 'y' ? overflowY : overflowX);
}

/** Starts once, for a mouse or trackpad only; a touch screen's own bars already hide. */
export function watchScrollbars(): void {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  const bars = [makeBar('y'), makeBar('x')];
  const show = (list: HTMLElement) => {
    if (list.matches(NO_BAR)) return;
    for (const bar of bars) if (scrolls(list, bar.direction)) draw(bar, list);
  };
  const barAt = (event: PointerEvent) =>
    bars.find((bar) => {
      if (bar.el.dataset.shown === undefined) return false;
      const y = bar.direction === 'y';
      const along = y ? event.clientY : event.clientX;
      const across = y ? event.clientX : event.clientY;
      return (
        across <= bar.edge &&
        across >= bar.edge - REACH &&
        along >= bar.start &&
        along <= bar.start + bar.length
      );
    });

  document.addEventListener(
    'scroll',
    (event) => {
      const target = event.target === document ? document.documentElement : event.target;
      if (target instanceof HTMLElement) show(target);
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
      const list = listAround(event.target);
      if (list) show(list);
    },
    { passive: true },
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      const bar = barAt(event);
      if (bar?.list) draw(bar, bar.list);
    },
    { passive: true },
  );

  // The bar lets every press through to the page under it, so holding it is read here first: a press on it
  // moves the list and never taps the row beneath, or counts as a tap outside a dialog.
  document.addEventListener(
    'pointerdown',
    (event) => {
      const bar = event.button === 0 && event.pointerType === 'mouse' ? barAt(event) : undefined;
      const list = bar?.list;
      if (!bar || !list) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const y = bar.direction === 'y';
      const from = y ? event.clientY : event.clientX;
      const was = y ? list.scrollTop : list.scrollLeft;
      const reach = y ? list.scrollHeight - list.clientHeight : list.scrollWidth - list.clientWidth;
      const move = (e: PointerEvent) => {
        const next = was + (((y ? e.clientY : e.clientX) - from) / Math.max(1, bar.room)) * reach;
        if (y) list.scrollTop = next;
        else list.scrollLeft = next;
      };
      const swallow = (e: Event) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      const stop = () => {
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', stop, true);
        // The click that ends the drag belongs to the bar too.
        window.setTimeout(() => window.removeEventListener('click', swallow, true));
      };
      window.addEventListener('mousedown', swallow, { capture: true, once: true });
      window.addEventListener('click', swallow, true);
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', stop, true);
    },
    true,
  );
}
