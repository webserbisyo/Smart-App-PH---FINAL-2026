import { useSyncExternalStore } from 'react';
import { AppearanceEnum, type Appearance } from '@smartapp/core';

// The dashboard's look, saved on this phone or computer (decisions T64, T211): Creamy white (`light`), Smart
// App (`dark`), Black, or System, which is Creamy white or Smart App with the device. Creamy white until the
// owner picks. index.html sets the same marks before the first paint.
const KEY = 'smartapp.dashboard.appearance';
const listeners = new Set<() => void>();

/** What System turns into: a look with its own colours in tokens.css. */
export type Look = Exclude<Appearance, 'system'>;

// The phone's status bar takes a plain colour: each look's page colour.
const PAGE_COLOR: Record<Look, string> = {
  light: '#f9f7f2', // brand-guard-ignore: page colour of Creamy white
  dark: '#121418', // brand-guard-ignore: page colour of Smart App
  black: '#1d1c1a', // brand-guard-ignore: page colour of Black
};

function read(): Appearance {
  try {
    const parsed = AppearanceEnum.safeParse(window.localStorage.getItem(KEY));
    return parsed.success ? parsed.data : 'light';
  } catch {
    return 'light';
  }
}

const darkQuery = (): MediaQueryList | null =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

function lookOf(appearance: Appearance): Look {
  if (appearance !== 'system') return appearance;
  return darkQuery()?.matches === true ? 'dark' : 'light';
}

/** Puts the saved look on <html>, the whole page in one step: transitions wait until the new colours are in. */
export function applyAppearance(appearance: Appearance = read()): void {
  const root = document.documentElement;
  const look = lookOf(appearance);
  root.dataset.switchingLook = '';
  root.classList.toggle('dark', look !== 'light');
  if (look === 'black') root.dataset.appearance = 'black';
  else delete root.dataset.appearance;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOR[look]);
  // Reading a style makes the browser take the new colours now, while transitions are still off.
  void window.getComputedStyle(root).color;
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => delete root.dataset.switchingLook),
  );
}

export function setAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(KEY, appearance);
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  applyAppearance(appearance);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const query = darkQuery();
  const onChange = () => applyAppearance();
  query?.addEventListener('change', onChange);
  return () => {
    listeners.delete(listener);
    query?.removeEventListener('change', onChange);
  };
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, read, () => 'light');
}
