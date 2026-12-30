import { CalendarClockIcon, ChevronRightIcon, ShieldAlertIcon } from 'lucide-react';
import type { OrderType } from '@smartapp/core';
import { ordersWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { IconTile } from '@smartapp/ui/components/reui/icon-tile';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { Scroller } from '@smartapp/ui/components/scroller';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { cn } from 'cn';
import { useCan, useTotalText } from '@/app/me';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { ORDER_FILTERS, type OrderFilter } from './search.js';

export interface TypeTotals {
  // On today's Board (T95).
  count: number;
  total: number;
  // Booked for a later time, not on the Board yet.
  booked: number;
}

export interface TypeCardsProps {
  // The shop's order types, in its own order (Delivery hides for a shop that doesn't deliver).
  types: readonly OrderType[];
  totals: Readonly<Record<OrderType, TypeTotals>>;
  // Transfer payments waiting for the owner's check; the "To check" card shows only when > 0.
  toCheck: number;
  value: OrderFilter | undefined;
  onChange: (value: OrderFilter | undefined) => void;
  // Opens the Calendar (or the List's Upcoming) from "+N booked".
  onShowBooked: () => void;
}

/**
 * Type cards (D3): one card per order type with icon, word, count and total. No "All": tap a card to
 * filter, tap it again to clear. Built from the installed Toggle Group and ReUI Icon Tile.
 */
export function TypeCards({
  types,
  totals,
  toCheck,
  value,
  onChange,
  onShowBooked,
}: TypeCardsProps) {
  const totalText = useTotalText();
  const mayCheck = useCan('payments:check');
  const booked = types.reduce((n, type) => n + totals[type].booked, 0);
  // The cards load after the row, so the edge fade re-checks when they grow (T77).
  const scrollerRef = useScrollerRecheck<HTMLDivElement>();
  const itemClass =
    'h-auto min-h-11 shrink-0 justify-start gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-xs hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:ring-1 aria-pressed:ring-primary md:min-w-44 md:px-3';

  return (
    <Scroller
      ref={scrollerRef}
      orientation="horizontal"
      hideScrollbar
      className="-mx-4 px-4 md:mx-0 md:px-0"
    >
      <div className="flex w-max items-center">
        <ToggleGroup
          value={value ? [value] : []}
          onValueChange={(next) => {
            const picked = ORDER_FILTERS.find((f) => f === next[0]);
            onChange(picked);
          }}
          aria-label={ordersWords.typeCards.label}
          spacing={2}
          className="w-max py-0.5"
        >
          {types.map((type) => {
            const Icon = ORDER_TYPE_ICON[type];
            const t = totals[type];
            return (
              <ToggleGroupItem key={type} value={type} className={itemClass}>
                <IconTile
                  variant="solid"
                  size="sm"
                  aria-hidden="true"
                  className={TYPE_LOOK[type].soft}
                >
                  <Icon />
                </IconTile>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm leading-tight font-semibold">
                    {ordersWords.types[type]}
                    <span className="ml-1.5 text-muted-foreground tabular-nums sm:hidden">
                      {t.count}
                    </span>
                  </span>
                  <span className="hidden text-xs text-muted-foreground tabular-nums sm:block">
                    {[
                      ordersWords.typeCards.openCount(t.count),
                      totalText(t.total),
                      t.booked > 0 ? ordersWords.typeCards.booked(t.booked) : null,
                    ]
                      .filter((part) => part !== null)
                      .join(' · ')}
                  </span>
                </span>
              </ToggleGroupItem>
            );
          })}
          {toCheck > 0 ? (
            <ToggleGroupItem
              value="to_check"
              className={cn(
                itemClass,
                'border-warning/40 bg-warning-soft text-warning-soft-foreground hover:bg-warning-soft aria-pressed:border-warning aria-pressed:bg-warning-soft aria-pressed:ring-warning',
              )}
            >
              <IconTile
                variant="soft"
                size="sm"
                aria-hidden="true"
                className="hidden bg-warning/20 text-warning-text sm:inline-flex"
              >
                <ShieldAlertIcon />
              </IconTile>
              <ShieldAlertIcon aria-hidden="true" className="sm:hidden" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm leading-tight font-semibold">
                  <span className="tabular-nums">{ordersWords.typeCards.toCheck(toCheck)}</span>
                </span>
                <span className="hidden text-xs sm:block">
                  {mayCheck
                    ? ordersWords.typeCards.toCheckHint
                    : ordersWords.typeCards.toCheckHintTeam}
                </span>
              </span>
            </ToggleGroupItem>
          ) : null}
        </ToggleGroup>
        {booked > 0 ? (
          <Button
            type="button"
            variant="ghost"
            // Laptop cards already say "+N booked"; the phone's short cards don't, so the link sits there.
            className="ms-1 h-11 shrink-0 gap-1.5 self-center px-3 text-sm font-semibold text-primary sm:hidden"
            onClick={onShowBooked}
          >
            <CalendarClockIcon aria-hidden="true" />
            {ordersWords.typeCards.bookedLater(booked)}
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </Scroller>
  );
}

export interface TypePillsProps {
  types: readonly OrderType[];
  counts: Readonly<Record<OrderType, number>>;
  toCheck: number;
  value: OrderFilter | undefined;
  onChange: (value: OrderFilter | undefined) => void;
  // The List's first pill: every order it shows. Without it, tap a picked pill again to clear.
  all?: number | undefined;
}

const PILL =
  'h-11 shrink-0 justify-start gap-2 rounded-xl border border-border bg-card ps-2 pe-3.5 text-sm font-semibold shadow-xs hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft';

/**
 * The type filter in one short row (T193), for the List and the Calendar: icon, word and count. The Board
 * keeps its cards with the totals. Same Toggle Group, same colours.
 */
export function TypePills({ types, counts, toCheck, value, onChange, all }: TypePillsProps) {
  const scrollerRef = useScrollerRecheck<HTMLDivElement>();
  return (
    <Scroller
      ref={scrollerRef}
      orientation="horizontal"
      hideScrollbar
      className="-mx-4 px-4 md:mx-0 md:min-w-0 md:px-0"
    >
      <ToggleGroup
        value={[value ?? 'all']}
        onValueChange={(next) => onChange(ORDER_FILTERS.find((f) => f === next[0]))}
        aria-label={ordersWords.typeCards.label}
        spacing={2}
        className="w-max py-0.5"
      >
        {all === undefined ? null : (
          <ToggleGroupItem value="all" className={cn(PILL, 'ps-3.5 aria-pressed:text-primary')}>
            {ordersWords.list.all}
            <span className="font-bold tabular-nums">{all}</span>
          </ToggleGroupItem>
        )}
        {types.map((type) => {
          const Icon = ORDER_TYPE_ICON[type];
          return (
            <ToggleGroupItem key={type} value={type} className={PILL}>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 items-center justify-center rounded-lg',
                  TYPE_LOOK[type].soft,
                )}
              >
                <Icon className="size-4" />
              </span>
              {ordersWords.types[type]}
              <span className="text-muted-foreground tabular-nums">{counts[type]}</span>
            </ToggleGroupItem>
          );
        })}
        {toCheck > 0 || value === 'to_check' ? (
          <ToggleGroupItem
            value="to_check"
            className={cn(
              PILL,
              'border-warning/40 bg-warning-soft ps-3 text-warning-soft-foreground hover:bg-warning-soft aria-pressed:border-warning aria-pressed:bg-warning-soft',
            )}
          >
            <ShieldAlertIcon aria-hidden="true" className="size-4" />
            {ordersWords.panel.toCheck}
            <span className="font-bold tabular-nums">{toCheck}</span>
          </ToggleGroupItem>
        ) : null}
      </ToggleGroup>
    </Scroller>
  );
}
