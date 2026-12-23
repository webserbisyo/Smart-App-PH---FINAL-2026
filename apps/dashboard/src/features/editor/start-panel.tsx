import {
  CheckIcon,
  ClockIcon,
  FlameIcon,
  ImagesIcon,
  MegaphoneIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  READY_PARTS,
  READY_SECTION,
  editorWords,
  missingParts,
  type EditorSection,
  type PublicShop,
  type StorefrontContent,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Progress } from '@smartapp/ui/components/progress';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PART_ICONS } from './parts.js';
import { PanelBody, PanelHeading } from './panels/panel-body.js';

const W = editorWords.start;
// The most useful few; the list marks the rest.
const SHOWN = 3;

const TODAY = [
  ['hours', ClockIcon],
  ['announcement', MegaphoneIcon],
  ['banners', ImagesIcon],
  ['bestSellers', FlameIcon],
] as const satisfies readonly (readonly [EditorSection, LucideIcon])[];

/** Before a part is picked: what the page still needs, and the few things shops change every day (T207). */
export function StartPanel({
  content,
  shop,
  onSelect,
}: {
  content: StorefrontContent;
  shop: PublicShop | undefined;
  onSelect: (section: EditorSection) => void;
}) {
  const missing = shop ? missingParts(content, shop) : [];
  const done = READY_PARTS.length - missing.length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h2 className="shrink-0 px-5 pt-5 text-lg leading-tight font-bold">{W.title}</h2>
      <PanelBody>
        {shop ? (
          <section className="flex flex-col gap-1">
            <p className="pb-1.5 text-sm font-bold">{W.ready(done, READY_PARTS.length)}</p>
            <Progress
              value={done}
              max={READY_PARTS.length}
              aria-label={W.ready(done, READY_PARTS.length)}
              className="progress-thick progress-success"
            />
            <ul className="divide-y pt-1">
              {missing.slice(0, SHOWN).map((part) => {
                const section = READY_SECTION[part];
                const Icon = PART_ICONS[section];
                return (
                  <li key={part} className="flex items-center gap-3 py-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Icon className="size-4.5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{W.parts[part].title}</span>
                      <span className="text-sm text-muted-foreground">{W.parts[part].line}</span>
                    </span>
                    <Button
                      variant="secondary"
                      className="h-10 bg-primary-soft px-3.5 font-semibold text-primary hover:bg-primary-soft/80 pointer-coarse:h-11"
                      aria-label={W.addAria(W.parts[part].title)}
                      onClick={() => onSelect(section)}
                    >
                      {W.add}
                    </Button>
                  </li>
                );
              })}
              {missing.includes('logo') ? null : (
                <li className="flex items-center gap-3 py-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-text">
                    <CheckIcon className="size-4.5" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold">
                      {missing.length === 0 ? W.everything : W.styleTitle}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {missing.length > SHOWN ? W.more(missing.length - SHOWN) : W.allSet}
                    </span>
                  </span>
                </li>
              )}
            </ul>
          </section>
        ) : (
          <div className="flex flex-col gap-3" aria-busy>
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        )}
        <section className="flex flex-col gap-3">
          <PanelHeading>{W.todayTitle}</PanelHeading>
          <div className="grid grid-cols-2 gap-2.5">
            {TODAY.map(([section, Icon]) => (
              <Button
                key={section}
                variant="outline"
                className="h-20 flex-col items-start justify-between rounded-2xl p-3 text-left text-sm font-semibold whitespace-normal"
                onClick={() => onSelect(section)}
              >
                <Icon className="size-4.5 text-primary" aria-hidden />
                <span className="leading-tight">{W.today[section]}</span>
              </Button>
            ))}
          </div>
        </section>
        <p className="rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{W.tapTitle}</span> {W.tapBody}
        </p>
      </PanelBody>
    </div>
  );
}
