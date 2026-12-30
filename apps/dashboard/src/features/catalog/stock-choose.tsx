import * as React from 'react';
import { ArrowRightIcon, CheckIcon } from 'lucide-react';
import { errorWords, stockWords, type Category, type OwnerItem } from '@smartapp/core';
import { errorCodeOf, useCountStock, useStopStock } from '@smartapp/data';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { CountBoxes, filledIn, ItemTiles, type Typed } from './stock-pick.js';
import { sizesOf, type SizeOf, type StockRow } from './stock-rows.js';

const W = stockWords.chooser;

/** Which items are counted, any time later: what is taken off stops, and what is new gets its first count. */
export function ChooseItems({
  open,
  onClose,
  items,
  categories,
  rows,
}: {
  open: boolean;
  onClose: () => void;
  items: readonly OwnerItem[];
  categories: readonly Category[];
  rows: readonly StockRow[];
}) {
  const stop = useStopStock();
  const saving = useAsyncAction();
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = React.useState<readonly SizeOf[] | null>(null);
  const [was, setWas] = React.useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setPicked(new Set(rows.map((r) => r.itemId)));
      setFresh(null);
    }
  }
  const counted = new Set(rows.map((r) => r.itemId));
  const added = items.filter((i) => picked.has(i.id) && !counted.has(i.id));
  const gone = rows.filter((r) => !picked.has(r.itemId));

  const save = async () => {
    if (gone.length > 0) {
      await stop.mutateAsync({ variantIds: gone.map((r) => r.variantId) });
      notify({ title: W.stopped(new Set(gone.map((r) => r.itemId)).size), tone: 'success' });
    }
    if (added.length > 0) setFresh(added.flatMap(sizesOf));
    else onClose();
  };

  if (fresh) return <CountSizes open={open} onClose={onClose} sizes={fresh} />;
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={W.title}
      scroll
    >
      <div className="flex flex-col gap-5">
        <ItemTiles items={items} categories={categories} picked={picked} onChange={setPicked} />
        <ResponsiveDialogFooter>
          <AsyncButton
            status={saving.status}
            busyLabel={stockWords.fill.saving}
            doneLabel={W.save}
            className="h-12 w-full gap-2 text-base font-bold"
            onClick={() =>
              void saving
                .run(save)
                .catch((err: unknown) =>
                  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                )
            }
          >
            {added.length > 0 ? null : <CheckIcon aria-hidden="true" />}
            {added.length > 0 ? W.next : W.save}
            {added.length > 0 ? <ArrowRightIcon aria-hidden="true" /> : null}
          </AsyncButton>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}

/** The first count of a few sizes, over the page. */
export function CountSizes({
  open,
  onClose,
  sizes,
}: {
  open: boolean;
  onClose: () => void;
  sizes: readonly SizeOf[];
}) {
  const count = useCountStock();
  const saving = useAsyncAction();
  const [typed, setTyped] = React.useState<Typed>({});
  const [was, setWas] = React.useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setTyped({});
  }
  const filled = filledIn(sizes, typed);
  const save = () => {
    if (filled.length === 0) return;
    void saving
      .run(() => count.mutateAsync({ lines: filled.map((f) => ({ ...f, seen: null })) }))
      .then(() => {
        notify({ title: stockWords.start.saved(filled.length), tone: 'success' });
        onClose();
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={stockWords.start.countTitle}
      description={stockWords.start.countBody}
      scroll
    >
      <div className="flex flex-col gap-5">
        <CountBoxes sizes={sizes} typed={typed} onChange={setTyped} onSave={save} />
        <ResponsiveDialogFooter>
          <AsyncButton
            status={saving.status}
            busyLabel={stockWords.fill.saving}
            doneLabel={stockWords.start.saved(filled.length)}
            className="h-12 w-full gap-2 text-base font-bold"
            disabled={filled.length === 0}
            onClick={save}
          >
            <CheckIcon aria-hidden="true" />
            {stockWords.start.save(filled.length)}
          </AsyncButton>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}
