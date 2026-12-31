import type * as React from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import type { LucideIcon } from 'lucide-react';
import { cn } from 'cn';

export interface StatItem {
  label: string;
  value: string;
  note?: string | undefined;
  icon: LucideIcon;
  // The icon's colours: a soft fill and its text.
  tone: string;
  link?: Pick<LinkProps, 'to' | 'search'> | undefined;
}

const CARD =
  'flex h-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-xs';

/**
 * Super Admin's row of numbers (T253), the same tile look as the Shops filters: an icon, the word and the
 * number. Two by two on a phone, one line on a laptop. With a link the whole tile opens its page.
 */
export function StatRow({ items, label }: { items: readonly StatItem[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className={cn(
        'grid grid-cols-2 gap-2.5',
        items.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
      )}
    >
      {items.map((item) => (
        <li key={item.label} className="min-w-0">
          {item.link ? (
            <Link
              {...item.link}
              className={cn(
                CARD,
                'transition-colors duration-base outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
              )}
            >
              <Inside item={item} />
            </Link>
          ) : (
            <div className={CARD}>
              <Inside item={item} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Inside({ item }: { item: StatItem }): React.ReactNode {
  const Icon = item.icon;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'hidden size-10 shrink-0 items-center justify-center rounded-xl sm:flex',
          item.tone,
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-semibold text-balance text-muted-foreground">
          {item.label}
        </span>
        <span className="truncate text-lg leading-tight font-extrabold tabular-nums xl:text-xl">
          {item.value}
        </span>
        {item.note ? <span className="text-xs text-muted-foreground">{item.note}</span> : null}
      </span>
    </>
  );
}
