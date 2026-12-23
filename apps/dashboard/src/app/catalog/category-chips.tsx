import * as React from 'react';
import { LayoutGridIcon } from 'lucide-react';
import type { Category } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { CategoryMark } from './category-mark.js';
import { ALL_CATEGORIES } from './picker-items.js';

const SOLID =
  'h-11 gap-1.5 rounded-full border border-input bg-transparent pr-4 text-sm font-medium hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground md:h-9';

export interface CategoryChipsProps {
  label: string;
  allLabel: string;
  // How many items All holds; left out, no chip shows a count.
  total?: number | undefined;
  categories: readonly { category: Category; count?: number | undefined }[];
  // A category's id, or ALL_CATEGORIES.
  value: string;
  onChange: (value: string) => void;
  // New order's chips are round and fill with the brand colour; pickers use the dashboard's outlined ones.
  look?: 'solid' | 'outline' | undefined;
  className?: string | undefined;
}

/**
 * All, then every category with its own icon, in one row that swipes (T113, T200). New order and the item
 * picker share it.
 */
export function CategoryChips({
  label,
  allLabel,
  total,
  categories,
  value,
  onChange,
  look = 'outline',
  className,
}: CategoryChipsProps) {
  const scrollerRef = useScrollerRecheck<HTMLDivElement>();
  React.useEffect(() => {
    scrollerRef.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value, scrollerRef]);
  const chip = look === 'solid' ? SOLID : CHOICE_CHIP;
  return (
    <Scroller
      ref={scrollerRef}
      orientation="horizontal"
      hideScrollbar
      className={cn('-mx-1 min-w-0 px-1', className)}
    >
      <ToggleGroup
        value={[value]}
        onValueChange={(next) => {
          const picked = next[0];
          if (picked) onChange(picked);
        }}
        aria-label={label}
        spacing={2}
        className="flex w-max"
      >
        <ToggleGroupItem value={ALL_CATEGORIES} className={cn(chip, 'pl-3')}>
          {look === 'solid' ? <LayoutGridIcon aria-hidden="true" /> : null}
          {allLabel}
          {total === undefined ? null : <Count n={total} />}
        </ToggleGroupItem>
        {categories.map(({ category, count }) => (
          <ToggleGroupItem
            key={category.id}
            value={category.id}
            className={cn(chip, look === 'solid' ? 'pl-2' : 'pl-2.5')}
          >
            <CategoryMark icon={category.icon} />
            {category.name}
            {count === undefined ? null : <Count n={count} />}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Scroller>
  );
}

function Count({ n }: { n: number }) {
  return <span className="font-medium tabular-nums opacity-70">{n}</span>;
}
