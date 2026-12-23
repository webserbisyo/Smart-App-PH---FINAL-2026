// Long enough for every tile drawn together to ask, short enough not to be felt.
const WAIT_MS = 15;

/**
 * Turns many single asks into a few calls: ids asked for within a moment of each other go out together, `max`
 * at a time (the photo library's payment photos, T202). An id the answer leaves out gives null.
 */
export function inBatches<Value>(
  max: number,
  read: (ids: string[]) => Promise<ReadonlyMap<string, Value>>,
): (id: string) => Promise<Value | null> {
  let waiting: {
    id: string;
    done: (value: Value | null) => void;
    fail: (error: unknown) => void;
  }[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  const send = () => {
    timer = null;
    const all = waiting;
    waiting = [];
    for (let i = 0; i < all.length; i += max) {
      const batch = all.slice(i, i + max);
      read([...new Set(batch.map((ask) => ask.id))]).then(
        (found) => batch.forEach((ask) => ask.done(found.get(ask.id) ?? null)),
        (error: unknown) => batch.forEach((ask) => ask.fail(error)),
      );
    }
  };

  return (id) =>
    new Promise((done, fail) => {
      waiting.push({ id, done, fail });
      timer ??= setTimeout(send, WAIT_MS);
    });
}
