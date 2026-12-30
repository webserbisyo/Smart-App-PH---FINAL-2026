import { formatPesoShort, homeWords, salesWords, type SalesData } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { dayShort, dayText, slotKey, slotText } from './numbers.js';
import { SellerFace, type SellerRow } from './team-look.js';

const W = salesWords.team;
// The last two weeks are what fits and what a talk with the team is about.
const SLOTS_MAX = 14;

/** The same sales by person and day (or hour): who was at the counter, and how strong each one was. */
export function TeamGrid({ rows, data }: { rows: readonly SellerRow[]; data: SalesData }) {
  const skip = Math.max(0, data.slots.length - SLOTS_MAX);
  const slots = data.slots.slice(skip);
  if (slots.length < 2) return null;
  const lines = rows.map((r) => ({ ...r, cells: r.seller.perSlot.slice(skip) }));
  const most = Math.max(1, ...lines.flatMap((l) => l.cells));
  const byDay = data.step === 'day';
  return (
    <section aria-labelledby="grid-title" className={cn(CARD, 'rounded-2xl')}>
      <div className="flex flex-col">
        <h2 id="grid-title" className="text-base font-bold">
          {byDay ? W.dayByDay : W.hourByHour}
        </h2>
        <p className="text-xs text-muted-foreground">{W.dayLine}</p>
      </div>
      {/* relative: the words only a screen reader hears stay inside, or a phone scrolls sideways. */}
      <Scroller orientation="horizontal" hideScrollbar className="relative">
        <table className="w-full min-w-max border-separate border-spacing-1">
          <thead>
            <tr>
              <td />
              {slots.map((s) => (
                <th
                  key={slotKey(s)}
                  scope="col"
                  className="w-14 text-center text-xs font-semibold text-muted-foreground"
                >
                  <span aria-hidden="true">
                    {s.hour === null ? dayShort(s.date) : homeWords.hours.hourShort(s.hour)}
                  </span>
                  <span className="sr-only">{s.hour === null ? dayText(s.date) : slotText(s)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ key, seller, name, cells }) => (
              <tr key={key}>
                <th scope="row" className="w-28 pr-1 text-left">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <SellerFace seller={seller} size="sm" />
                    <span className="max-w-20 truncate">{name}</span>
                  </span>
                </th>
                {cells.map((n, i) => (
                  <td
                    key={i}
                    className={cn(
                      'relative h-11 w-14 overflow-hidden rounded-lg bg-muted/60 text-center text-xs tabular-nums',
                      n === 0 ? 'text-muted-foreground' : 'font-bold',
                    )}
                  >
                    {n > 0 ? (
                      <span
                        aria-hidden="true"
                        style={cssVars({ '--strong': `${0.12 + (n / most) * 0.48}` })}
                        className="absolute inset-0 bg-chart-1 opacity-(--strong)"
                      />
                    ) : null}
                    <span className="relative">{n > 0 ? formatPesoShort(n) : '–'}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    </section>
  );
}
