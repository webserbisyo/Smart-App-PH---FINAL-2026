import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { adminWords, formatPeso, formatPesoShort, monthName } from '@smartapp/core';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@smartapp/ui/components/chart';
import { evenRows, noColumns } from '@smartapp/ui/lib/chart-grid';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';

const T = adminWords.today;
const VALUE_TICKS = 4;
const GRID_ROWS = evenRows(VALUE_TICKS);

const config = {
  amount: { label: T.money, color: 'var(--chart-1)' },
} satisfies ChartConfig;

// The middle of a Manila month, so the month's name never slips across a time zone.
const monthOf = (month: string) => monthName(`${month}-15T12:00:00+08:00`);

export interface MoneyChartProps {
  months: readonly { month: string; amount: number }[];
}

/**
 * Super Admin Today A (T132): approved plan money per month, the last 6 months, on shadcn Chart (the ReUI
 * c-chart-1 look the Members progress chart uses). Loaded lazily so Recharts stays out of the first load.
 */
export default function MoneyChart({ months }: MoneyChartProps) {
  const reduced = useReducedMotion();
  const data = months.map((m) => ({ ...m, label: monthOf(m.month) }));
  const top = data.reduce((most, m) => Math.max(most, m.amount), 0);
  const step = Math.max(100_00, Math.ceil(top / (VALUE_TICKS - 1) / 100_00) * 100_00);
  return (
    <figure className="flex flex-col gap-1">
      <ChartContainer config={config} className="aspect-auto h-40 w-full md:h-44">
        <BarChart accessibilityLayer data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid
            vertical={false}
            horizontalCoordinatesGenerator={GRID_ROWS}
            verticalCoordinatesGenerator={noColumns}
          />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
          {/* interval 0 and a fixed top: no on-screen label measuring (T110). */}
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            interval={0}
            tickCount={VALUE_TICKS}
            domain={[0, step * (VALUE_TICKS - 1)]}
            tickFormatter={(value: number) => formatPesoShort(value)}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent hideIndicator formatter={(value) => formatPeso(Number(value))} />
            }
          />
          <Bar
            isAnimationActive={!reduced}
            animationDuration={350}
            dataKey="amount"
            fill="var(--color-amount)"
            radius={6}
          />
        </BarChart>
      </ChartContainer>
      <figcaption className="sr-only">
        {data.map((m) => T.moneySummary(m.label, formatPeso(m.amount))).join(', ')}
      </figcaption>
    </figure>
  );
}
