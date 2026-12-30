import * as React from 'react';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, LightbulbIcon } from 'lucide-react';
import { STOCK_MAX, stockWords, type Category, type OwnerItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, type AsyncStatus } from '@smartapp/ui/compositions/async-button';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { CategoryMark } from '@/app/catalog/category-mark';
import { ItemPic } from '@/app/item-pic';
import { holdLock } from '@/app/lock';
import { sizesOf, type SizeOf } from './stock-rows.js';

const W = stockWords.start;

/** How many of each size, as typed; a size that is not in it was left empty. */
export type Typed = Readonly<Record<string, string>>;

export interface FirstCount {
  variantId: string;
  shelf: number;
}

/** What was typed for these sizes: an empty box is a size to count later, never a zero. */
export function filledIn(sizes: readonly SizeOf[], typed: Typed): readonly FirstCount[] {
  return sizes.flatMap(({ variantId }) => {
    const text = typed[variantId] ?? '';
    return text === '' ? [] : [{ variantId, shelf: Number(text) }];
  });
}

interface Group {
  id: string;
  category: Category;
  items: readonly OwnerItem[];
}

function groupsOf(items: readonly OwnerItem[], categories: readonly Category[]): readonly Group[] {
  return categories
    .map((category) => ({
      id: category.id,
      category,
      items: items.filter((i) => i.categoryId === category.id),
    }))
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
  const base = React.useId();
  return (
    <div className="@container flex flex-col gap-5">
      {groupsOf(items, categories).map((g) => {
        const ids = g.items.map((i) => i.id);
        const mine = ids.filter((id) => picked.has(id));
        const every = mine.length === ids.length;
        const rest = [...picked].filter((id) => !ids.includes(id));
        const title = `${base}-${g.id}`;
        return (
          <section key={g.id} aria-labelledby={title}>
            <div className="flex items-center gap-2 pb-2">
              <CategoryMark icon={g.category.icon ?? 'other'} size="md" />
              <h3 id={title} className="flex-1 truncate font-bold">
                {g.category.name}
              </h3>
              <Button
                variant="ghost"
                className="h-11 px-3 font-semibold text-primary md:h-9"
                onClick={() => onChange(new Set(every ? rest : [...rest, ...ids]))}
              >
                {every ? W.none : W.all(ids.length)}
              </Button>
            </div>
            <ToggleGroup
              multiple
              value={mine}
              onValueChange={(next) => onChange(new Set([...rest, ...next]))}
              aria-labelledby={title}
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
                      className="absolute -top-1.5 -right-1.5 flex size-5.5 items-center justify-center rounded-sm border border-border-strong bg-card text-transparent group-aria-pressed/tile:border-primary group-aria-pressed/tile:bg-primary group-aria-pressed/tile:text-primary-foreground"
                    >
                      <CheckIcon className="size-3.5" />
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

/** One box for each size. Enter goes to the next one, like a list on paper; on the last one it saves. */
export function CountBoxes({
  sizes,
  typed,
  onChange,
  onSave,
  className,
}: {
  sizes: readonly SizeOf[];
  typed: Typed;
  onChange: (typed: Typed) => void;
  onSave: () => void;
  className?: string | undefined;
}) {
  const base = React.useId();
  const list = React.useRef<HTMLUListElement>(null);
  // Counting a shelf takes longer than a shared tablet waits for a tap.
  React.useEffect(() => holdLock(), []);
  return (
    <ul ref={list} className={cn('grid gap-2.5', className)}>
      {sizes.map((s, i) => (
        <li key={s.variantId} className={staggerIn(i)}>
          <label
            htmlFor={`${base}-${s.variantId}`}
            className="flex items-center gap-3 rounded-2xl border bg-card p-2.5 focus-within:border-primary"
          >
            <ItemPic name={s.name} photo={s.photo} width={128} className="size-12" />
            <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-semibold">
              {s.name}
            </span>
            <Input
              id={`${base}-${s.variantId}`}
              inputMode="numeric"
              enterKeyHint={i === sizes.length - 1 ? 'done' : 'next'}
              autoComplete="off"
              autoFocus={i === 0}
              placeholder="0"
              maxLength={String(STOCK_MAX).length}
              value={typed[s.variantId] ?? ''}
              onChange={(e) =>
                onChange({ ...typed, [s.variantId]: e.target.value.replace(/\D/g, '') })
              }
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const boxes = [...(list.current?.querySelectorAll('input') ?? [])];
                const next = boxes[boxes.indexOf(e.currentTarget) + 1];
                if (next) next.focus();
                else onSave();
              }}
              className="h-12 w-20 shrink-0 text-center text-xl font-extrabold tabular-nums"
            />
          </label>
        </li>
      ))}
    </ul>
  );
}

/**
 * The first count: pick the things that run out, then write how many there are now. An item left empty is
 * simply not counted yet, so nothing turns sold out by accident.
 */
export function StockStart({
  items,
  categories,
  status,
  onSave,
}: {
  items: readonly OwnerItem[];
  categories: readonly Category[];
  status: AsyncStatus;
  onSave: (counts: readonly FirstCount[]) => void;
}) {
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [typed, setTyped] = React.useState<Typed>({});
  const [step, setStep] = React.useState<'pick' | 'count'>('pick');
  const sizes = items.filter((i) => picked.has(i.id)).flatMap(sizesOf);
  const filled = filledIn(sizes, typed);
  const save = () => {
    if (filled.length > 0) onSave(filled);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl leading-tight font-extrabold">
          {step === 'pick' ? W.title : W.countTitle}
        </h2>
        <p className="text-muted-foreground">{step === 'pick' ? W.body : W.countBody}</p>
      </div>
      {step === 'pick' ? (
        <>
          <p className="flex items-start gap-2 rounded-xl bg-info-soft px-3 py-2.5 text-sm text-info-text">
            <LightbulbIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {W.tip}
          </p>
          <ItemTiles items={items} categories={categories} picked={picked} onChange={setPicked} />
        </>
      ) : (
        <CountBoxes
          sizes={sizes}
          typed={typed}
          onChange={setTyped}
          onSave={save}
          className="md:grid-cols-2 xl:grid-cols-3"
        />
      )}
      <div className="sticky bottom-24 z-10 mt-auto flex items-center gap-2 rounded-2xl border bg-card p-2.5 shadow-lg md:bottom-4">
        {step === 'count' ? (
          <Button
            variant="ghost"
            className="h-11 gap-2 font-semibold"
            onClick={() => setStep('pick')}
          >
            <ArrowLeftIcon aria-hidden="true" />
            {W.back}
          </Button>
        ) : (
          <p className="flex-1 px-2 text-sm font-semibold" aria-live="polite">
            {picked.size === 0 ? W.tap : W.picked(picked.size)}
          </p>
        )}
        {step === 'pick' ? (
          <Button
            className="h-11 gap-2 px-5 font-bold"
            disabled={picked.size === 0}
            onClick={() => setStep('count')}
          >
            {W.next}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <AsyncButton
            status={status}
            busyLabel={stockWords.fill.saving}
            doneLabel={W.saved(filled.length)}
            className="ml-auto h-11 gap-2 px-5 font-bold"
            disabled={filled.length === 0}
            onClick={save}
          >
            <CheckIcon aria-hidden="true" />
            {W.save(filled.length)}
          </AsyncButton>
        )}
      </div>
    </div>
  );
}
