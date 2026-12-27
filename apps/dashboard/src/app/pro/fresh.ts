import { previewActive } from '../preview.js';

/** What the address asked for once and this tab keeps: `?welcome=pro` (just moved up) and `?mock=empty`. */
function remembered(param: string, value: string, key: string): boolean {
  if (!previewActive()) return false;
  try {
    const search = new URLSearchParams(window.location.search);
    if (search.get(param) === value) window.sessionStorage.setItem(key, '1');
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

// PROTOTYPE: the first day on Pro. The shop has its orders, but nobody on the team and nothing counted yet.
export const PRO_NEW = remembered('welcome', 'pro', 'smartapp:pro-new');
/** Pro's own records are still empty: the first day on Pro, or a shop with nothing at all. */
export const PRO_FRESH = PRO_NEW || remembered('mock', 'empty', 'smartapp:pro-fresh');

/** Opens the dashboard again on the other plan. The demo page around it does it itself. */
export function openPlan(pro: boolean, path: string): void {
  if (window.parent !== window) {
    window.parent.postMessage({ channel: 'smartapp-pro-plan', pro, path }, '*');
    return;
  }
  try {
    window.sessionStorage.setItem('smartapp:pro', pro ? 'on' : 'off');
  } catch {
    // Storage blocked: the address says it instead.
  }
  window.location.assign(`${path}${path.includes('?') ? '&' : '?'}pro=${pro ? 'on' : 'off'}`);
}
