import type * as React from 'react';

// One look for every row in Find: a 60 px target, the picture, two lines and what can be done at the end.
export const ROW =
  'flex min-h-15 w-full min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left outline-none transition-colors duration-fast hover-hover:hover:bg-muted focus-visible:bg-accent';

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-1">
      <h3 className="px-4 pt-2 pb-1 text-xs font-bold text-muted-foreground">{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

export function RowText({ title, line }: { title: React.ReactNode; line: React.ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold">{title}</span>
      <span className="block truncate text-xs text-muted-foreground tabular-nums">{line}</span>
    </span>
  );
}
