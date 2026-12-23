import * as React from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CropIcon,
  ImageIcon,
  ImageUpIcon,
  QrCodeIcon,
  SplitIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  UPLOAD_ACCEPT,
  errorWords,
  formatStorage,
  settingsWords,
  type UploadKind,
} from '@smartapp/core';
import {
  errorCodeOf,
  prepareImage,
  shrinkPercent,
  useUploadImage,
  type PreparedImage,
  type SentUpload,
  type PrepareImageResult,
} from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  CompareSlider,
  CompareSliderAfter,
  CompareSliderBefore,
  CompareSliderHandle,
  CompareSliderLabel,
} from '@smartapp/ui/components/compare-slider';
import { FileUpload, FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { CropStep, type CropShape } from './crop-step.js';
import type { QrCheck } from './qr-check.js';

const U = settingsWords.upload;

/** The words for a photo that could not be used (T65). */
export function uploadProblemText(result: Exclude<PrepareImageResult, { ok: true }>): string {
  switch (result.problem) {
    case 'too_big':
      return U.tooBig(formatStorage(result.bytes));
    case 'not_image':
      return U.notImage;
    case 'heic':
      return U.heic;
    case 'unreadable':
      return U.unreadable;
  }
}

export interface UploadedImage {
  // What is saved with the setting: the picture's address from NestJS (T116), or a pretend path on sample data.
  ref: string;
  // Sample data: nothing left the phone.
  sample: boolean;
  // A local copy to show it right away.
  preview: string;
  image: PreparedImage;
  original: string;
}

/**
 * One owner photo through the shared upload step (decision T65): check it, make it smaller on the
 * phone, ask NestJS for a place in the shop's storage, and say what changed. Used by the payment QR,
 * the owner's photo, the plan receipt and the Storage try-out.
 */
export function useImageUpload(
  kind: UploadKind,
  maxSide: number,
  // Super Admin's Setup QR (T156) goes to its own route; everything else to the shop's storage.
  uploader?: ((blob: Blob) => Promise<SentUpload>) | undefined,
) {
  const send = useUploadImage();
  const [busy, setBusy] = React.useState<'shrinking' | 'uploading' | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);

  const upload = async (file: File): Promise<UploadedImage | null> => {
    setProblem(null);
    setBusy('shrinking');
    const result = await prepareImage(file, {
      maxSide,
      quality: kind === 'qr' ? 0.92 : 0.8,
      // The logo stays a PNG (T121): the shop's app icons and iPhone launch pictures are drawn from it.
      format: kind === 'logo' ? 'png' : undefined,
    });
    if (!result.ok) {
      setBusy(null);
      setProblem(uploadProblemText(result));
      return null;
    }
    setBusy('uploading');
    try {
      // Room, the file straight to storage, then NestJS checks and counts it (T116).
      const sent = uploader
        ? await uploader(result.image.blob)
        : await send.mutateAsync({ kind, blob: result.image.blob });
      setBusy(null);
      return {
        ref: sent.ref,
        sample: sent.sample,
        preview: URL.createObjectURL(result.image.blob),
        image: result.image,
        original: URL.createObjectURL(file),
      };
    } catch (err) {
      setBusy(null);
      setProblem(errorWords(errorCodeOf(err)));
      return null;
    }
  };

  return { upload, busy, problem, clearProblem: () => setProblem(null) };
}

/** "4.2 MB → 180 KB · WebP" with how much smaller, after an upload. */
export function ShrinkLine({ image, className }: { image: PreparedImage; className?: string }) {
  const percent = shrinkPercent(image.before, image.after);
  return (
    <span
      className={cn('flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground', className)}
    >
      <span className="tabular-nums">
        {U.sizes(formatStorage(image.before), formatStorage(image.after))} ·{' '}
        {image.to.toUpperCase()}
      </span>
      {percent > 0 ? (
        <Badge variant="secondary" className="bg-success-soft text-success-text">
          {U.smaller(percent)}
        </Badge>
      ) : null}
    </span>
  );
}

/**
 * DiceUI Compare Slider: the original on the left, what we keep on the right. The slider draws its
 * After layer on the left, so the original goes there.
 */
