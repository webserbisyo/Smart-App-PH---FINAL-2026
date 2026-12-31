import type * as React from 'react';
import { CheckIcon, CircleCheckIcon, FileQuestionIcon, SaveIcon } from 'lucide-react';
import { aiSetupWords } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { Label } from '@smartapp/ui/components/label';
import { PageEmpty } from '@/app/page-state';
import type { DraftApi, Part, SetupDraft } from './draft.js';

const P = aiSetupWords.part;

export interface NowRow {
  label: string;
  value: string | null;
}

/**
 * One part of the shop besides the menu (T254): what was read, ready to edit, with its own Save; what the shop
 * has now is beside it, so nothing is replaced by surprise.
 */
export function PartFrame({
  part,
  title,
  line,
  draft,
  api,
  now,
  bad,
  onSave,
  onFill,
  notice,
  children,
}: {
  part: Exclude<Part, 'menu'>;
  title: string;
  line: string;
  draft: SetupDraft;
  api: DraftApi;
  now: readonly NowRow[];
  bad: boolean;
  onSave: () => void;
  onFill: () => void;
  notice?: React.ReactNode;
  children: React.ReactNode;
}) {
  const saved = draft.done.includes(part);
  const left = draft.left.includes(part);
  if (draft.reading[part] === null)
    return (
      <PageEmpty
        variant="box"
        icon={<FileQuestionIcon className="size-8 text-muted-foreground" />}
        title={P.notFound}
        description={P.notFoundLine}
        action={
          <Button variant="outline" className="h-11 md:h-9" onClick={onFill}>
            {P.fill}
          </Button>
        }
      />
    );
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <section className="flex flex-col gap-5 rounded-2xl border bg-card p-4 shadow-xs md:p-5 lg:col-span-2">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="text-sm text-muted-foreground">{line}</p>
          </div>
          {saved ? (
            <Badge variant="secondary" className="bg-success-soft text-success-text">
              <CircleCheckIcon aria-hidden="true" />
              {P.done}
            </Badge>
          ) : null}
        </div>
        {notice}
        {children}
        <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Label className="flex min-h-11 items-center gap-2.5 font-normal text-muted-foreground md:min-h-9">
            <Switch
              checked={left}
              onCheckedChange={(on) =>
                api.update((d) => ({
                  ...d,
                  left: on ? [...d.left, part] : d.left.filter((p) => p !== part),
                }))
              }
            />
            {P.skip}
          </Label>
          <Button
            className="h-12 px-5 font-bold md:h-10"
            disabled={bad || saved || left}
            onClick={onSave}
          >
            {saved ? <CheckIcon aria-hidden="true" /> : <SaveIcon aria-hidden="true" />}
            {saved ? P.done : P.save}
          </Button>
        </div>
      </section>
      <aside className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs md:p-5">
        <h2 className="font-bold">{P.nowTitle}</h2>
        <dl className="flex flex-col gap-3">
          {now.map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5">
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd
                className={
                  row.value
                    ? 'text-sm font-medium wrap-break-word'
                    : 'text-sm text-muted-foreground'
                }
              >
                {row.value ?? P.empty}
              </dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
