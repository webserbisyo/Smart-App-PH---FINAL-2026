import type { ReactNode } from 'react';
import { cn } from '@smartapp/ui/lib/utils';

/** A paper section with a torn top edge over the section before it (T214). */
export function Section({
  id,
  tone,
  edge = '1',
  flip = false,
  dots = false,
  className,
  children,
}: {
  id?: string;
  /** The section's colour and its words' colour. */
  tone: string;
  edge?: '1' | '2';
  flip?: boolean;
  dots?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn('land-paper land-pad', tone)}>
      <i aria-hidden="true" data-shape={edge} data-flip={flip || undefined} className="land-torn" />
      {dots ? <i aria-hidden="true" className="land-dots" /> : null}
      <div className={cn('land-wrap', className)}>{children}</div>
    </section>
  );
}

/** A section's headline, with its last words on a paper strip. */
export function Title({
  children,
  strip,
  number = false,
  paper,
  end,
}: {
  children: ReactNode;
  strip?: string;
  /** A number on the strip takes the headline's own letters. */
  number?: boolean;
  paper?: 'white';
  end?: string;
}) {
  return (
    <h2 className="land-title land-size-h2">
      {children}
      {strip ? (
        <>
          {' '}
          <span
            className="land-strip"
            data-paper={paper}
            data-letters={number ? 'number' : undefined}
          >
            {strip}
          </span>
        </>
      ) : null}
      {end ? ` ${end}` : null}
    </h2>
  );
}

/** The line under a headline. */
export function Sub({ children }: { children: ReactNode }) {
  return <p className="mt-4 max-w-170 text-lg/relaxed">{children}</p>;
}
