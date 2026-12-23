import * as React from 'react';
import {
  ArchiveIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  CloudOffIcon,
  DownloadIcon,
  FileArchiveIcon,
  ReceiptIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  formatStorage,
  settingsWords,
  storageLevel,
  type CleanupKind,
  type DataExport,
  type StorageFolder,
  type StorageLevel,
  type StorageSummary,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Card, CardContent } from '@smartapp/ui/components/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { Spinner } from '@smartapp/ui/components/spinner';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { Notice } from '@/app/notice';

const W = settingsWords.storage;
// What a menu photo weighs after we shrink it, for a shop with none yet.
const PHOTO_BYTES = 200 * 1024;

export type FreeUpKind = Exclude<CleanupKind, 'exported_proofs'>;

/** Each kind has one colour, on its chip and in the bar. */
export const KIND_DOT: Record<StorageFolder, string> = {
  menu: 'bg-chart-1',
  proofs: 'bg-chart-2',
  look: 'bg-chart-3',
  qr: 'bg-chart-4',
  profile: 'bg-chart-5',
  unused: 'bg-muted-foreground/50',
};

const FREE_ICON: Record<FreeUpKind, React.ReactNode> = {
  old_proofs: <ReceiptIcon />,
  archived_photos: <ArchiveIcon />,
};

/** What a free-up group holds now, the ones with something in them first. */
function offersOf(summary: StorageSummary) {
  return summary.cleanups.flatMap(({ kind, files, bytes }) =>
    kind === 'exported_proofs' || files === 0 ? [] : [{ kind, files, bytes }],
  );
}

/** Almost full or full: said once, over everything. */
export function LevelNotice({ summary }: { summary: StorageSummary }) {
  const level = storageLevel(summary.usedBytes, summary.limitBytes);
  if (level !== 'full' && level !== 'almost') return null;
  const full = level === 'full';
  const Icon = full ? CloudOffIcon : TriangleAlertIcon;
  return (
    <Notice tone={full ? 'error' : 'warning'} icon={<Icon className="size-4" />}>
      {full ? W.lineFull : W.lineAlmost}
    </Notice>
  );
}

const LEVEL_TEXT: Record<StorageLevel, string> = {
  ok: 'text-foreground',
  high: 'text-warning-text',
  almost: 'text-destructive-text',
  full: 'text-destructive-text',
};

/** How much of the 500 MB is used, in one bar with the chips' colours; what each kind takes opens under it. */
export function StorageMeter({
  summary,
  bare = false,
}: {
  summary: StorageSummary;
  bare?: boolean;
}) {
  const level = storageLevel(summary.usedBytes, summary.limitBytes);
  const used = formatStorage(summary.usedBytes);
  const limit = formatStorage(summary.limitBytes);
  const left = Math.max(0, summary.limitBytes - summary.usedBytes);
  // Parts are shares of the whole 500 MB, so the empty end of the bar is the free space.
  const whole = Math.max(summary.limitBytes, summary.usedBytes, 1);
  const rows: {
    folder: StorageFolder;
    label: string;
    help: string;
    bytes: number;
    files: number;
  }[] = [
    ...summary.kinds.map((k) => ({
      folder: k.kind,
      label: W.kinds[k.kind],
      help: W.kindHelp[k.kind],
      bytes: k.bytes,
      files: k.files,
    })),
    { folder: 'unused', label: W.unused, help: W.unusedHelp, ...summary.unusedUploads },
  ];
  const menu = summary.kinds.find((k) => k.kind === 'menu');
  const perPhoto = menu && menu.files > 0 ? menu.bytes / menu.files : PHOTO_BYTES;
  const room = Math.floor(left / perPhoto / 10) * 10;

  const body = (
    <Collapsible className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-baseline gap-1">
          <span
            className={cn(
              'font-extrabold tabular-nums',
              bare ? 'text-base' : 'text-2xl',
              LEVEL_TEXT[level],
            )}
          >
            {used}
          </span>
          {bare ? <span className="text-base font-extrabold">{W.usedOf(limit)}</span> : null}
        </p>
        {bare ? (
          <CollapsibleTrigger render={<MoreLink />}>
            {W.free(formatStorage(left))}
          </CollapsibleTrigger>
        ) : (
          <span className="text-sm text-muted-foreground tabular-nums">{W.usedOf(limit)}</span>
        )}
      </div>
      <div
        className="flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={W.meterLabel(used, limit)}
      >
        {rows.map((row) =>
          row.bytes > 0 ? (
            <span
              key={row.folder}
              style={cssVars({ '--share': `${((row.bytes / whole) * 100).toFixed(2)}%` })}
              className={cn(
                'h-full w-(--share) shrink-0 transition-all duration-300 motion-reduce:transition-none',
                KIND_DOT[row.folder],
              )}
            />
          ) : null,
        )}
      </div>
      {level === 'high' ? (
        <p className="text-sm font-medium text-warning-text">{W.lineHigh}</p>
      ) : bare ? null : (
        <p className="text-sm text-muted-foreground tabular-nums">{W.room(room)}</p>
      )}
      {bare ? null : (
        <CollapsibleTrigger render={<MoreLink className="self-start" />}>
          {W.whatUses}
        </CollapsibleTrigger>
      )}
      <CollapsibleContent>
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.folder} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', KIND_DOT[row.folder])}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                  {row.label}
                  <span className="tabular-nums">{formatStorage(row.bytes)}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {W.files(row.files)} · {row.help}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
  return bare ? body : <SideCard>{body}</SideCard>;
}

