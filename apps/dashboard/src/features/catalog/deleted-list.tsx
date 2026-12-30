import { Trash2Icon, Undo2Icon } from 'lucide-react';
import {
  choiceWords,
  DELETED_KEEP_DAYS,
  formatManila,
  type DeletedSet,
  type OwnerItem,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ItemStack } from './item-stack.js';

const W = choiceWords.deleted;

/** What was deleted in the last 30 days, to put back with one tap (T245). Not here at all when nothing was. */
export function DeletedList({
  gone,
  items,
  busy,
  onPutBack,
}: {
  gone: readonly DeletedSet[];
  items: readonly OwnerItem[];
  busy: boolean;
  onPutBack: (deleted: DeletedSet) => void;
}) {
  if (gone.length === 0) return null;
  return (
    <section aria-labelledby="deleted-sets" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 id="deleted-sets" className="flex items-center gap-2 text-base font-bold">
          <Trash2Icon aria-hidden="true" className="size-5 text-muted-foreground" />
          {W.title}
        </h2>
        <p className="text-sm text-muted-foreground">{W.keptFor(DELETED_KEEP_DAYS)}</p>
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
        {gone.map((d) => {
          const on = items.filter((i) => d.itemIds.includes(i.id));
          return (
            <li key={d.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">{d.name}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {d.options.map((o) => o.name).join(', ')}
                </span>
                <span className="text-sm text-muted-foreground">
                  {W.until(formatManila(d.until, 'date'))}
                </span>
              </span>
              {on.length > 0 ? <ItemStack items={on} max={2} className="max-sm:hidden" /> : null}
              <Button
                variant="outline"
                className="h-11 gap-1.5 font-bold"
                aria-label={W.putBackOf(d.name)}
                disabled={busy}
                onClick={() => onPutBack(d)}
              >
                <Undo2Icon aria-hidden="true" />
                {W.putBack}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