export function CompareDialog({
  open,
  onOpenChange,
  upload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  upload: UploadedImage | null;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={U.compareTitle}
      description={
        upload
          ? U.compareLine(formatStorage(upload.image.before), formatStorage(upload.image.after))
          : undefined
      }
    >
      {upload ? (
        <CompareSlider className="aspect-square w-full overflow-hidden rounded-xl bg-muted">
          <CompareSliderBefore>
            <img src={upload.preview} alt="" className="size-full object-contain" />
          </CompareSliderBefore>
          <CompareSliderAfter>
            <img src={upload.original} alt="" className="size-full object-contain" />
          </CompareSliderAfter>
          <CompareSliderHandle />
          <CompareSliderLabel side="before">{U.original}</CompareSliderLabel>
          <CompareSliderLabel side="after">{U.savedLabel}</CompareSliderLabel>
        </CompareSlider>
      ) : null}
    </ResponsiveDialog>
  );
}

export type ImageFrame = 'square' | 'wide' | 'banner' | 'circle';

export interface ImageUploadRowProps {
  id: string;
  kind: UploadKind;
  maxSide: number;
  label: string;
  help?: string | undefined;
  // What is shown now: a local preview or the saved photo's address.
  src: string | null;
  onUploaded: (upload: UploadedImage) => void;
  onRemove?: (() => void) | undefined;
  shape?: 'square' | 'circle' | 'rounded';
  disabled?: boolean | undefined;
  // Button words when the default "Upload a photo" / "Replace" don't fit (the Editor's logo).
  pickLabel?: string | undefined;
  replaceLabel?: string | undefined;
  // A step on this device before the shared upload step (the Editor trims and squares a logo).
  prepare?: ((file: File) => Promise<File>) | undefined;
  // A crop step after picking, with Crop again (T107): the custom prize photo.
  crop?: CropShape | undefined;
  // T156: the shape the photo should be, said before picking ("Square works best · at least 600 px"),
  // and the empty box drawn in that shape.
  frame?: { shape: ImageFrame; minSide: number } | undefined;
  // T156: read the QR code before saving (payment QRs); a photo with no code asks first.
  qrCheck?: boolean | undefined;
  // T156: send somewhere else than the shop's storage (Super Admin's Setup QR).
  uploader?: ((blob: Blob) => Promise<SentUpload>) | undefined;
  // T200: the photo across the whole width with its buttons on it (a news photo), not a small square.
  cover?: boolean | undefined;
}

const FRAME_BOX: Record<ImageFrame, string> = {
  square: 'size-16',
  circle: 'size-16',
  wide: 'h-12 w-24',
  banner: 'h-12 w-20',
};

type QrState =
  | { step: 'idle' }
  | { step: 'checking' }
  | { step: 'ok'; qrPh: boolean }
  // No code found: the photo waits here until the owner says to use it anyway.
  | { step: 'none'; file: File };

/**
 * A photo with Upload or Replace, Remove, the size line, Compare and the problem in words. Since T156 it
 * also takes a photo dropped on it or pasted while it is under the pointer or focused, says the shape a
 * photo should be, turns and pads in the crop step, and can read a payment QR before saving.
 */
