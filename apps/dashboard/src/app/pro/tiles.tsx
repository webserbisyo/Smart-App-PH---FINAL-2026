import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';

export interface Tile<Id extends string> {
  id: Id;
  icon: LucideIcon;
  // The icon's colours: a soft fill and its text.
  tone: string;
  // The big number, already written ("₱42,350", "4 of 5").
  value: string;
  label: string;
  note?: string | undefined;
}

const COLUMNS: Readonly<Record<number, string>> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

/**
 * The row of number tiles Members uses (T194), for Sales, Team and Stock: a tinted icon, the number and its
 * word. Tap one to see only that. Cards on a laptop, one swipeable line on a phone.
 */
export function Tiles<Id extends string>({
  tiles,
  value,
  onChange,
  label,
}: {
  tiles: readonly Tile<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  label: string;
}) {
  const phone = useFormFactor() === 'phone';
  const scroller = useScrollerRecheck<HTMLDivElement>();
  React.useEffect(() => {
    scroller.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value, scroller]);
  const group = (
    <ToggleGroup
      value={[value]}
      onValueChange={(next) => {
        const pick = tiles.find((t) => t.id === next[0]);
        if (pick) onChange(pick.id);
      }}
      aria-label={label}
      spacing={2.5}
      className={phone ? 'w-max py-0.5' : cn('grid w-full', COLUMNS[tiles.length])}
    >
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <ToggleGroupItem
            key={t.id}
            value={t.id}
            className={cn(
              'h-18 min-w-0 justify-start gap-3 rounded-2xl border border-border bg-card px-3 text-left shadow-xs hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft',
              phone && 'min-w-38 shrink-0 pe-4',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl md:@max-2xl:hidden',
                t.tone,
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-semibold text-muted-foreground">
                {t.label}
              </span>
              <span className="truncate text-lg leading-tight font-extrabold tabular-nums xl:text-xl">
                {t.value}
              </span>
              {t.note ? (
                <span className="truncate text-xs font-normal text-muted-foreground">{t.note}</span>
              ) : null}
            </span>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
  // Side by side with another panel the tiles get narrow: the words stay, the icon goes.
  if (!phone) return <div className="@container">{group}</div>;
  return (
    <Scroller ref={scroller} orientation="horizontal" hideScrollbar className="-mx-4 px-4">
      {group}
    </Scroller>
  );
}
