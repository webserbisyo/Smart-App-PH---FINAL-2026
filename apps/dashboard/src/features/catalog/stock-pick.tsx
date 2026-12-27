import * as React from 'react';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from 'lucide-react';
import { startWords, type Category, type OwnerItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { CategoryMark } from '@/app/catalog/category-mark';
import { ItemPic } from '@/app/pro/photo';

const W = startWords.stock;

interface Group {
  category: Category;
  items: readonly OwnerItem[];
}

function groupsOf(items: readonly OwnerItem[], categories: readonly Category[]): readonly Group[] {
  return categories
    .map((category) => ({ category, items: items.filter((i) => i.categoryId === category.id) }))
    .filter((g) => g.items.length > 0);
}

/** Every item as a photo to tap, by category: a blue tick is what we count. */
export function ItemTiles({
  items,
  categories,
  picked,
  onChange,
}: {
  items: readonly OwnerItem[];
  categories: readonly Category[];
  picked: ReadonlySet<string>;
  onChange: (picked: ReadonlySet<string>) => void;
}) {
  return (
    <div className="@container flex flex-col gap-5">
      {groupsOf(items, categories).map((g) => {
        const ids = g.items.map((i) => i.id);
        const mine = ids.filter((id) => picked.has(id));
        const every = mine.length === ids.length;
        const rest = [...picked].filter((id) => !ids.includes(id));
        return (
          <section key={g.category.id} aria-labelledby={`pick-${g.category.id}`}>
            <div className="flex items-center gap-2 pb-2">
              <CategoryMark icon={g.category.icon ?? 'other'} size="md" />
              <h3 id={`pick-${g.category.id}`} className="flex-1 truncate font-bold">
                {g.category.name}
              </h3>
              <Button
                variant="ghost"
                className="h-11 px-3 font-semibold text-primary md:h-9"
                onClick={() => onChange(new Set(every ? rest : [...rest, ...ids]))}
              >
                {every ? 'None' : `All ${ids.length}`}
              </Button>
            </div>
            <ToggleGroup
              multiple
              value={mine}
              onValueChange={(next) => onChange(new Set([...rest, ...next]))}
              aria-labelledby={`pick-${g.category.id}`}
              spacing={2.5}
              className="grid w-full grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5"
            >
              {g.items.map((item) => (
                <ToggleGroupItem
                  key={item.id}
                  value={item.id}
                  className="group/tile relative h-auto w-full min-w-0 justify-start gap-3 rounded-2xl border border-border bg-card p-2.5 text-left whitespace-normal hover:bg-muted/50 aria-pressed:border-primary aria-pressed:bg-primary-soft"
                >
                  <span className="relative shrink-0">
                    <ItemPic
                      name={item.name}
                      photo={item.photos[0] ?? null}
                      width={128}
                      className="size-12"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 flex size-5.5 items-center justify-center rounded-sm border border-border-strong bg-card text-transparent shadow-sm group-aria-pressed/tile:border-primary group-aria-pressed/tile:bg-primary group-aria-pressed/tile:text-primary-foreground"
                    >
                      <CheckIcon className="size-3.5" strokeWidth={3} />
                    </span>
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-semibold">
                    {item.name}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The first count: pick the things that run out, then write how many there are now. An item left blank is
 * simply not counted yet, so nothing turns sold out by accident.
 */
export function StockStart({
  items,
  categories,
  onDone,
}: {
  items: readonly OwnerItem[];
  categories: readonly Category[];
  onDone: (counts: Readonly<Record<string, number>>) => void;
}) {
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [counts, setCounts] = React.useState<Readonly<Record<string, string>>>({});
  const [step, setStep] = React.useState<'pick' | 'count'>('pick');
  const list = React.useRef<HTMLUListElement>(null);
  const chosen = items.filter((i) => picked.has(i.id));
  const filled = chosen.filter((i) => (counts[i.id] ?? '') !== '');

  const save = () =>
    onDone(Object.fromEntries(filled.map((i) => [i.id, Number(counts[i.id] ?? 0)])));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl leading-tight font-extrabold">
          {step === 'pick' ? W.title : W.countTitle}
        </h2>
        <p className="text-muted-foreground">{step === 'pick' ? W.body : W.countBody}</p>
      </div>
      {step === 'pick' ? (
        <ItemTiles items={items} categories={categories} picked={picked} onChange={setPicked} />
      ) : (
        <ul ref={list} className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {chosen.map((item, i) => (
            <li key={item.id} className={staggerIn(i)}>
              <label
                htmlFor={`count-${item.id}`}
                className="flex items-center gap-3 rounded-2xl border bg-card p-2.5 focus-within:border-primary"
              >
                <ItemPic
                  name={item.name}
                  photo={item.photos[0] ?? null}
                  width={128}
                  className="size-12"
                />
                <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-semibold">
                  {item.name}
                </span>
                <Input
                  id={`count-${item.id}`}
                  inputMode="numeric"
                  enterKeyHint={i === chosen.length - 1 ? 'done' : 'next'}
                  autoComplete="off"
                  autoFocus={i === 0}
                  placeholder="0"
                  maxLength={4}
                  value={counts[item.id] ?? ''}
                  onChange={(e) => {
                    const text = e.target.value.replace(/\D/g, '');
                    setCounts((b) => ({ ...b, [item.id]: text }));
                  }}
                  onKeyDown={(e) => {
                    // Enter goes to the next box, like a list on paper; on the last one it saves.
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const boxes = [...(list.current?.querySelectorAll('input') ?? [])];
                    const next = boxes[boxes.indexOf(e.currentTarget) + 1];
                    if (next) next.focus();
                    else if (filled.length > 0) save();
                  }}
                  className="h-12 w-20 shrink-0 text-center text-xl font-extrabold tabular-nums"
                />
              </label>
            </li>
          ))}
        </ul>
      )}
      <div
        className={cn(
          'sticky bottom-24 z-10 mt-auto flex items-center gap-2 rounded-2xl border bg-card p-2.5 shadow-lg md:bottom-4',
        )}
      >
        {step === 'count' ? (
          <Button
            variant="ghost"
            className="h-11 gap-2 font-semibold"
            onClick={() => setStep('pick')}
          >
            <ArrowLeftIcon aria-hidden="true" />
            Back
          </Button>
        ) : (
          <p className="flex-1 px-2 text-sm font-semibold" aria-live="polite">
            {picked.size === 0 ? 'Tap the ones that run out' : `${picked.size} picked`}
          </p>
        )}
        {step === 'pick' ? (
          <Button
            className="h-11 gap-2 px-5 font-bold"
            disabled={picked.size === 0}
            onClick={() => setStep('count')}
          >
            Count them
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button
            className="ml-auto h-11 gap-2 px-5 font-bold"
            disabled={filled.length === 0}
            onClick={save}
          >
            <CheckIcon aria-hidden="true" />
            Save {filled.length} {filled.length === 1 ? 'count' : 'counts'}
          </Button>
        )}
      </div>
    </div>
  );
}
