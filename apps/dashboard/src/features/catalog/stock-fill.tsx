import * as React from 'react';
import {
  CheckIcon,
  HourglassIcon,
  MinusIcon,
  PackageOpenIcon,
  PlusIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { errorWords, STOCK_MAX, stockWords } from '@smartapp/core';
import { errorCodeOf, useAddStock, useCountStock } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ChoiceChips } from '@/app/choice-chips';
import { ItemPic } from '@/app/item-pic';
import { holdLock } from '@/app/lock';
import { Notice } from '@/app/notice';
import type { StockRow } from './stock-rows.js';

const W = stockWords.fill;
const QUICK = [10, 20, 50] as const;
type Mode = 'add' | 'fix';

/** Add what came in, or fix the count: one number, big buttons. */
export function FillSheet({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  // Stays on the page while the sheet slides away.
  const [last, setLast] = React.useState(row);
  if (row && row !== last) setLast(row);
  const shown = row ?? last;
  if (!shown) return null;
  return (
    <ResponsiveDialog
      open={row !== null}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={shown.name}
      scroll
    >
      {/* Another size starts again; new numbers for the same one do not. */}
      <Fill key={shown.variantId} row={shown} onClose={onClose} />
    </ResponsiveDialog>
  );
}

function Fill({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const add = useAddStock();
  const count = useCountStock();
  const saving = useAsyncAction();
  const [mode, setMode] = React.useState<Mode>('add');
  const [text, setText] = React.useState(String(row.buy));
  // The number on the shelf when they started counting: sold since then means count again.
  const [seen, setSeen] = React.useState(row.size.shelf);
  const [changed, setChanged] = React.useState<'no' | 'just now' | 'shown'>('no');
  React.useEffect(() => holdLock(), []);

  const { left, shelf } = row.size;
  const held = shelf - left;
  const qty = Number(text);
  // Sold below empty: what came is all there.
  const after = mode === 'add' ? left + qty + Math.max(0, -shelf) : qty - held;
  const set = (n: number) => setText(String(Math.min(STOCK_MAX, Math.max(0, n))));
  const ready = text !== '' && (mode === 'fix' || qty > 0);

  const save = () => {
    if (!ready) return;
    const { variantId, name } = row;
    void saving
      .run(() =>
        mode === 'add'
          ? add.mutateAsync({ variantId, qty })
          : count.mutateAsync({ lines: [{ variantId, shelf: qty, seen }] }),
      )
      .then((book) => {
        const now = book.sizes.find((s) => s.variantId === variantId)?.left ?? after;
        notify({ title: W.saved(name, now), tone: 'success' });
        onClose();
      })
      .catch((err: unknown) => {
        const code = errorCodeOf(err);
        if (code === 'count_changed') setChanged('just now');
        else notify({ title: errorWords(code), tone: 'error' });
      });
  };
  // The new number is in: they count against that one now, and a sale after it is refused again.
  if (changed === 'just now' && shelf !== seen) {
    setSeen(shelf);
    setChanged('shown');
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <ItemPic name={row.name} photo={row.photo} className="size-20 rounded-2xl" />
        <div>
          <p className="text-sm text-muted-foreground">{W.now}</p>
          <p className="text-3xl font-extrabold tabular-nums" aria-live="polite">
            {left}
            {ready ? (
              <>
                <span aria-hidden="true" className="px-2 text-muted-foreground">
                  →
                </span>
                <span className="text-primary">{after}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
      {changed === 'no' ? null : (
        <Notice tone="warning" icon={<RefreshCwIcon />}>
          {W.changed}
        </Notice>
      )}
      <ChoiceChips
        label={W.doing}
        look="segments"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setText(String(m === 'add' ? row.buy : Math.max(0, shelf)));
          setSeen(shelf);
          setChanged('no');
        }}
        choices={[
          {
            value: 'add',
            label: (
              <>
                <PackageOpenIcon aria-hidden="true" />
                {W.came}
              </>
            ),
          },
          {
            value: 'fix',
            label: (
              <>
                <RefreshCwIcon aria-hidden="true" />
                {W.counted}
              </>
            ),
          },
        ]}
      />
      <div className="flex items-center justify-center gap-4">
        <Button
          variant="outline"
          className="size-16 rounded-2xl"
          aria-label={W.less}
          disabled={qty <= 0}
          onClick={() => set(qty - 1)}
        >
          <MinusIcon aria-hidden="true" className="size-6" />
        </Button>
        <Input
          aria-label={W.how(mode)}
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={String(STOCK_MAX).length}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            save();
          }}
          className="h-16 w-36 rounded-2xl text-center text-4xl font-extrabold tabular-nums md:text-4xl"
        />
        <Button
          variant="outline"
          className="size-16 rounded-2xl"
          aria-label={W.more}
          onClick={() => set(qty + 1)}
        >
          <PlusIcon aria-hidden="true" className="size-6" />
        </Button>
      </div>
      <ToggleGroup
        value={[]}
        onValueChange={(v) => set(qty + Number(v[0] ?? 0))}
        aria-label={W.quick}
        spacing={2}
        className="grid w-full grid-cols-3"
      >
        {QUICK.map((q) => (
          <ToggleGroupItem
            key={q}
            value={String(q)}
            className="h-12 rounded-xl border border-border bg-card font-bold hover:bg-muted/60"
          >
            +{q}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <HourglassIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {mode === 'fix' && held > 0 ? W.countNote(held) : W.note}
      </p>
      <ResponsiveDialogFooter>
        <AsyncButton
          status={saving.status}
          busyLabel={W.saving}
          doneLabel={W.saved(row.name, after)}
          disabled={!ready}
          className="h-12 w-full gap-2 text-base font-bold tabular-nums"
          onClick={save}
        >
          <CheckIcon aria-hidden="true" />
          {W.save(after)}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </div>
  );
}
