import type * as React from 'react';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';

/** A panel's scrolling fields, with an optional row that stays at the bottom (Save, the colour check). */
export function PanelBody({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <>
      {/* Up and down stay the browser's scroll; sideways is the phone sheet's swipe back. */}
      <ScrollHint className="touch-pan-y">
        <div className="flex flex-col gap-5 px-4 pt-4 pb-6 md:px-5">{children}</div>
      </ScrollHint>
      {footer ? (
        <div className="flex shrink-0 items-center gap-3 border-t bg-card px-4 py-3 md:px-5">
          {footer}
        </div>
      ) : null}
    </>
  );
}

/** A small heading inside a panel, with one line under it. */
export function PanelHeading({
  children,
  note,
}: {
  children: React.ReactNode;
  note?: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <h3 className="text-sm font-bold">{children}</h3>
      {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
    </div>
  );
}
