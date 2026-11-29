import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { adminWords, monthName } from '@smartapp/core';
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

const config = {
  leads: { label: C.leads, color: 'var(--chart-2)' },
  signedUp: { label: C.signedUp, color: 'var(--chart-1)' },
  paying: { label: C.paying, color: 'var(--chart-3)' },
} satisfies ChartConfig;

const SERIES = ['leads', 'signedUp', 'paying'] as const;

export interface DailyChartProps {
  days: readonly { day: string; leads: number; signedUp: number; paying: number }[];
}

/**
 * Tracking B (T132): leads, sign-ups and first payments per day on shadcn Chart (line). A fixed top and
 * interval 0 keep Recharts from measuring labels (T110). Loaded lazily so Recharts stays out of the first load.
 */
export default function DailyChart({ days }: DailyChartProps) {
  const reduced = useReducedMotion();
  const data = days.map((d) => ({
    ...d,
    label: `${Number(d.day.slice(8))} ${monthName(`${d.day}T12:00:00+08:00`)}`,
  }));
  const most = data.reduce((m, d) => Math.max(m, d.leads, d.signedUp, d.paying), 0);
  const step = Math.max(1, Math.ceil(most / (VALUE_TICKS - 1)));
  const total = (key: (typeof SERIES)[number]) => data.reduce((sum, d) => sum + d[key], 0);
  return (
    <figure className="flex flex-col gap-1">
      <ChartContainer config={config} className="aspect-auto h-48 w-full md:h-56">
        <LineChart
          accessibilityLayer
          data={data}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            horizontalCoordinatesGenerator={GRID_ROWS}
            verticalCoordinatesGenerator={noColumns}
          />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={6} />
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
            <Line
              key={key}
              dataKey={key}
              type="monotone"
              stroke={`var(--color-${key})`}
              strokeWidth={2}
              dot={false}
              isAnimationActive={!reduced}
              animationDuration={350}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <figcaption className="sr-only">
        {T.dailySummary(total('leads'), total('signedUp'), total('paying'))}
      </figcaption>
    </figure>
  );
}
