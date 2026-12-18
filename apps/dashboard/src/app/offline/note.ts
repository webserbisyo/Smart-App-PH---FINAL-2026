// New order's offline note (T190): closed for this visit with its X; the top bar's Offline sign stays.
const KEY = 'smartapp:offline-note-hidden';

export function offlineNoteHidden(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function hideOfflineNote(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Private browsing without storage: the note just stays closed until the page reloads.
  }
}
