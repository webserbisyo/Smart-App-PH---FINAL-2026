import * as React from 'react';
import { SearchIcon } from 'lucide-react';
import type { OwnerItem } from '@smartapp/core';
import { useOwnerItems, useSetSoldOut } from '@smartapp/data';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { isItemSoldOut } from '@/app/catalog/sold-out';
import { ItemPic } from '@/app/pro/photo';
import { usePro } from '@/app/pro/store';

/** The whole menu as photos: tap what ran out, tap again when it is back. Customers see it at once. */
export function SoldOutSheet({
  open,
  onOpenChange,
  who,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  who: string;
}) {
  const items = useOwnerItems().data ?? [];
  const setSoldOut = useSetSoldOut();
  const addLog = usePro((s) => s.addLog);
  const [q, setQ] = React.useState('');
  const list = items
    .filter((i) => i.status === 'active' && i.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(isItemSoldOut(b)) - Number(isItemSoldOut(a)));
  const toggle = (item: OwnerItem) => {
    const out = isItemSoldOut(item);
    for (const v of item.variants)
      setSoldOut.mutate({ variantId: v.id, availability: out ? 'available' : 'sold_out' });
    if (!out)
      addLog({
        who,
        kind: 'sold_out',
        text: `marked ${item.name} sold out`,
        detail: null,
        amount: null,
        photo: item.photos[0] ?? null,
        look: false,
      });
    notify({
      title: out ? `${item.name} is back` : `${item.name} is sold out`,
      tone: out ? 'success' : 'info',
    });
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="What ran out?"
      description="Customers see it right away."
      scroll
    >
      <div className="flex flex-col gap-4">
        <InputGroup className="h-11">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find an item"
            aria-label="Find an item"
            className="text-base"
          />
        </InputGroup>
        <ul className="grid grid-cols-3 gap-3">
          {list.map((item) => {
            const out = isItemSoldOut(item);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={out}
                  onClick={() => toggle(item)}
                  className="flex w-full flex-col gap-1.5 rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="relative block w-full">
                    <ItemPic
                      name={item.name}
                      photo={item.photos[0] ?? null}
                      className={cn('aspect-square h-auto w-full', out && 'opacity-40 grayscale')}
                    />
                    {out ? (
                      <span className="absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-full bg-foreground py-1 text-center text-xs font-bold text-background">
                        Sold out
                      </span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2 text-sm font-semibold">{item.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </ResponsiveDialog>
  );
}
