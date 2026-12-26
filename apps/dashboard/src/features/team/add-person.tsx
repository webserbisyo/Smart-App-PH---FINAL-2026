import * as React from 'react';
import { CheckIcon, UserPlusIcon } from 'lucide-react';
import type { OwnerAvatar, ShopKind } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { OwnerAvatarView } from '@/app/owner-avatar';
import { roleLook, type StaffRole } from '@/app/pro/people';
import { usePro } from '@/app/pro/store';

const FACES: readonly OwnerAvatar[] = [
  { kind: 'face', style: 'bright', face: 9, theme: 'lilac' },
  { kind: 'face', style: 'bright', face: 7, theme: 'mint' },
  { kind: 'face', style: 'bright', face: 4, theme: 'sun' },
  { kind: 'face', style: 'bright', face: 11, theme: 'blush' },
  { kind: 'face', style: 'bright', face: 10, theme: 'sky' },
  { kind: 'face', style: 'soft', face: 1, theme: 'sand' },
];
const JOBS = ['cashier', 'kitchen', 'manager'] as const satisfies readonly StaffRole[];

/** Add a person: their name and face, the job as three cards that say what it does, and a PIN to hand over. */
export function AddPerson({
  open,
  onOpenChange,
  kind,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: ShopKind;
  onAdded: (id: string) => void;
}) {
  const hire = usePro((s) => s.hire);
  const [name, setName] = React.useState('');
  const [face, setFace] = React.useState(0);
  const [job, setJob] = React.useState<(typeof JOBS)[number]>('cashier');
  const [pin] = React.useState(() => String(1000 + Math.floor(Math.random() * 9000)));
  const first = name.trim().split(' ')[0] ?? '';
  const avatar = FACES[face] ?? { kind: 'initials', theme: 'sky' };

  const save = () => {
    const id = `new-${Date.now().toString(36)}`;
    hire({
      id,
      name: name.trim(),
      first,
      role: job,
      avatar,
      shift: null,
      where: 'Has not logged in yet',
      orders: 0,
      sales: 0,
      stamps: 0,
      minutes: 0,
      best: '',
    });
    notify({ title: `${first} can log in with PIN ${pin}`, tone: 'success' });
    setName('');
    onOpenChange(false);
    onAdded(id);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a person"
      description="They get their own PIN, so every order and peso has a name on it."
      scroll
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (first) save();
        }}
      >
        <div className="flex items-center gap-4">
          <OwnerAvatarView avatar={avatar} name={name || '?'} className="size-20" />
          <Field className="flex-1">
            <FieldLabel htmlFor="person-name">Name</FieldLabel>
            <Input
              id="person-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Ana Reyes"
              autoComplete="off"
              className="h-11 text-base"
            />
          </Field>
        </div>
        <ToggleGroup
          value={[String(face)]}
          onValueChange={(next) => {
            if (next[0]) setFace(Number(next[0]));
          }}
          aria-label="Face"
          spacing={2}
          className="w-full justify-between"
        >
          {FACES.map((f, i) => (
            <ToggleGroupItem
              key={i}
              value={String(i)}
              aria-label={`Face ${i + 1}`}
              className="size-12 rounded-full p-0.5 ring-offset-2 ring-offset-popover aria-pressed:bg-transparent aria-pressed:ring-2 aria-pressed:ring-primary"
            >
              <OwnerAvatarView avatar={f} name="?" className="size-11" />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Field>
          <FieldLabel>Job</FieldLabel>
          <ToggleGroup
            value={[job]}
            onValueChange={(next) => {
              const pick = JOBS.find((j) => j === next[0]);
              if (pick) setJob(pick);
            }}
            aria-label="Job"
            spacing={2}
            className="grid w-full grid-cols-1 gap-2"
          >
            {JOBS.map((j) => {
              const look = roleLook(j, kind);
              return (
                <ToggleGroupItem
                  key={j}
                  value={j}
                  className="group/job h-auto min-h-16 justify-start gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 text-left whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground group-aria-pressed/job:bg-primary group-aria-pressed/job:text-primary-foreground"
                  >
                    <look.icon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-base font-bold">{look.name}</span>
                    <span className="text-sm font-normal text-muted-foreground">
                      {look.line}. Opens on {look.opens}.
                    </span>
                  </span>
                  <CheckIcon
                    aria-hidden="true"
                    className={cn('size-5 text-primary', j !== job && 'invisible')}
                  />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-3.5">
          <span className="text-sm">
            <span className="block font-bold">First PIN</span>
            <span className="text-muted-foreground">They pick their own after the first login</span>
          </span>
          <span className="text-2xl font-extrabold tracking-widest tabular-nums">{pin}</span>
        </div>
        <ResponsiveDialogFooter>
          <Button type="submit" disabled={!first} className="h-12 w-full gap-2 text-base font-bold">
            <UserPlusIcon aria-hidden="true" />
            {first ? `Add ${first}` : 'Add this person'}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    </ResponsiveDialog>
  );
}
