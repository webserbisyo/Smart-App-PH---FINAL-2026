import * as React from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileArchiveIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  EXPORT_RANGES,
  TAKES_CARDS,
  errorWords,
  formatStorage,
  settingsWords,
  type CreateExportInput,
  type DataExport,
  type ExportRange,
} from '@smartapp/core';
import { errorCodeOf, useCleanupPreview, useCreateExport, useRunCleanup } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { Notice } from '@/app/notice';
import { useShopKind } from '@/app/shop';
import { useIsPro } from '@/app/use-is-pro';
import { useOnlineStatus } from '@/app/use-online-status';

const W = settingsWords.storage;
const PARTS = ['orders', 'payments', 'proofs'] as const;

/** Orders, payments and payment photos in one ZIP: pick, wait, download, then free the space if wanted (T66). */
export function SaveCopyDialog({
  open,
  onOpenChange,
  last,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  last: DataExport | null;
}) {
  // "Make another" goes back to picking while the last copy is still there.
  const [again, setAgain] = React.useState(false);
  const [cleaning, setCleaning] = React.useState(false);
  const status = again ? null : (last?.status ?? null);
  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setAgain(false);
          onOpenChange(next);
        }}
        title={W.exportCard}
      >
        {status === 'preparing' ? (
          <div className="flex items-start gap-3 rounded-xl bg-muted/60 p-4" aria-live="polite">
            <Spinner className="mt-0.5 size-5 text-primary" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">{W.preparing}</span>
              <span className="text-xs text-muted-foreground">{W.preparingLine}</span>
            </div>
          </div>
        ) : status === 'ready' && last ? (
          <ReadyCopy
            last={last}
            onClean={() => setCleaning(true)}
            onAnother={() => setAgain(true)}
          />
        ) : (
          <PickCopy last={again ? null : last} onMade={() => setAgain(false)} />
        )}
      </ResponsiveDialog>
      <DeleteSavedPhotos open={cleaning} onClose={() => setCleaning(false)} />
    </>
  );
}

