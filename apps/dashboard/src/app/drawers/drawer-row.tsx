import { drawerGap, formatClock, formatPeso, teamDrawerWords, type Drawer } from '@smartapp/core';
import { ActorFace, useActorName } from '@/app/activity/activity-row';
import { DrawerResult } from './drawer-result.js';
import { dayText, whoseDrawer } from './drawer-text.js';
import { LookButton, useMayLook } from './look-button.js';

const W = teamDrawerWords;

/**
 * One closed drawer: whose, when, what should be in it, what was, and the difference. A tap shows how it adds up.
 * On Team › Drawers and Sales › Money.
 */
export function DrawerRow({
  drawer,
  now,
  onOpen,
}: {
  drawer: Drawer;
  now: Date;
  onOpen: () => void;
}) {
  const nameOf = useActorName();
  const mayLook = useMayLook();
  const whose = whoseDrawer(nameOf(drawer.by));
  const from = formatClock(drawer.openedAt);
  return (
    <li className="flex flex-wrap items-center transition-colors hover:bg-muted/50">
      <button
        type="button"
        onClick={onOpen}
        aria-label={W.openIt(whose)}
        className="flex min-w-full flex-1 items-center gap-3 px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:min-w-0"
      >
        <ActorFace actor={drawer.by} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold">{whose}</span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {dayText(drawer.openedAt, now)} ·{' '}
            {drawer.closedAt ? W.between(from, formatClock(drawer.closedAt)) : from}
          </span>
        </span>
        <span className="hidden flex-col items-end text-xs text-muted-foreground tabular-nums sm:flex">
          {drawer.shouldBe === null ? null : <span>{W.shouldBe(formatPeso(drawer.shouldBe))}</span>}
          {drawer.counted === null ? null : (
            <span className="font-semibold text-foreground">
              {W.countedLine(formatPeso(drawer.counted))}
            </span>
          )}
        </span>
        <DrawerResult gap={drawerGap(drawer)} />
      </button>
      {mayLook(drawer) ? (
        <LookButton drawer={drawer} className="mx-3.5 mb-3 flex-1 sm:mb-0 sm:ml-0 sm:flex-none" />
      ) : null}
    </li>
  );
}