export function ImageUploadRow({
  id,
  kind,
  maxSide,
  label,
  help,
  src,
  onUploaded,
  onRemove,
  shape = 'square',
  disabled,
  pickLabel,
  replaceLabel,
  prepare,
  crop,
  frame,
  qrCheck,
  uploader,
  cover = false,
}: ImageUploadRowProps) {
  const { upload, busy, problem } = useImageUpload(kind, maxSide, uploader);
  const [last, setLast] = React.useState<UploadedImage | null>(null);
  const [compareOpen, setCompareOpen] = React.useState(false);
  // The photo as picked (kept for Crop again) and whether the crop step is open.
  const [picked, setPicked] = React.useState<string | null>(null);
  const [cropOpen, setCropOpen] = React.useState(false);
  const [qr, setQr] = React.useState<QrState>({ step: 'idle' });
  const [dragging, setDragging] = React.useState(false);
  const rowRef = React.useRef<HTMLDivElement>(null);
  const locked = disabled === true || busy !== null || qr.step === 'checking';

  const send = async (file: File) => {
    const done = await upload(file);
    if (!done) return false;
    setLast(done);
    onUploaded(done);
    notify({ title: U.added(formatStorage(done.image.after)), tone: 'success' });
    return true;
  };

  // The QR check (T156) runs before the upload; a photo with no code waits for "Use this photo anyway".
  const checkThenSend = async (file: File) => {
    if (!qrCheck) return send(file);
    setQr({ step: 'checking' });
    const { checkQr } = await import('./qr-check.js');
    const unread: QrCheck = { found: false, unread: true };
    const result = await checkQr(file).catch(() => unread);
    if (!result.found && result.unread !== true) {
      setQr({ step: 'none', file });
      return true;
    }
    // A photo this device could not open goes on: the shared upload step says what is wrong.
    setQr(result.found ? { step: 'ok', qrPh: result.qrPh } : { step: 'idle' });
    return send(file);
  };

  const onFiles = async (files: File[]) => {
    const first = files[0];
    if (!first) return;
    setQr({ step: 'idle' });
    if (crop) {
      if (picked) URL.revokeObjectURL(picked);
      setPicked(URL.createObjectURL(first));
      setCropOpen(true);
      return;
    }
    // A file the step can't read goes up as it is; the shared step then says what is wrong.
    const file = prepare ? await prepare(first).catch(() => first) : first;
    await checkThenSend(file);
  };

  // Paste a screenshot (T156) while this row is under the pointer or has focus: the quickest way to add
  // a QR on a laptop.
  React.useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const row = rowRef.current;
      if (!row || locked || !row.matches(':hover, :focus-within')) return;
      const file = Array.from(event.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith('image/'),
      );
      if (!file) return;
      event.preventDefault();
      void onFiles([file]);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const boxShape = frame?.shape ?? (shape === 'circle' ? 'circle' : 'square');
  const hint = frame ? U.shape(frame.shape, frame.minSide) : null;

  const busyLine =
    qr.step === 'checking'
      ? U.qrChecking
      : busy === 'shrinking'
        ? U.shrinking
        : busy === 'uploading'
          ? U.uploading
          : null;
  const plain = cover && src ? 'outline' : 'ghost';
  const chip =
    cover && src
      ? 'border-border bg-card font-semibold text-foreground shadow-sm hover:bg-muted disabled:text-muted-foreground disabled:opacity-100 dark:border-border dark:bg-card dark:hover:bg-muted'
      : null;
  const tools = (
    <>
      <FileUploadTrigger
        render={
          <Button id={id} type="button" variant="outline" className={cn('h-11 md:h-9', chip)} />
        }
      >
        <ImageUpIcon />
        {src ? (replaceLabel ?? U.replace) : (pickLabel ?? U.pick)}
      </FileUploadTrigger>
      {crop && (src || picked) ? (
        <Button
          type="button"
          variant={plain}
          className={cn('h-11 md:h-9', chip)}
          disabled={locked}
          onClick={() => {
            if (!picked && src) setPicked(src);
            setCropOpen(true);
          }}
        >
          <CropIcon />
          {U.cropAgain}
        </Button>
      ) : null}
      {last ? (
        <Button
          type="button"
          variant={plain}
          className={cn('h-11 md:h-9', chip)}
          onClick={() => setCompareOpen(true)}
        >
          <SplitIcon />
          {U.compare}
        </Button>
      ) : null}
      {src && onRemove ? (
        <Button
          type="button"
          variant={plain}
          className={cn('h-11 md:h-9', !chip && 'text-muted-foreground', chip)}
          onClick={() => {
            setLast(null);
            setPicked(null);
            setQr({ step: 'idle' });
            onRemove();
          }}
        >
          <Trash2Icon />
          {U.remove}
        </Button>
      ) : null}
    </>
  );

  return (
    <FileUpload
      accept={UPLOAD_ACCEPT}
      // No maxFiles: File Upload keeps every accepted file, so with maxFiles={1} a second pick on the same
      // page (Replace) was turned away. The input takes one file (no `multiple`) and onFiles uses the first.
      label={label}
      disabled={locked}
      onAccept={(files) => void onFiles(files)}
      className="gap-2"
    >
      <div
        ref={rowRef}
        data-dragging={dragging || undefined}
        className="-m-1 flex flex-col gap-2 rounded-xl p-1 outline-none data-dragging:bg-primary/5 data-dragging:ring-2 data-dragging:ring-primary/40"
        onDragOver={(e) => {
          if (locked || !e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          setDragging(false);
          if (locked) return;
          const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
          if (!file) return;
          e.preventDefault();
          void onFiles([file]);
        }}
      >
        {cover ? (
          <CoverPhoto src={src} label={label} hint={hint} help={help} id={id} busy={busyLine}>
            {tools}
          </CoverPhoto>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex shrink-0 items-center justify-center overflow-hidden border border-border bg-muted text-muted-foreground',
                  src ? 'size-16' : FRAME_BOX[boxShape],
                  !src && frame ? 'border-dashed' : null,
                  shape === 'circle' || boxShape === 'circle'
                    ? 'rounded-full'
                    : shape === 'rounded'
                      ? 'rounded-xl'
                      : 'rounded-lg',
                  kind === 'qr' && src ? 'bg-paper' : null,
                )}
              >
                {busy || qr.step === 'checking' ? (
                  <Spinner className="size-5" />
                ) : src ? (
                  <img
                    src={src}
                    alt=""
                    className={cn('size-full', kind === 'qr' ? 'object-contain' : 'object-cover')}
                  />
                ) : kind === 'qr' ? (
                  <QrCodeIcon className="size-6" aria-hidden />
                ) : (
                  <ImageIcon className="size-6" aria-hidden />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label htmlFor={id} className="text-sm font-medium text-foreground">
                  {label}
                </label>
                {qr.step === 'checking' ? (
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    {U.qrChecking}
                  </span>
                ) : busy ? (
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    {busy === 'shrinking' ? U.shrinking : U.uploading}
                  </span>
                ) : last ? (
                  <>
                    <ShrinkLine image={last.image} />
                    {qr.step === 'ok' ? (
                      <span className="flex items-center gap-1.5 text-xs font-medium text-success-text">
                        <CircleCheckIcon className="size-3.5 shrink-0" aria-hidden />
                        {qr.qrPh ? U.qrPhOk : U.qrOk}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
                    {help ? <span className="text-xs text-muted-foreground">{help}</span> : null}
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">{tools}</div>
          </>
        )}
        <p className="hidden text-xs text-muted-foreground md:block">{U.paste}</p>
      </div>
      {qr.step === 'none' ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-warning-text"
        >
          <p className="flex items-start gap-1.5 text-xs font-medium">
            <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {U.qrNone}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 md:h-8"
            disabled={busy !== null}
            onClick={() => {
              const file = qr.file;
              setQr({ step: 'idle' });
              void send(file);
            }}
          >
            {U.qrUseAnyway}
          </Button>
        </div>
      ) : null}
      {problem ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-destructive-text"
        >
          <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {problem}
        </p>
      ) : null}
      <CompareDialog open={compareOpen} onOpenChange={setCompareOpen} upload={last} />
      {crop ? (
        <CropStep
          src={cropOpen ? picked : null}
          shape={crop}
          busy={busy !== null || qr.step === 'checking'}
          onCancel={() => setCropOpen(false)}
          onCropped={(file) => {
            void checkThenSend(file).then((ok) => {
              if (ok) setCropOpen(false);
            });
          }}
        />
      ) : null}
    </FileUpload>
  );
}

/** The photo across the row with its buttons on it (T200), or a dashed box in the same place. */
function CoverPhoto({
  id,
  src,
  label,
  hint,
  help,
  busy,
  children,
}: {
  id: string;
  src: string | null;
  label: string;
  // The shape the photo should be, inside the empty box.
  hint: string | null;
  help: string | undefined;
  busy: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <div
        className={cn(
          'relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl bg-muted text-muted-foreground',
          src ? 'h-40' : 'border border-dashed border-border-strong px-4 py-5',
        )}
      >
        {src ? (
          <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <>
            <ImageIcon className="size-7" aria-hidden />
            {hint ? <span className="text-center text-xs">{hint}</span> : null}
          </>
        )}
        {busy ? (
          <span
            className="z-10 flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm"
            aria-live="polite"
          >
            <Spinner className="size-4" />
            {busy}
          </span>
        ) : null}
        <div
          className={cn(
            'flex flex-wrap gap-2',
            src ? 'absolute inset-x-2 bottom-2 z-10 justify-end' : 'justify-center',
          )}
        >
          {children}
        </div>
      </div>
      {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
    </div>
  );
}
