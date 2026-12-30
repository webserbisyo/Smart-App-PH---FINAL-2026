import * as React from 'react';
import { CalendarDaysIcon, KanbanSquareIcon, ListIcon } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { ordersWords, words } from '@smartapp/core';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { useCan, useStaff } from '@/app/me';
import { BusyMenu } from '@/app/orders/busy-menu';
import { SoundButton } from '@/app/orders/sound-button';
import { PageHead } from '@/app/shell/page-bar';
import { PhoneActions } from '@/app/shell/phone-title';
import { BookingRulesSheet } from './booking-rules-sheet.js';
import type { OrderView } from './search.js';

const VIEW_ICON = { board: KanbanSquareIcon, list: ListIcon, bookings: CalendarDaysIcon } as const;

/**
 * Orders' one top row (T192): Board, List and Calendar beside the title, with the bell and Busy at the end.
 * Find (the top bar's magnifier, or "/") searches every order, so this row has no search box. A phone keeps
 * the three views only; the bell and Busy are on Your shop, behind the owner's picture.
 */
export function OrdersToolbar({
  slug,
  view,
  views,
}: {
  slug: string;
  view: OrderView;
  // The views this shop has (the Calendar only when it takes orders ahead).
  views: readonly OrderView[];
}) {
  const [timesOpen, setTimesOpen] = React.useState(false);
  const phone = useFormFactor() === 'phone';
  const staff = useStaff() !== null;
  const canPause = useCan('orders:pause');
  const canSetTimes = useCan('orders:rules');
  const tabs = views.map((id) => {
    const Icon = VIEW_ICON[id];
    return {
      id,
      label: ordersWords.views[id],
      icon: <Icon aria-hidden="true" />,
      active: id === view,
      link: (
        <Link to="/orders" search={(prev: Record<string, unknown>) => ({ ...prev, view: id })} />
      ),
    };
  });

  return (
    <>
      <PageHead
        title={words.screens.orders.title}
        tabs={tabs}
        tabsLabel={ordersWords.views.label}
        fillTabs={phone}
        actions={
          phone ? undefined : (
            <>
              <SoundButton />
              {canPause ? (
                <BusyMenu
                  slug={slug}
                  onOrderTimes={canSetTimes ? () => setTimesOpen(true) : undefined}
                />
              ) : null}
            </>
          )
        }
      />
      {/* The owner's phone has these two on Your shop, a page the team doesn't open (T227). */}
      {phone && staff ? (
        <PhoneActions>
          <SoundButton className="border-transparent bg-transparent" />
          {canPause ? <BusyMenu slug={slug} className="border-transparent px-3" /> : null}
        </PhoneActions>
      ) : null}
      {canSetTimes ? (
        <BookingRulesSheet open={timesOpen} onOpenChange={setTimesOpen} slug={slug} />
      ) : null}
    </>
  );
}
