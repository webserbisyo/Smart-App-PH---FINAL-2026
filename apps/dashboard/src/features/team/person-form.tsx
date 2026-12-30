import * as React from 'react';
import { CheckIcon, SmilePlusIcon } from 'lucide-react';
import {
  actionWords,
  callName,
  errorWords,
  jobText,
  STAFF_JOBS,
  StaffAvatarSchema,
  teamWords,
  type PersonInput,
  type StaffAvatar,
  type StaffJob,
  type TeamPerson,
} from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { FacePicker } from '@smartapp/ui/compositions/face-picker';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { OwnerAvatarView } from '@/app/owner-avatar';
import { useShop } from '@/app/shop';
import { JOB_ICONS } from '@/app/team/job-look';

const W = teamWords;
const NAME_MAX = 60;

const FACES: readonly StaffAvatar[] = [
  { kind: 'face', style: 'bright', face: 9, theme: 'lilac' },
  { kind: 'face', style: 'bright', face: 7, theme: 'mint' },
  { kind: 'face', style: 'bright', face: 4, theme: 'sun' },
  { kind: 'face', style: 'bright', face: 11, theme: 'blush' },
  { kind: 'face', style: 'bright', face: 10, theme: 'sky' },
  { kind: 'face', style: 'soft', face: 1, theme: 'sand' },
];
const FIRST_FACE: StaffAvatar = { kind: 'initials', theme: 'sky' };
const same = (a: StaffAvatar, b: StaffAvatar) => JSON.stringify(a) === JSON.stringify(b);

/** Add or edit a person: their face and name, then the job as cards that say what it opens. */
export function PersonForm({
  person,
  people,
  onSave,
}: {
  // Null adds someone new.
  person: TeamPerson | null;
  people: readonly TeamPerson[];
  onSave: (input: PersonInput) => Promise<unknown>;
}) {
  const id = React.useId();
  const { kind } = useShop();
  const [name, setName] = React.useState(person?.name ?? '');
  const [avatar, setAvatar] = React.useState<StaffAvatar>(() => {
    if (!person) {
      // The first ready-made face nobody has yet.
      const taken = people.flatMap((p) => (p.avatar ? [JSON.stringify(p.avatar)] : []));
      return FACES.find((f) => !taken.includes(JSON.stringify(f))) ?? FACES[0] ?? FIRST_FACE;
    }
    const own = StaffAvatarSchema.safeParse(person.avatar);
    return own.success ? own.data : FIRST_FACE;
  });
  const [job, setJob] = React.useState<StaffJob>(
    () => STAFF_JOBS.find((j) => j === person?.role) ?? 'cashier',
  );
  const [more, setMore] = React.useState(false);
  const [problem, setProblem] = React.useState<{ code: string; text: string } | null>(null);
  const save = useAsyncAction();
  const clean = name.trim().replace(/\s+/g, ' ');
  const first = clean ? callName(clean, []) : '';
  const nameProblem = problem?.code === 'person_name_taken' ? problem.text : null;
  // Someone with a face that is not in the short row keeps it there.
  const faces = FACES.some((f) => same(f, avatar)) ? FACES : [avatar, ...FACES.slice(0, -1)];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!clean || save.busy) return;
    setProblem(null);
    try {
      await save.run(() => onSave({ name: clean, role: job, avatar }));
    } catch (error) {
      const code = errorCodeOf(error);
      setProblem({ code, text: errorWords(code) });
    }
  };

  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => void submit(event)}>
      <div className="flex items-center gap-4">
        <OwnerAvatarView avatar={avatar} name={clean || '?'} className="size-20 shrink-0" />
        <Field className="min-w-0 flex-1" data-invalid={nameProblem ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>{W.name}</FieldLabel>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={NAME_MAX}
            onChange={(event) => setName(event.target.value)}
            placeholder={W.namePlaceholder}
            autoComplete="off"
            aria-invalid={nameProblem ? true : undefined}
            aria-describedby={nameProblem ? `${id}-problem` : undefined}
            className="h-11 text-base"
          />
          {nameProblem ? <FieldError id={`${id}-problem`}>{nameProblem}</FieldError> : null}
        </Field>
      </div>
      {more ? (
        <FacePicker
          value={avatar}
          name={clean || '?'}
          startStyle="bright"
          customise={false}
          onChange={(next) => {
            const picked = StaffAvatarSchema.safeParse(next);
            if (picked.success) setAvatar(picked.data);
          }}
        />
      ) : (
        <div className="flex flex-col gap-1">
          <ToggleGroup
            value={[JSON.stringify(avatar)]}
            onValueChange={(next) => {
              const pick = faces.find((f) => JSON.stringify(f) === next[0]);
              if (pick) setAvatar(pick);
            }}
            aria-label={W.face}
            spacing={2}
            className="w-full justify-between"
          >
            {faces.map((f, i) => (
              <ToggleGroupItem
                key={JSON.stringify(f)}
                value={JSON.stringify(f)}
                aria-label={W.faceN(i + 1)}
                className="size-12 rounded-full p-0.5 ring-offset-2 ring-offset-popover aria-pressed:bg-transparent aria-pressed:ring-2 aria-pressed:ring-primary"
              >
                <OwnerAvatarView avatar={f} name={clean || '?'} className="size-11" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            type="button"
            variant="ghost"
            className="h-11 self-start px-2 font-semibold text-primary"
            onClick={() => setMore(true)}
          >
            <SmilePlusIcon aria-hidden="true" />
            {W.moreFaces}
          </Button>
        </div>
      )}
      <Field>
        <FieldLabel>{W.job}</FieldLabel>
        <ToggleGroup
          value={[job]}
          onValueChange={(next) => {
            const pick = STAFF_JOBS.find((j) => j === next[0]);
            if (pick) setJob(pick);
          }}
          aria-label={W.job}
          spacing={2}
          className="grid w-full grid-cols-1 gap-2"
        >
          {STAFF_JOBS.map((j) => {
            const Icon = JOB_ICONS[kind][j];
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
                  <Icon className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold">{jobText(j, kind).name}</span>
                  <span className="text-sm font-normal text-muted-foreground">
                    {W.jobLine(j, kind)}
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
      <ResponsiveDialogFooter>
        {problem && !nameProblem ? (
          <p role="alert" className="pb-2 text-center text-sm font-semibold text-destructive-text">
            {problem.text}
          </p>
        ) : null}
        <AsyncButton
          type="submit"
          status={save.status}
          busyLabel={person ? actionWords.saving : actionWords.adding}
          doneLabel={person ? actionWords.saved : actionWords.added}
          disabled={!clean}
          className="h-12 w-full gap-2 text-base font-bold"
        >
          {person ? W.save : first ? W.addNamed(first) : W.addEmpty}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </form>
  );
}
