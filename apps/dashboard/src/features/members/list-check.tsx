import * as React from 'react';
import { CircleAlertIcon, PencilIcon } from 'lucide-react';
import {
  addMemberWords,
  formatPhPhone,
  memberListWords,
  normalisePhPhone,
  stampsOf,
  type ListProblem,
  type ListRow,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ChoiceChips } from '@/app/choice-chips';
import { MemberFields, type MemberFieldErrors } from './member-fields.js';

const W = memberListWords;
const PAGE = 50;
export const LIST_GROUPS = ['ready', 'fix', 'member'] as const;
export type ListGroup = (typeof LIST_GROUPS)[number];

export interface CheckedRow {
  row: ListRow;
  group: ListGroup;
  problem: ListProblem | null;
  // Whose card already uses this number or email.
  cardOf: string | null;
}

function problemText(problem: ListProblem, row: ListRow): string {
  if (problem === 'name' && row.name.trim()) return W.problem.name_long;
  return problem === 'phone_digits'
    ? W.problem.phone_digits(row.phone.replace(/\D/g, '').length)
    : W.problem[problem];
}

/** The list before anything is saved (T218): who is ready, what to fix, and who already has a card. */
export function ListCheck({
  rows,
  group,
  onGroup,
  busy,
  onFix,
  onRemove,
}: {
  rows: readonly CheckedRow[];
  group: ListGroup;
  onGroup: (group: ListGroup) => void;
  busy: boolean;
  onFix: (row: ListRow) => void;
  onRemove: (line: number) => void;
}) {
  const [shown, setShown] = React.useState(PAGE);
  const [fixing, setFixing] = React.useState<number | null>(null);
  const inGroup = rows.filter((r) => r.group === group);
  return (
    <section className="flex flex-col gap-2">
      <ChoiceChips
        label={W.groupsLabel}
        look="segments"
        choices={LIST_GROUPS.map((g) => ({
          value: g,
          label: `${W.groups[g]} (${rows.filter((r) => r.group === g).length})`,
        }))}
        value={group}
        onChange={(value) => {
          onGroup(LIST_GROUPS.find((g) => g === value) ?? 'ready');
          setShown(PAGE);
          setFixing(null);
        }}
      />
      <p className="text-sm text-muted-foreground">
        {inGroup.length === 0 ? W.none[group] : W.groupHint[group]}
      </p>
      {inGroup.length > 0 ? (
        <ul className="divide-y rounded-xl border">
          {inGroup.slice(0, shown).map((checked) =>
            fixing === checked.row.line ? (
              <li key={checked.row.line} className="p-3">
                <FixRow
                  checked={checked}
                  busy={busy}
                  onCancel={() => setFixing(null)}
                  onRemove={() => {
                    setFixing(null);
                    onRemove(checked.row.line);
                  }}
                  onSave={(row) => {
                    setFixing(null);
                    onFix(row);
                  }}
                />
              </li>
            ) : (
              <Person
                key={checked.row.line}
                checked={checked}
                busy={busy}
                onFix={() => setFixing(checked.row.line)}
              />
            ),
          )}
        </ul>
      ) : null}
      {inGroup.length > shown ? (
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => setShown((n) => n + PAGE)}
        >
          {W.more(Math.min(PAGE, inGroup.length - shown))}
        </Button>
      ) : null}
    </section>
  );
}

function Person({
  checked: { row, group, problem, cardOf },
  busy,
  onFix,
}: {
  checked: CheckedRow;
  busy: boolean;
  onFix: () => void;
}) {
  const phone = normalisePhPhone(row.phone);
  const stamps = stampsOf(row.stamps) ?? 0;
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-semibold wrap-anywhere">
          {row.name || <span className="text-muted-foreground">{W.noName}</span>}
        </p>
        <p className="wrap-anywhere text-muted-foreground tabular-nums">
          {[phone.ok ? formatPhPhone(phone.e164) : row.phone, row.email]
            .filter(Boolean)
            .join(' · ') || W.row(row.line)}
        </p>
        {problem ? (
          <p className="flex items-start gap-1.5 pt-0.5 font-medium text-destructive-text">
            <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {problemText(problem, row)}
          </p>
        ) : null}
        {cardOf ? <p className="text-muted-foreground">{W.cardOf(cardOf)}</p> : null}
      </div>
      {group === 'fix' ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 gap-1.5 md:h-9"
          disabled={busy}
          onClick={onFix}
        >
          <PencilIcon aria-hidden="true" />
          {W.fix}
          <span className="sr-only">{row.name || W.row(row.line)}</span>
        </Button>
      ) : group === 'ready' && stamps > 0 ? (
        <Badge variant="secondary" radius="full" className="shrink-0 tabular-nums">
          {W.stamps(stamps)}
        </Badge>
      ) : null}
    </li>
  );
}

/** Which box a problem belongs to. */
function errorsOf(problem: ListProblem | null, row: ListRow) {
  if (!problem) return {};
  const text = problemText(problem, row);
  const errors: MemberFieldErrors & { stamps?: string } =
    problem === 'name'
      ? { name: text }
      : problem === 'stamps'
        ? { stamps: text }
        : problem === 'email' || problem === 'email_twice'
          ? { email: text }
          : { phone: text };
  return errors;
}

function FixRow({
  checked,
  busy,
  onSave,
  onCancel,
  onRemove,
}: {
  checked: CheckedRow;
  busy: boolean;
  onSave: (row: ListRow) => void;
  onCancel: () => void;
  onRemove: () => void;
}) {
  const [row, setRow] = React.useState(checked.row);
  const [errors, setErrors] = React.useState(() => errorsOf(checked.problem, checked.row));
  const id = `list-row-${row.line}`;
  const change = (patch: Partial<ListRow>) => {
    setRow((r) => ({ ...r, ...patch }));
    setErrors({});
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(row);
      }}
    >
      <MemberFields
        id={id}
        values={row}
        errors={errors}
        emailHint={addMemberWords.emailHint}
        onChange={change}
      />
      <Field data-invalid={errors.stamps ? true : undefined}>
        <FieldLabel htmlFor={`${id}-stamps`}>{W.stampsLabel}</FieldLabel>
        <Input
          id={`${id}-stamps`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={row.stamps}
          placeholder="0"
          aria-invalid={Boolean(errors.stamps)}
          aria-describedby={errors.stamps ? `${id}-stamps-error` : undefined}
          onChange={(e) => change({ stamps: e.target.value })}
          className="h-11 w-24 text-base"
        />
        {errors.stamps ? <FieldError id={`${id}-stamps-error`}>{errors.stamps}</FieldError> : null}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 flex-1" disabled={busy}>
          {W.fixSave}
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
          {W.fixCancel}
        </Button>
        <Button type="button" variant="ghost" className="h-11" disabled={busy} onClick={onRemove}>
          {W.remove}
        </Button>
      </div>
    </form>
  );
}
