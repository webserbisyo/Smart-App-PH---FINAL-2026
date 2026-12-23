import * as React from 'react';
import { ArchiveIcon, BanIcon, EyeOffIcon } from 'lucide-react';
import { catalogWords, type Category, type ShopKind } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { CategoryMark } from '@/app/catalog/category-mark';
import type { CatalogFilter } from './tabs.js';

/** One category, or one state of the items (all, sold out, hidden, archived). */
export type MenuGroup = { filter: CatalogFilter } | { cat: string };

const PILL =
  'h-11 shrink-0 gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold shadow-xs hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary';
const CAT = 'cat:';

const STATES: readonly {
  id: Exclude<CatalogFilter, 'all'>;
  icon: typeof BanIcon;
  label: string;
}[] = [
  { id: 'sold_out', icon: BanIcon, label: catalogWords.filterSoldOut },
  { id: 'hidden', icon: EyeOffIcon, label: catalogWords.filterHidden },
  { id: 'archived', icon: ArchiveIcon, label: catalogWords.filterArchived },
];

/**
 * The Menu's groups in one row (T194): everything, each category with its count, then sold out, hidden and
 * archived when there are any. Phones swipe it; sold out comes right after All there, because that is what
 * an owner looks for on a phone.
 */
export function MenuPills({
  kind,
  categories,
  counts,
  states,
  value,
  phone,
  onChange,
}: {
  kind: ShopKind;
  categories: readonly Category[];
  counts: ReadonlyMap<string, number>;
  states: Readonly<Record<CatalogFilter, number>>;
  value: MenuGroup;
  phone: boolean;
  onChange: (value: MenuGroup) => void;
}) {
  const scrollerRef = useScrollerRecheck<HTMLDivElement>();
  const picked = 'cat' in value ? `${CAT}${value.cat}` : value.filter;
  React.useEffect(() => {
    scrollerRef.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [picked, scrollerRef]);

  const cats = categories
    .filter((c) => (counts.get(c.id) ?? 0) > 0)
    .map((c) => (
      <ToggleGroupItem key={c.id} value={`${CAT}${c.id}`} className={PILL}>
        <CategoryMark icon={c.icon} />
        {c.name}
        <span className="text-muted-foreground tabular-nums">{counts.get(c.id)}</span>
      </ToggleGroupItem>
    ));
  const stateOf = (list: typeof STATES) =>
    list
      .filter((s) => states[s.id] > 0 || picked === s.id)
      .map(({ id, icon: Icon, label }) => (
        <ToggleGroupItem key={id} value={id} className={PILL}>
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {label}
          <span className="text-muted-foreground tabular-nums">{states[id]}</span>
        </ToggleGroupItem>
      ));
  return (
    <Scroller
      ref={scrollerRef}
      orientation="horizontal"
      hideScrollbar
      className="-ml-4 min-w-0 flex-1 pr-2 pl-4 md:ml-0 md:px-0"
    >
      {/* The installed Toggle Group: one at a time, arrow keys move between them. */}
      <ToggleGroup
        value={[picked]}
        onValueChange={(next) => {
          const id = next[0] ?? 'all';
          if (id.startsWith(CAT)) onChange({ cat: id.slice(CAT.length) });
          else onChange({ filter: STATES.find((s) => s.id === id)?.id ?? 'all' });
        }}
        aria-label={catalogWords.groupsLabel(kind)}
        spacing={2}
        className="w-max py-0.5"
      >
        <ToggleGroupItem value="all" className={PILL}>
          {catalogWords.filterAll}
          <span className="tabular-nums">{states.all}</span>
        </ToggleGroupItem>
        {phone ? stateOf(STATES.slice(0, 1)) : null}
        {cats}
        {stateOf(phone ? STATES.slice(1) : STATES)}
      </ToggleGroup>
    </Scroller>
  );
}
