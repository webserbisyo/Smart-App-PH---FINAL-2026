import * as React from 'react';
import { CalendarDaysIcon, KanbanSquareIcon, ListIcon } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { ordersWords, words } from '@smartapp/core';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { BusyMenu } from '@/app/orders/busy-menu';
import { SoundButton } from '@/app/orders/sound-button';
import { PageHead } from '@/app/shell/page-bar';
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
              <BusyMenu slug={slug} onOrderTimes={() => setTimesOpen(true)} />
            </>
          )
        }
      />
      <BookingRulesSheet open={timesOpen} onOpenChange={setTimesOpen} slug={slug} />
    </>
  );
}
