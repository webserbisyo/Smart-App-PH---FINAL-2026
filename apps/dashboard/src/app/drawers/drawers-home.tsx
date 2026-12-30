import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, WalletIcon } from 'lucide-react';
import { drawerGap, formatPeso, leftOpen, teamDrawerWords, type Drawer } from '@smartapp/core';
import { useDrawers } from '@smartapp/data';
import { cn } from 'cn';
import { useActorName } from '../activity/activity-row.js';
import { useCan } from '../me.js';
import { useIsPro } from '../use-is-pro.js';
import { dayInText, gapText, whoseDrawer } from './drawer-text.js';

const W = teamDrawerWords.home;

/**
 * On Home, only when a drawer needs a look (T232): one that was short, had extra or was not counted, or one that is
 * still open since another day. A tap opens it.
 */
export function DrawersHome({ now }: { now: Date }) {
  const may = useCan('sales:view');
  const { pro } = useIsPro();
  const page = useDrawers({ enabled: may && pro }).data?.pages[0];
  const nameOf = useActorName();
  if (!page) return null;
  const stale = page.open && leftOpen(page.open.openedAt, now) ? page.open : null;
  const first = page.look[0];
  if (!stale && !first) return null;
  const short = first ? drawerGap(first) : null;
  return (
    <ul className="flex flex-col gap-2 md:grid md:auto-cols-fr md:grid-flow-col md:gap-3">
      {first ? (
        <Row
          drawer={first}
          title={lineOf(
            first,
            whoseDrawer(nameOf(first.by)),
            dayInText(first.closedAt ?? first.openedAt, now),
          )}
          line={page.look.length > 1 ? W.more(page.look.length - 1) : W.line}
          red={short !== null && short < 0}
        />
      ) : null}
      {stale ? (
        <Row
          drawer={stale}
          title={W.open(whoseDrawer(nameOf(stale.by)), dayInText(stale.openedAt, now))}
          line={W.openLine}
          red={false}
        />
      ) : null}
    </ul>
  );
}

function lineOf(drawer: Drawer, whose: string, day: string): string {
  const gap = drawerGap(drawer);
  if (gap === null) return W.notCounted(whose, day);
  return (gap < 0 ? W.short : W.extra)(whose, formatPeso(Math.abs(gap)), day);
}

function Row({
  drawer,
  title,
  line,
  red,
}: {
  drawer: Drawer;
  title: string;
  line: string;
  red: boolean;
}) {
  return (
    <li>
      <Link
        to="/team/drawers"
        search={{ drawer: drawer.id }}
        aria-label={`${title}. ${gapText(drawerGap(drawer))}`}
        className={cn(
          'flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2 transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring',
          red ? 'bg-destructive-soft text-destructive-text' : 'bg-warning-soft text-warning-text',
        )}
      >
        <WalletIcon aria-hidden="true" className="size-5 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col text-sm">
          <span className="font-bold">{title}</span>
          <span className="text-xs">{line}</span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
      </Link>
    </li>
  );
}
