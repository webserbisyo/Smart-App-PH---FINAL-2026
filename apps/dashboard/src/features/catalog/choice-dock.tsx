import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import { CopyIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { OwnerItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { ItemPic } from '@/app/pro/photo';
import { TryIt } from './try-it.js';
import type { ChoiceSet, ReadySet } from './sets.js';

/** One set up close: try it as a customer, see the items it is on, and change it. */
export function ChoiceDock({
  set,
  sample,
  putHint,
  onEdit,
  onCopy,
  onDelete,
}: {
  set: ChoiceSet;
  sample: OwnerItem | undefined;
  // How to put it on more items: add-ons do it in Edit, variants on the item itself.
  putHint: React.ReactNode;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollHint className="p-4">
        <div className="flex flex-col gap-5">
          <TryIt key={set.id} set={set} sample={sample} />
          <section aria-label="Items with this" className="flex flex-col gap-2.5">
            <h3 className="text-sm font-bold">
              {set.items.length === 0
                ? 'Not on any item yet'
                : `On ${set.items.length} ${set.items.length === 1 ? 'item' : 'items'}`}
            </h3>
            {set.items.length > 0 ? (
              <ul className="grid grid-cols-4 gap-2">
                {set.items.slice(0, 8).map((i) => (
                  <li key={i.id}>
                    <Link
                      to="/catalog"
                      search={{ item: i.id }}
                      className="flex flex-col items-center gap-1 rounded-xl p-1 text-center outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ItemPic
                        name={i.name}
                        photo={i.photos[0] ?? null}
                        width={128}
                        className="size-14 rounded-2xl"
                      />
                      <span className="line-clamp-2 w-full text-xs">{i.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            {putHint}
          </section>
        </div>
      </ScrollHint>
      <div className="flex shrink-0 gap-2 border-t p-4 max-md:pb-safe">
        <Button className="h-12 flex-1 gap-2 text-base font-bold" onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          Edit {set.name}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" className="size-12" aria-label={`More for ${set.name}`} />
            }
          >
            <MoreHorizontalIcon aria-hidden="true" className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem className="min-h-11 md:min-h-9" onClick={onCopy}>
              <CopyIcon className="size-4" />
              Make a copy
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 md:min-h-9"
              onClick={onDelete}
            >
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

/** A ready-made set before it is in the shop: the same preview, one button. */
export function ReadyDock({
  ready,
  set,
  sample,
  busy,
  onAdd,
}: {
  ready: ReadySet;
  set: ChoiceSet;
  sample: OwnerItem | undefined;
  busy: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollHint className="p-4">
        <div className="flex flex-col gap-4">
          <TryIt key={ready.key} set={set} sample={sample} />
          <p className="text-sm text-muted-foreground">
            Change the names and prices anytime after you add it.
          </p>
        </div>
      </ScrollHint>
      <div className="shrink-0 border-t p-4 max-md:pb-safe">
        <Button className="h-12 w-full gap-2 text-base font-bold" disabled={busy} onClick={onAdd}>
          <PlusIcon aria-hidden="true" />
          Add {ready.name}
        </Button>
      </div>
    </div>
  );
}