function PickCopy({ last, onMade }: { last: DataExport | null; onMade: () => void }) {
  const create = useCreateExport();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [range, setRange] = React.useState<ExportRange>('this_month');
  const [parts, setParts] = React.useState<CreateExportInput['parts']>({
    orders: true,
    payments: true,
    proofs: true,
  });
  const { pro } = useIsPro();
  // A food shop on Pro gives senior and PWD discounts, and the law asks it to keep that list (T231).
  const cards = TAKES_CARDS[useShopKind()] && pro;
  const none = PARTS.every((part) => !parts[part]);

  const onMake = async () => {
    try {
      await action.run(() => create.mutateAsync({ range, parts }));
      onMade();
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {last?.status === 'failed' || last?.status === 'expired' ? (
        <Notice
          tone={last.status === 'failed' ? 'error' : 'warning'}
          icon={<CircleAlertIcon className="size-4" />}
        >
          {last.status === 'failed' ? W.failed : W.expired}
        </Notice>
      ) : null}
      <ChoiceChips
        label={W.dates}
        choices={EXPORT_RANGES.map((r) => ({ value: r, label: W.ranges[r] }))}
        value={range}
        onChange={setRange}
        className="grid grid-cols-3"
        itemClassName="px-2"
      />
      {PARTS.map((part) => (
        <label
          key={part}
          className={cn(
            'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border px-3.5 py-2',
            parts[part] && 'border-primary/60 bg-primary-soft',
          )}
        >
          <Checkbox
            checked={parts[part]}
            onCheckedChange={(checked) => setParts((p) => ({ ...p, [part]: checked === true }))}
          />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold">{W.parts[part].label}</span>
            <span className="text-xs text-muted-foreground">
              {part === 'orders' && cards ? W.ordersAndCards : W.parts[part].help}
            </span>
          </span>
        </label>
      ))}
      {none ? (
        <p role="alert" className="text-xs font-medium text-destructive-text">
          {W.pickOne}
        </p>
      ) : null}
      <AsyncButton
        status={action.status}
        busyLabel={W.making}
        doneLabel={W.make}
        disabled={none || !online}
        className="h-12 w-full font-semibold"
        onClick={() => void onMake()}
      >
        <FileArchiveIcon />
        {W.make}
      </AsyncButton>
      <p className="text-center text-xs text-muted-foreground">{W.makeLine}</p>
    </div>
  );
}

function ReadyCopy({
  last,
  onClean,
  onAnother,
}: {
  last: DataExport;
  onClean: () => void;
  onAnother: () => void;
}) {
  const [step, setStep] = React.useState<'download' | 'clean' | 'kept'>('download');
  const hasPhotos = last.parts.proofs && last.proofFiles > 0;
  const preview = useCleanupPreview(step === 'clean' ? 'exported_proofs' : null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border border-success/30 bg-success-soft p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-success-text">
            <FileArchiveIcon className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-semibold">{last.fileName}</span>
            <span className="text-xs text-success-text tabular-nums">
              {W.readyLine(last.orderRows, last.proofFiles, formatStorage(last.bytes ?? 0))}
            </span>
          </div>
        </div>
        {last.url ? (
          <Button
            nativeButton={false}
            className="h-11 font-semibold"
            render={<a href={last.url} download={last.fileName} />}
            onClick={() => {
              notify({ title: W.downloaded, tone: 'success' });
              if (hasPhotos && step !== 'kept') setStep('clean');
            }}
          >
            <DownloadIcon />
            {W.download}
          </Button>
        ) : null}
      </div>

      {step === 'clean' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
          <span className="text-sm font-semibold">{W.cleanTitle}</span>
          {!preview.data ? (
            <Skeleton className="h-4 w-3/4" />
          ) : preview.data.files > 0 ? (
            <>
              <span className="text-sm text-muted-foreground">
                {W.cleanLine(preview.data.files, formatStorage(preview.data.bytes))}
              </span>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" className="h-11 md:h-9" onClick={() => setStep('kept')}>
                  {W.keepThem}
                </Button>
                <Button
                  variant="destructive"
                  className="h-11 font-semibold md:h-9"
                  onClick={onClean}
                >
                  <Trash2Icon />
                  {W.cleanNow}
                </Button>
              </div>
            </>
          ) : (
            <span className="flex items-center gap-1.5 text-sm font-medium text-success-text">
              <CircleCheckIcon className="size-4" aria-hidden />
              {W.nothingToFree}
            </span>
          )}
        </div>
      ) : null}

      <Button variant="ghost" className="h-11 self-center" onClick={onAnother}>
        {W.newExport}
      </Button>
    </div>
  );
}

/** Deletes the payment photos the owner has just saved, from a fresh list of what would go. */
function DeleteSavedPhotos({ open, onClose }: { open: boolean; onClose: () => void }) {
  const preview = useCleanupPreview(open ? 'exported_proofs' : null);
  const run = useRunCleanup();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const data = preview.data;

  const onConfirm = async () => {
    if (!data) return;
    try {
      await action.run(() => run.mutateAsync({ kind: 'exported_proofs', token: data.token }));
      notify({ title: W.cleaned(formatStorage(data.bytes)), tone: 'success' });
      onClose();
    } catch (err) {
      const code = errorCodeOf(err);
      notify({ title: errorWords(code), tone: 'error' });
      // The list changed since it was read: read it again so the owner sees the new count.
      if (code === 'cleanup_changed') void preview.refetch();
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {data ? W.exportedTitle(data.files) : W.cleanups.exported_proofs}
          </AlertDialogTitle>
          {data ? (
            <AlertDialogDescription>
              {W.exportedBody(data.files, formatStorage(data.bytes))}
            </AlertDialogDescription>
          ) : (
            <Skeleton className="h-4 w-full" aria-busy />
          )}
        </AlertDialogHeader>
        {data ? (
          <Notice tone="info" icon={<ShieldCheckIcon className="size-4" />}>
            {W.hasCopy}
          </Notice>
        ) : null}
        {preview.isError ? (
          <p role="alert" className="text-sm text-destructive-text">
            {errorWords(errorCodeOf(preview.error))}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 md:h-9">{W.cancel}</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            status={action.status}
            busyLabel={W.cleanNow}
            doneLabel={W.cleanNow}
            disabled={!data || data.files === 0 || !online}
            className="h-11 font-semibold md:h-9"
            onClick={() => void onConfirm()}
          >
            {W.cleanNow}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
