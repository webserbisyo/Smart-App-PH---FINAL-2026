import * as React from 'react';
import {
  catalogWords,
  ICON_KEYS,
  IconKeyEnum,
  iconPath,
  searchIcons,
  type CategoryIconStyle,
  type IconKey,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { env } from '../env.js';
import { SearchField } from '../search-field.js';

const SUGGESTED_COUNT = 12;
const SEARCH_LIMIT = 36;

/** One of our 200 icons, with a search and the likely ones first: a category's, or an item's while it has no photo. */
export function IconGrid({
  selected,
  iconStyle: style,
  suggestions,
  onPick,
}: {
  selected: IconKey | null;
  iconStyle: CategoryIconStyle;
  suggestions: readonly IconKey[];
  onPick: (key: IconKey) => void;
}) {
  const [query, setQuery] = React.useState('');
  const [showAll, setShowAll] = React.useState(false);
  const trimmed = query.trim();

  const keys = React.useMemo((): readonly IconKey[] => {
    if (trimmed) return searchIcons(trimmed).slice(0, SEARCH_LIMIT);
    if (showAll) return ICON_KEYS;
    // The picked icon stays in view even when it is not one of the suggestions.
    const first =
      selected && selected !== 'other' && !suggestions.includes(selected) ? [selected] : [];
    return [...first, ...suggestions].slice(0, SUGGESTED_COUNT);
  }, [trimmed, showAll, selected, suggestions]);

  const origin = env.VITE_STOREFRONT_URL.replace(/\/+$/, '');

  return (
    <div className="space-y-2.5">
      <SearchField
        value={query}
        onChange={setQuery}
        ariaLabel={catalogWords.iconSearchPlaceholder}
        placeholder={catalogWords.iconSearchPlaceholder}
        clearLabel={catalogWords.clearSearch}
      />

      {keys.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {catalogWords.iconNoMatch}
        </p>
      ) : (
        // The installed Toggle Group: one pick, arrow keys move between icons (decision T43).
        <ToggleGroup
          value={selected ? [selected] : []}
          onValueChange={(value) => {
            const next = IconKeyEnum.safeParse(value[0]);
            if (next.success) onPick(next.data);
          }}
          aria-label={catalogWords.categoryIconLabel}
          spacing={0}
          className={cn(
            'grid w-full grid-cols-6 gap-1.5 sm:grid-cols-8',
            (showAll || trimmed) &&
              'max-h-64 overflow-y-auto rounded-xl border border-border/60 bg-muted/20 p-1.5',
          )}
        >
          {keys.map((key) => (
            <ToggleGroupItem
              key={key}
              value={key}
              aria-label={catalogWords.selectIconAria(key.replaceAll('_', ' '))}
              title={key.replaceAll('_', ' ')}
              className="aspect-square h-auto min-h-11 rounded-xl border border-border/50 bg-card p-1.5 hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:ring-2 aria-pressed:ring-primary/30"
            >
              <img
                src={`${origin}${iconPath({ kind: 'fluent', key, style }, style)}`}
                alt=""
                className="size-7 object-contain"
                loading="lazy"
              />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {!trimmed ? (
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full text-primary md:h-9"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? catalogWords.iconShowFewer : catalogWords.iconShowAll}
        </Button>
      ) : null}
    </div>
  );
}
