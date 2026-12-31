import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { adminDeskWords, adminWords, monthName } from '@smartapp/core';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@smartapp/ui/components/chart';
import { evenRows, noColumns } from '@smartapp/ui/lib/chart-grid';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';

const T = adminWords.tracking;
const C = T.columns;
const VALUE_TICKS = 4;
const GRID_ROWS = evenRows(VALUE_TICKS);
const DAYS = 7;

const config = {
  leads: { label: C.leads, color: 'var(--chart-2)' },
  signedUp: { label: C.signedUp, color: 'var(--chart-1)' },
  paying: { label: C.paying, color: 'var(--chart-3)' },
} satisfies ChartConfig;

const SERIES = ['leads', 'signedUp', 'paying'] as const;

export interface WeeksChartProps {
  days: readonly { day: string; leads: number; signedUp: number; paying: number }[];
}

const dayNo = (day: string) => Number(day.slice(8));
const monthOf = (day: string) => monthName(`${day}T12:00:00+08:00`).slice(0, 3);

/** "9 to 15 Dec", or "30 Nov to 6 Dec" across two months. */
function weekLabel(from: string, to: string): string {
  const start =
    monthOf(from) === monthOf(to) ? `${dayNo(from)}` : `${dayNo(from)} ${monthOf(from)}`;
  return adminDeskWords.tracking.weekOf(start, `${dayNo(to)} ${monthOf(to)}`);
}

/**
 * Tracking (T253): the last four full weeks as three bars each. A shop owner's day has 0 to 3 of these, so
 * a line per day only shook; a week says if the ads bring more people or fewer. Loaded lazily (Recharts).
 */
export default function WeeksChart({ days }: WeeksChartProps) {
  const reduced = useReducedMotion();
  const last = days.slice(-DAYS * 4);
  const weeks = Array.from({ length: Math.ceil(last.length / DAYS) }, (_, i) => {
    const part = last.slice(i * DAYS, (i + 1) * DAYS);
    const sum = (key: (typeof SERIES)[number]) => part.reduce((n, d) => n + d[key], 0);
    return {
      label: weekLabel(part[0]?.day ?? '', part[part.length - 1]?.day ?? ''),
      leads: sum('leads'),
      signedUp: sum('signedUp'),
      paying: sum('paying'),
    };
  });
  const most = weeks.reduce((m, w) => Math.max(m, w.leads, w.signedUp, w.paying), 0);
  const step = Math.max(1, Math.ceil(most / (VALUE_TICKS - 1)));
  return (
    <figure className="flex flex-col gap-1">
      <ChartContainer config={config} className="aspect-auto h-56 w-full">
        <BarChart
          accessibilityLayer
          data={weeks}
          barGap={2}
          barCategoryGap="24%"
          margin={{ top: 8, right: 0, left: -16, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            horizontalCoordinatesGenerator={GRID_ROWS}
            verticalCoordinatesGenerator={noColumns}
          />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
          {/* interval 0 and a fixed top: no on-screen label measuring (T110). */}
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={40}
            interval={0}
            tickCount={VALUE_TICKS}
            domain={[0, step * (VALUE_TICKS - 1)]}
          />
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          {SERIES.map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={`var(--color-${key})`}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={!reduced}
              animationDuration={350}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <figcaption className="sr-only">
        {weeks
          .map(
            (w) =>
              `${w.label}: ${SERIES.map((k) => adminDeskWords.tracking.showAs(C[k], w[k])).join(', ')}`,
          )
          .join('. ')}
      </figcaption>
    </figure>
  );
}
