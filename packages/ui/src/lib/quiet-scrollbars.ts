// Quiet scrollbars (T211): a list's bar shows while the list moves or right after the mouse points at it, then
// fades. The colours and the hidden state live in globals.css; this only marks the list with data-scrollbar.

/** How long a bar stays after the last move. */
const STAY_MS = 900;
const FADE_MS = 200;

const timers = new WeakMap<HTMLElement, number>();

function hide(list: HTMLElement): void {
  const shown = window.getComputedStyle(list).scrollbarColor;
  delete list.dataset.scrollbar;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  list.animate([{ scrollbarColor: shown }, { scrollbarColor: 'transparent transparent' }], FADE_MS);
}

function show(list: HTMLElement): void {
  window.clearTimeout(timers.get(list));
  list.dataset.scrollbar = '';
  timers.set(
    list,
    window.setTimeout(() => hide(list), STAY_MS),
  );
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

/** Starts once, for a mouse or trackpad only; a touch screen's own bars already hide. */
export function watchScrollbars(): void {
  if (!window.matchMedia('(pointer: fine)').matches) return;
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
}
