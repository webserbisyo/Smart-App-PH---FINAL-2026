import { HomeIcon, ReceiptTextIcon, UsersIcon } from 'lucide-react';
import { settingsWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Switch } from '@smartapp/ui/components/switch';
import { cn } from 'cn';
import type { Look } from '@/app/appearance';
import { LookPicker } from '@/app/look-picker';

const LOOKS = ['light', 'dark', 'black'] as const satisfies readonly Look[];

const CHIPS = [
  { word: 'New', className: 'bg-stage-new-soft text-stage-new-text' },
  { word: 'Preparing', className: 'bg-stage-preparing-soft text-stage-preparing-text' },
  { word: 'Ready', className: 'bg-stage-ready-soft text-stage-ready-text' },
  { word: 'Out', className: 'bg-stage-out-soft text-stage-out-text' },
  { word: 'Done', className: 'bg-stage-done-soft text-stage-done-text' },
  { word: 'To check', className: 'bg-warning-soft text-warning-soft-foreground' },
  { word: 'Late', className: 'bg-destructive-soft text-destructive-soft-foreground' },
  { word: 'Member', className: 'bg-member-soft text-member-soft-foreground' },
] as const;

const NAV = [
  { word: 'Home', Icon: HomeIcon, open: true },
  { word: 'Orders', Icon: ReceiptTextIcon, open: false },
  { word: 'Members', Icon: UsersIcon, open: false },
] as const;

/** One small page wearing its own look, whatever the rest of the page wears. */
function LookSample({ look }: { look: Look }) {
  const name = settingsWords.account.appearance[look];
  return (
    <div
      data-appearance={look}
      className={cn(
        'min-w-0 overflow-hidden rounded-xl border border-border bg-background text-foreground',
        look === 'light' ? 'light' : 'dark',
      )}
    >
      <div className="flex gap-1 border-b border-sidebar-border bg-sidebar p-2 text-sm font-medium">
        {NAV.map(({ word, Icon, open }) => (
          <span
            key={word}
            className={cn(
              'flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5',
              open ? 'bg-primary-soft text-primary' : 'text-foreground',
            )}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{word}</span>
          </span>
        ))}
      </div>
      <div className="space-y-3 p-3">
        <div>
          <h3 className="text-base font-bold">{name}</h3>
          <p className="text-sm text-muted-foreground">Quiet words on the page</p>
        </div>
        <div className="space-y-3 rounded-xl border border-border bg-card p-3 elevation-sm">
          <p className="text-sm">
            Words on a card, <span className="font-medium text-primary">a link</span> and{' '}
            <span className="font-medium text-destructive">a warning</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CHIPS.map((chip) => (
              <span
                key={chip.word}
                className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', chip.className)}
              >
                {chip.word}
              </span>
            ))}
          </div>
          <Input aria-label={`${name} field`} placeholder="Type here" className="h-11" />
          <div className="flex flex-wrap items-center gap-2">
            <Button className="h-11">Save</Button>
            <Button variant="outline" className="h-11">
              Cancel
            </Button>
            <Switch defaultChecked aria-label={`${name} switch`} />
          </div>
          <div className="rounded-lg bg-muted p-2 text-sm text-muted-foreground">A quiet box</div>
        </div>
        <div className="rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground elevation-md">
          <p className="rounded-md px-2 py-1.5">Menu row</p>
          <p className="rounded-md bg-accent px-2 py-1.5 text-accent-foreground">
            Menu row, pointed at
          </p>
        </div>
      </div>
    </div>
  );
}

/** The three looks next to each other (T211), and the picker owners use. */
export function LookSamples() {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Three looks</h2>
        <p className="text-sm break-words text-muted-foreground">
          Library: shadcn Toggle Group · Path: apps/dashboard/src/app/look-picker.tsx,
          packages/ui/src/styles/tokens.css · Used in: Settings, Your shop, kit
        </p>
      </div>
      <LookPicker className="max-w-xl" />
      <div className="grid gap-4 lg:grid-cols-3">
        {LOOKS.map((look) => (
          <LookSample key={look} look={look} />
        ))}
      </div>
    </section>
  );
}
