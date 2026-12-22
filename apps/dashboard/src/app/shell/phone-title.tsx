import * as React from 'react';
import { createPortal } from 'react-dom';

/** The phone top bar's title, for a page that shows who or what it is about there (a message, T192). */
export interface PhoneTitleSlot {
  slot: HTMLElement | null;
  setFilled: (filled: boolean) => void;
}

export const PhoneTitleContext = React.createContext<PhoneTitleSlot | null>(null);

/** Takes the place of the page's name in the phone top bar while it is on screen; nothing on a laptop. */
export function PhoneTitle({ children }: { children: React.ReactNode }) {
  const title = React.use(PhoneTitleContext);
  const setFilled = title?.setFilled;
  React.useLayoutEffect(() => {
    setFilled?.(true);
    return () => setFilled?.(false);
  }, [setFilled]);
  return title?.slot ? createPortal(children, title.slot) : null;
}
