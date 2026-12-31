import {
  CircleAlertIcon,
  ImageIcon,
  ListPlusIcon,
  RefreshCwIcon,
  SendIcon,
  ShapesIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react';
import { aiSetupWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Progress } from '@smartapp/ui/components/progress';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { PART_ICONS } from './add-step.js';
import type { Part, SetupDraft } from './draft.js';
import type { SetupPost } from './use-post.js';

const P = aiSetupWords.post;

/** What goes into the shop, counted, before the tap; then how far it is; then what was left behind (T254). */
export function PostDialog({
  parts,
  draft,
  poster,
  onPost,
  onClose,
}: {
  // null while closed.
  parts: readonly Part[] | null;
  draft: SetupDraft;
  poster: SetupPost;
  onPost: (parts: readonly Part[]) => void;
  onClose: () => void;
}) {
  const { run } = poster;
  const busy = run !== null && !run.finished;
  return (
    <ResponsiveDialog
      open={parts !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={run ? (run.finished ? P.partly : aiSetupWords.posting) : P.title}
      description={run ? (run.finished ? P.partlyLine : P.keepOpen) : P.line}
    >
      {run && !run.finished ? (
        <div className="flex flex-col gap-3 pt-3 pb-2" aria-live="polite">
          <Progress aria-label={aiSetupWords.posting} value={(run.done / run.all) * 100} />
          <p className="flex items-center gap-2 text-sm">
            <Spinner className="size-4" />
            <span className="min-w-0 flex-1 truncate">{P.making(run.now)}</span>
            <span className="text-muted-foreground tabular-nums">
              {P.progress(run.done, run.all)}
            </span>
          </p>
        </div>
      ) : run ? (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y rounded-2xl border">
            {run.failed.map((f) => (
              <li key={f.name} className="flex items-start gap-2.5 px-3.5 py-2.5 text-sm">
                <CircleAlertIcon
                  className="mt-0.5 size-4 shrink-0 text-destructive-text"
                  aria-hidden="true"
                />
                <span>
                  <b className="block">{f.name}</b>
                  <span className="text-muted-foreground">{f.why}</span>
                </span>
              </li>
            ))}
          </ul>
          <Button className="h-12 font-bold md:h-10" onClick={onClose}>
            {aiSetupWords.menu.done}
          </Button>
        </div>
      ) : parts ? (
        <Summary parts={parts} draft={draft} poster={poster} onPost={onPost} onClose={onClose} />
      ) : null}
    </ResponsiveDialog>
  );
}

function Summary({
  parts,
  draft,
  poster,
  onPost,
  onClose,
}: {
  parts: readonly Part[];
  draft: SetupDraft;
  poster: SetupPost;
  onPost: (parts: readonly Part[]) => void;
  onClose: () => void;
}) {
  const menu = parts.includes('menu') ? poster.planMenu(draft) : null;
  const lines: { icon: LucideIcon; text: string }[] = [];
  if (menu) {
    if (menu.fresh.length > 0) lines.push({ icon: UtensilsIcon, text: P.items(menu.fresh.length) });
    if (menu.updates.length > 0)
      lines.push({ icon: RefreshCwIcon, text: P.updates(menu.updates.length) });
    if (menu.categories.length > 0)
      lines.push({
        icon: ShapesIcon,
        text: `${P.categories(menu.categories.length)}: ${menu.categories.join(', ')}`,
      });
    if (menu.addOns.length > 0)
      lines.push({
        icon: ListPlusIcon,
        text: `${P.addOns(menu.addOns.length)}: ${menu.addOns.join(', ')}`,
      });
    if (menu.icons > 0) lines.push({ icon: ImageIcon, text: P.icons(menu.icons) });
  }
  for (const part of parts)
    if (part !== 'menu') lines.push({ icon: PART_ICONS[part], text: aiSetupWords.tabs[part] });
  return (
    <div className="flex flex-col gap-4">
      <ul className="mt-2 flex flex-col gap-3 rounded-2xl border p-3.5 text-sm">
        {lines.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2.5 font-medium">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
      {menu && menu.fresh.length > 0 ? (
        <p className="text-sm text-muted-foreground">{draft.show ? P.shown : P.hidden}</p>
      ) : null}
      {menu && menu.waiting > 0 ? (
        <p className="flex items-start gap-2 text-sm font-medium text-warning-text">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {P.waiting(menu.waiting)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12 md:h-10" onClick={onClose}>
          {aiSetupWords.reading.cancel}
        </Button>
        <Button className="h-12 font-bold md:h-10" onClick={() => onPost(parts)}>
          <SendIcon aria-hidden="true" />
          {P.go}
        </Button>
      </div>
    </div>
  );
}
