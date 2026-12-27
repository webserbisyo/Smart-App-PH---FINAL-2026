import { PlusIcon, SparklesIcon, Trash2Icon, Undo2Icon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { ItemStack } from './item-stack.js';
import { KEEP_DAYS, type Deleted } from './deleted.js';
import type { ReadySet } from './sets.js';

const priceTail = (plus: number | null) => (plus ? ` +${formatPeso(plus)}` : '');

/** Sets we already made. Deleting one never loses it: it simply shows here again. */
export function ReadyList({
  ready,
  picked,
  title,
  busy,
  onPick,
  onAdd,
}: {
  ready: readonly ReadySet[];
  picked: string | null;
  title: string;
  busy: boolean;
  onPick: (key: string) => void;
  onAdd: (ready: ReadySet) => void;
}) {
  if (ready.length === 0) return null;
  return (
    <section aria-labelledby="ready-made" className="flex flex-col gap-2.5">
      <h2 id="ready-made" className="flex items-center gap-2 text-base font-bold">
        <SparklesIcon aria-hidden="true" className="size-5 text-highlight" />
        {title}
      </h2>
      <ul className="grid gap-2.5 md:grid-cols-2">
        {ready.map((r) => (
          <li
            key={r.key}
            className={cn(
              'flex items-stretch overflow-hidden rounded-2xl border border-dashed bg-card transition-colors',
              picked === r.key && 'border-solid border-primary bg-primary-soft',
            )}
          >
            <button
              type="button"
              aria-pressed={picked === r.key}
              onClick={() => onPick(r.key)}
              className="flex min-h-18 min-w-0 flex-1 items-center gap-3 p-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-xl',
                  r.tone,
                )}
              >
                <r.icon className="size-5.5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">{r.name}</span>
                <span className="line-clamp-2 text-sm text-muted-foreground">
                  {r.options.map((o) => `${o.name}${priceTail(o.plus)}`).join(', ')}
                </span>
              </span>
            </button>
            <Button
              variant="ghost"
              className="m-1.5 ml-0 h-auto w-11 self-stretch text-primary"
              aria-label={`Add ${r.name}`}
              disabled={busy}
              onClick={() => onAdd(r)}
            >
              <PlusIcon aria-hidden="true" className="size-5" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Deleted by mistake: it waits here with its options, prices and items, ready to go back. */
export function DeletedList({
  gone,
  busy,
  onPutBack,
}: {
  gone: readonly Deleted[];
  busy: boolean;
  onPutBack: (deleted: Deleted) => void;
}) {
  if (gone.length === 0) return null;
  return (
    <section aria-labelledby="deleted" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 id="deleted" className="flex items-center gap-2 text-base font-bold">
          <Trash2Icon aria-hidden="true" className="size-5 text-muted-foreground" />
          Recently deleted
        </h2>
        <p className="text-sm text-muted-foreground">Kept for {KEEP_DAYS} days</p>
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
        {gone.map((d) => (
          <li key={d.set.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">{d.set.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                {d.set.options.map((o) => o.name).join(', ')}
              </span>
            </span>
            {d.set.items.length > 0 ? (
              <ItemStack items={d.set.items} max={2} className="max-sm:hidden" />
            ) : null}
            <Button
              variant="outline"
              className="h-11 gap-1.5 font-bold"
              disabled={busy}
              onClick={() => onPutBack(d)}
            >
              <Undo2Icon aria-hidden="true" />
              Put back
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
