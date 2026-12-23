import * as React from 'react';
import { ChevronRightIcon, Trash2Icon } from 'lucide-react';
import {
  formatPeso,
  settingsWords,
  type DeliverySettings,
  type DistanceRow,
  type DistanceRowProblem,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { cn } from 'cn';
import { PesoInput } from '@/app/peso-input';
import { KmInput, kmText } from './km-input.js';

const W = settingsWords.delivery;

export type Zone = DeliverySettings['zones'][number];

export const rowName = (row: DistanceRow): string => W.range(kmText(row.fromKm), kmText(row.toKm));

export function rowProblem(
  row: DistanceRow,
  problem: DistanceRowProblem | undefined,
): string | null {
  if (problem) return W.rowProblems[problem];
  return row.etaText.trim() ? null : W.etaRequired;
}

export function zoneProblem(zone: Zone): string | null {
  if (!zone.name.trim()) return W.zoneNameRequired;
  return zone.etaText.trim() ? null : W.etaRequired;
}

export function Problem({ text, className }: { text: string | null; className?: string }) {
  return text ? (
    <p role="alert" className={cn('text-xs font-medium text-destructive-text', className)}>
      {text}
    </p>
  ) : null;
}

// ---------- the parts of one row, in a table where there is room and one under the other in a sheet ----------

interface CellProps {
  // In the table the column says what it is; the sheet writes it over the box.
  look: 'cell' | 'field';
  id: string;
  label: string;
  // The row's name, for screen readers in the table.
  row: string;
  className?: string | undefined;
  children: (name: { id: string; 'aria-label'?: string }) => React.ReactNode;
}

function Cell({ look, id, label, row, className, children }: CellProps) {
  if (look === 'cell')
    return (
      <div className={cn('min-w-0', className)}>
        {children({ id, 'aria-label': W.field(label, row) })}
      </div>
    );
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id })}
    </Field>
  );
}

export function DistanceCells({
  look,
  index,
  row,
  invalid,
  onChange,
}: {
  look: 'cell' | 'field';
  index: number;
  row: DistanceRow;
  invalid: boolean;
  onChange: (patch: Partial<DistanceRow>) => void;
}) {
  const name = rowName(row);
  const id = `${look}-row-${index}`;
  return (
    <>
      <Cell
        look={look}
        id={`${id}-to`}
        label={W.distance}
        row={W.row(index + 1)}
        className="col-span-4"
      >
        {({ id: input, 'aria-label': label }) => (
          <KmInput
            id={input}
            label={label ?? W.toKm}
            from={row.fromKm}
            value={row.toKm}
            invalid={invalid}
            onChange={(toKm) => onChange({ toKm })}
          />
        )}
      </Cell>
      <Cell look={look} id={`${id}-fee`} label={W.fee} row={name} className="col-span-2">
        {(input) => (
          <PesoInput
            {...input}
            className="md:h-11"
            value={row.fee}
            onChange={(fee) => onChange({ fee })}
          />
        )}
      </Cell>
      <Cell look={look} id={`${id}-eta`} label={W.eta} row={name} className="col-span-3">
        {(input) => (
          <Input
            {...input}
            className="h-11 bg-card"
            value={row.etaText}
            maxLength={40}
            aria-invalid={row.etaText.trim() ? undefined : true}
            onChange={(e) => onChange({ etaText: e.target.value })}
          />
        )}
      </Cell>
      <Cell look={look} id={`${id}-min`} label={W.minOrder} row={name} className="col-span-2">
        {(input) => (
          <PesoInput
            {...input}
            className="md:h-11"
            placeholder={W.none}
            value={row.minOrder}
            onChange={(minOrder) => onChange({ minOrder })}
          />
        )}
      </Cell>
    </>
  );
}

export function ZoneCells({
  look,
  zone,
  focus,
  onChange,
}: {
  look: 'cell' | 'field';
  zone: Zone;
  // A new area starts at its name.
  focus: boolean;
  onChange: (patch: Partial<Zone>) => void;
}) {
  const name = zone.name.trim() || W.newZone;
  const id = `${look}-${zone.id}`;
  return (
    <>
      <Cell look={look} id={`${id}-name`} label={W.zoneName} row={name} className="col-span-5">
        {(input) => (
          <Input
            {...input}
            autoFocus={focus}
            className="h-11 bg-card"
            value={zone.name}
            maxLength={60}
            // The sheet drops an area without a name when it closes, so there it is not a mistake.
            aria-invalid={look === 'cell' && !zone.name.trim() ? true : undefined}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        )}
      </Cell>
      <Cell look={look} id={`${id}-fee`} label={W.fee} row={name} className="col-span-2">
        {(input) => (
          <PesoInput
            {...input}
            className="md:h-11"
            value={zone.fee}
            onChange={(fee) => onChange({ fee })}
          />
        )}
      </Cell>
      <Cell look={look} id={`${id}-eta`} label={W.eta} row={name} className="col-span-4">
        {(input) => (
          <Input
            {...input}
            className="h-11 bg-card"
            value={zone.etaText}
            maxLength={40}
            aria-invalid={zone.etaText.trim() ? undefined : true}
            onChange={(e) => onChange({ etaText: e.target.value })}
          />
        )}
      </Cell>
    </>
  );
}

// ---------- the table ----------

const TABLE_ROW = 'grid grid-cols-12 items-center gap-2';

/** The names of the columns; the boxes say them again for screen readers. */
export function ColumnNames({ names }: { names: readonly { text: string; span: string }[] }) {
  return (
    <div
      aria-hidden="true"
      className={cn(TABLE_ROW, 'text-xs font-semibold text-muted-foreground')}
    >
      {names.map((n) => (
        <span key={n.text} className={cn('truncate px-1', n.span)}>
          {n.text}
        </span>
      ))}
    </div>
  );
}

export function TableRow({
  removeLabel,
  onRemove,
  problem,
  children,
}: {
  removeLabel: string;
  // Off for the last row left.
  onRemove: (() => void) | undefined;
  problem: string | null;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className={TABLE_ROW}>
        {children}
        {onRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="col-span-1 size-11 justify-self-end text-muted-foreground"
            aria-label={removeLabel}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        ) : null}
      </div>
      <Problem text={problem} className="px-1" />
    </li>
  );
}

// ---------- the short list ----------

/** One row where the table has no room: what it is, the time and the fee; a tap opens its sheet. */
export function ShortRow({
  title,
  line,
  fee,
  problem,
  onOpen,
}: {
  title: string;
  line: string;
  fee: number;
  problem: string | null;
  onOpen: () => void;
}) {
  return (
    <li className="border-t border-border">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold break-words text-foreground">{title}</span>
          {problem ? (
            <span role="alert" className="text-sm font-medium text-destructive-text">
              {problem}
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">{line}</span>
          )}
        </span>
        <span className="font-bold text-foreground tabular-nums">
          {fee === 0 ? W.pvFree : formatPeso(fee)}
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}
