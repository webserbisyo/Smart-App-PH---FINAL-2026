import * as React from 'react';
import { PlusIcon } from 'lucide-react';
import { settingsWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { cn } from 'cn';

const W = settingsWords.row;

/** A card of settings that reads as a list (T204): its name, then one row for each thing. */
export function RowsCard({
  title,
  line,
  action,
  children,
  className,
}: {
  title?: string | undefined;
  line?: string | undefined;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <Card className={cn('gap-0 overflow-hidden py-0', className)}>
      {title ? (
        <CardHead title={title} line={line} action={action} className="px-4 pt-4 pb-2" />
      ) : null}
      {children}
    </Card>
  );
}

/** The name of a card, one line under it and its button on the right. */
export function CardHead({
  title,
  line,
  action,
  className,
}: {
  title: string;
  line?: string | undefined;
  action?: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {line ? <p className="text-sm text-muted-foreground">{line}</p> : null}
      </div>
      {action}
    </div>
  );
}

export type RowTone = 'plain' | 'brand' | 'primary' | 'success';

const TILE: Record<RowTone, string> = {
  plain: 'bg-muted text-muted-foreground',
  // A brand mark sits on white in both themes, as the brands ask (T156).
  brand: 'bg-brand-chip ring-1 ring-brand-chip-edge',
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success-text',
};

/** The small square picture at the start of a row. */
export function RowTile({
  tone = 'plain',
  children,
}: {
  tone?: RowTone;
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5',
        TILE[tone],
      )}
    >
      {children}
    </span>
  );
}

/**
 * One thing that is set (T204): what it is, what it says now, and on the right a switch or Edit. What Edit
 * opens (`children`) stands under the row, so the page reads at a glance and still changes in one tap.
 */
export function SettingsRow({
  icon,
  tone,
  title,
  titleFor,
  line,
  action,
  wrapLine = true,
  children,
  className,
}: {
  icon?: React.ReactNode;
  tone?: RowTone | undefined;
  title: string;
  // The switch this row's words belong to: tapping them flips it.
  titleFor?: string | undefined;
  line?: React.ReactNode;
  action?: React.ReactNode;
  wrapLine?: boolean | undefined;
  children?: React.ReactNode;
  className?: string | undefined;
}) {
  const text = (
    <>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      {line ? (
        <span
          className={cn('text-sm text-muted-foreground', wrapLine ? 'break-words' : 'truncate')}
        >
          {line}
        </span>
      ) : null}
    </>
  );
  const box = 'flex min-w-0 flex-1 flex-col gap-0.5';
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-t border-border px-4 py-2.5 first:border-t-0',
        className,
      )}
    >
      <div className="flex min-h-11 items-center gap-3">
        {icon ? <RowTile tone={tone ?? 'plain'}>{icon}</RowTile> : null}
        {titleFor ? (
          <label htmlFor={titleFor} className={box}>
            {text}
          </label>
        ) : (
          <div className={box}>{text}</div>
        )}
        {action}
      </div>
      {children}
    </div>
  );
}

/** Edit on a row: a quiet word, "Done" while its fields are open. An empty one says Add. */
export function EditButton({
  name,
  open,
  empty = false,
  label,
  controls,
  disabled = false,
  onClick,
}: {
  // What it edits, for screen readers ("Edit Mobile number").
  name: string;
  open: boolean;
  empty?: boolean | undefined;
  // Another word than Edit ("Move pin").
  label?: string | undefined;
  controls: string;
  disabled?: boolean | undefined;
  onClick: () => void;
}) {
  const word = open ? W.done : empty ? W.add : (label ?? W.edit);
  const adding = empty && !open;
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        'h-11 shrink-0 gap-1.5 px-2.5 text-sm font-semibold text-primary hover:text-primary',
        adding && 'bg-primary-soft px-3.5 hover:bg-primary-soft/80',
      )}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      aria-label={W.aria(word, name)}
      disabled={disabled}
      onClick={onClick}
    >
      {adding ? <PlusIcon aria-hidden="true" /> : null}
      {word}
    </Button>
  );
}