/** Opens what each kind of photo takes: a link on a laptop, the free space itself on a phone. */
function MoreLink({ children, className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="link"
      className={cn('group h-8 gap-1 px-0 tabular-nums pointer-coarse:h-11', className)}
      {...props}
    >
      {children}
      <ChevronDownIcon className="transition-transform duration-fast group-data-panel-open:rotate-180 motion-reduce:transition-none" />
    </Button>
  );
}

export function SideCard({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

/** Photos that may go, in groups. A button never deletes: it shows them picked, to look at first. */
export function FreeUp({
  summary,
  onLook,
}: {
  summary: StorageSummary;
  onLook: (kind: FreeUpKind) => void;
}) {
  const offers = offersOf(summary);
  const bytes = offers.reduce((total, offer) => total + offer.bytes, 0);
  return (
    <SideCard>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-base font-bold">
          {offers.length > 0 ? W.freeUp(formatStorage(bytes)) : W.nothingToFree}
        </h3>
        <p className="text-sm text-muted-foreground">
          {offers.length > 0 ? W.freeUpLine : W.nothingToFreeLine}
        </p>
      </div>
      {offers.map((offer) => (
        <div key={offer.kind} className="flex flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground [&_svg]:size-5">
              {FREE_ICON[offer.kind]}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold">{W.cleanups[offer.kind]}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {W.cleanupLine(offer.files, formatStorage(offer.bytes))}
              </span>
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            className="h-11 w-full font-semibold"
            onClick={() => onLook(offer.kind)}
          >
            {W.look}
          </Button>
        </div>
      ))}
      <AutoDelete days={summary.proofDays} />
    </SideCard>
  );
}

export function AutoDelete({ days }: { days: number }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <ClockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      {W.autoDelete(days)}
    </p>
  );
}

/** The same on a phone: one line for the biggest group, over the photos. */
export function FreeUpBanner({
  summary,
  onLook,
}: {
  summary: StorageSummary;
  onLook: (kind: FreeUpKind) => void;
}) {
  const offer = offersOf(summary).sort((a, b) => b.bytes - a.bytes)[0];
  if (!offer) return null;
  return (
    <button
      type="button"
      onClick={() => onLook(offer.kind)}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-left text-warning-text outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Trash2Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-bold">{W.freeUp(formatStorage(offer.bytes))}</span>
        <span className="text-xs">{W.bannerLine[offer.kind](offer.files)}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
    </button>
  );
}

/** The saved copy: one button that opens the whole thing (SaveCopyDialog). */
export function SaveCopyCard({ last, onOpen }: { last: DataExport | null; onOpen: () => void }) {
  const status = last?.status;
  return (
    <SideCard>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
          {status === 'ready' ? (
            <CircleCheckIcon aria-hidden="true" className="size-5 text-success-text" />
          ) : (
            <FileArchiveIcon aria-hidden="true" className="size-5" />
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold">{W.exportCard}</span>
          <span className="text-xs text-muted-foreground">
            {status === 'ready' ? W.ready : W.exportLine}
          </span>
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full font-semibold"
        onClick={onOpen}
      >
        {status === 'preparing' ? <Spinner /> : <DownloadIcon />}
        {status === 'preparing' ? W.making : status === 'ready' ? W.seeCopy : W.make}
      </Button>
    </SideCard>
  );
}
