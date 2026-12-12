import * as React from 'react';

// How long a search waits after the last letter before it asks (T158).
export const SEARCH_DEBOUNCE_MS = 250;

/**
 * A search box whose words also live in the address (Orders, Members). The box keeps its own text, so every
 * letter shows at once, and the address (and the search) follows after a short pause (T158: tying the box to
 * the address lost letters while each change waited on the network). Clear filters or Back still update the
 * box. A trailing space while typing stays in the box.
 */
export function useSearchText(
  query: string,
  onCommit: (q: string) => void,
): [string, (text: string) => void] {
  const [text, setText] = React.useState(query);
  // What this box last sent: the address catching up with it must not undo letters typed since.
  const [sent, setSent] = React.useState(query);
  const [lastQuery, setLastQuery] = React.useState(query);
  if (lastQuery !== query) {
    setLastQuery(query);
    if (query !== sent && text.trim() !== query) {
      setText(query);
      setSent(query);
    }
  }

  React.useEffect(() => {
    const next = text.trim();
    if (next === query) return;
    const timer = window.setTimeout(() => {
      setSent(next);
      onCommit(next);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text, query, onCommit]);

  return [text, setText];
}

/** The value once it has stayed the same for a short pause: one search per word, not one per letter. */
export function useDebouncedValue<T>(value: T, delay = SEARCH_DEBOUNCE_MS): T {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
