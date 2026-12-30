// One key for one thing being saved (T226): when the answer got lost on the way (slow data, a timeout) and the owner
// taps again, the same key goes with it, so the API writes the money down once.
import { useCallback, useRef } from 'react';
import { newRequestKey } from '../api-client';

export type SameSend = <T>(what: string, send: (requestKey: string) => Promise<T>) => Promise<T>;

/** `what` says what is being saved: the same words after a failure get the same key; once saved, a new one. */
export function useSameSend(): SameSend {
  const kept = useRef(new Map<string, string>());
  return useCallback(async (what, send) => {
    const key = kept.current.get(what) ?? newRequestKey();
    kept.current.set(what, key);
    const answer = await send(key);
    kept.current.delete(what);
    return answer;
  }, []);
}
