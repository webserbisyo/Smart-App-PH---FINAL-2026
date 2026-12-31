import { PlusIcon, XIcon } from 'lucide-react';
import { aiSetupWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { PesoInput } from '@/app/peso-input';

const I = aiSetupWords.item;

export interface PriceRow {
  name: string;
  priceDelta: number;
}

/** A name and an added price per line: the options of a size, and of an add-on group. */
export function PriceRows({
  rows,
  max,
  nameMax,
  onChange,
}: {
  rows: readonly PriceRow[];
  max: number;
  nameMax: number;
  onChange: (rows: PriceRow[]) => void;
}) {
  const set = (at: number, patch: Partial<PriceRow>) =>
    onChange(rows.map((r, i) => (i === at ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            aria-label={I.valueName}
            placeholder={I.valueName}
            maxLength={nameMax}
            value={row.name}
            className="h-11 min-w-0 flex-1 md:h-9"
            aria-invalid={row.name.trim() === '' || undefined}
            onChange={(e) => set(i, { name: e.target.value })}
          />
          <span className="flex w-28 shrink-0 items-center gap-1">
            <span className="text-muted-foreground" aria-hidden="true">
              +
            </span>
            <PesoInput
              aria-label={`${row.name} ${I.valuePrice}`}
              placeholder="0"
              value={row.priceDelta}
              onChange={(priceDelta) => set(i, { priceDelta })}
            />
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 text-muted-foreground md:size-9"
            disabled={rows.length === 1}
            aria-label={I.removeValue(row.name)}
            onClick={() => onChange(rows.filter((_, at) => at !== i))}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      ))}
      {rows.length < max ? (
        <Button
          variant="ghost"
          className="h-11 self-start text-primary md:h-9"
          onClick={() => onChange([...rows, { name: '', priceDelta: 0 }])}
        >
          <PlusIcon aria-hidden="true" />
          {I.addValue}
        </Button>
      ) : null}
    </div>
  );
}
