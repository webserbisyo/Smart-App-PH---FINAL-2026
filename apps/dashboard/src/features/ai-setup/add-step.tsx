import * as React from 'react';
import {
  CheckIcon,
  CircleAlertIcon,
  ClockIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  ImageIcon,
  LockIcon,
  PaletteIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  TruckIcon,
  UploadIcon,
  UtensilsIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  AI_LIMITS,
  aiSetupWords,
  errorWords,
  formatStorage,
  joinReadings,
  readMenuSheet,
  type AiReading,
} from '@smartapp/core';
import { errorCodeOf, readSetupFile, useReadSetup, type ReadFileResult } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FileUpload, FileUploadDropzone } from '@smartapp/ui/components/file-upload';
import { Label } from '@smartapp/ui/components/label';
import { Progress } from '@smartapp/ui/components/progress';
import { Spinner } from '@smartapp/ui/components/spinner';
import { Textarea } from '@smartapp/ui/components/textarea';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useCoarsePointer } from '@/app/use-coarse-pointer';
import { useOnlineStatus } from '@/app/use-online-status';
import type { Part } from './draft.js';

const W = aiSetupWords;
const ACCEPT = 'image/*,application/pdf,.pdf,.docx,.doc,.csv,.tsv,.txt,text/plain,text/csv';

export const PART_ICONS: Record<Part, LucideIcon> = {
  menu: UtensilsIcon,
  shop: StoreIcon,
  hours: ClockIcon,
  delivery: TruckIcon,
  look: PaletteIcon,
};
const GETS: readonly Part[] = ['menu', 'shop', 'hours', 'delivery', 'look'];

interface Added {
  id: string;
  name: string;
  size: number;
  // null while it is being opened.
  read: Extract<ReadFileResult, { ok: true }> | null;
}

/**
 * The first step (T254): everything the shop has goes in at once. A photo is made smaller here, a Word file or
 * a sheet becomes text here, and a sheet with Name and Price columns never needs the AI at all.
 */
export function AddStep({
  onRead,
  onCancel,
}: {
  onRead: (reading: AiReading) => void;
  // Adding more to a draft: the way back to it.
  onCancel?: (() => void) | undefined;
}) {
  const [files, setFiles] = React.useState<Added[]>([]);
  const [text, setText] = React.useState('');
  const [problem, setProblem] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState<string | null>(null);
  const [reading, setReading] = React.useState(false);
  const readSetup = useReadSetup();
  const online = useOnlineStatus();
  const coarse = useCoarsePointer();
  const stopped = React.useRef(false);

  const add = async (picked: File[]) => {
    setProblem(null);
    const room = AI_LIMITS.files - files.length;
    if (picked.length > room) setProblem(W.add.tooMany);
    const list = picked.slice(0, room).map((file) => ({ file, id: crypto.randomUUID() }));
    setFiles((now) => [
      ...now,
      ...list.map(({ file, id }) => ({ id, name: file.name, size: file.size, read: null })),
    ]);
    for (const { file, id } of list) {
      const read = await readSetupFile(file);
      if (read.ok) {
        setFiles((now) => now.map((f) => (f.id === id ? { ...f, read } : f)));
        continue;
      }
      setFiles((now) => now.filter((f) => f.id !== id));
      setProblem(
        read.problem === 'too_big'
          ? W.add.tooBig(file.name)
          : read.problem === 'old_word'
            ? W.add.oldWord(file.name)
            : W.add.wrongKind(file.name),
      );
    }
  };

  // A screenshot of their Facebook page: paste it straight in.
  React.useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = Array.from(event.clipboardData?.files ?? []);
      if (pasted.length === 0) return;
      event.preventDefault();
      void add(pasted);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const opening = files.some((f) => f.read === null);
  const nothing = files.length === 0 && text.trim() === '';

  const read = async () => {
    setFailed(null);
    stopped.current = false;
    const sheets: AiReading[] = [];
    const texts: string[] = [];
    const sent = [];
    let bytes = 0;
    for (const f of files) {
      if (!f.read) continue;
      if (f.read.kind === 'file') {
        bytes += f.read.bytes;
        sent.push(f.read.file);
        continue;
      }
      const sheet = f.read.sheet ? readMenuSheet(f.read.text) : null;
      if (sheet) sheets.push(sheet);
      else texts.push(f.read.text);
    }
    if (bytes > AI_LIMITS.totalBytes) {
      setProblem(W.add.tooBigAll);
      return;
    }
    if (text.trim()) texts.push(text.trim());
    setReading(true);
    try {
      const first =
        sent.length > 0 || texts.length > 0
          ? await readSetup.mutateAsync({
              files: sent,
              text: texts.join('\n\n').slice(0, AI_LIMITS.text),
            })
          : null;
      if (stopped.current) return;
      const all = first ? [...sheets, first] : sheets;
      const joined = all.reduce<AiReading | null>(
        (sum, r) => (sum ? joinReadings(sum, r) : r),
        null,
      );
      if (joined) onRead(joined);
    } catch (err) {
      if (!stopped.current) setFailed(errorWords(errorCodeOf(err)));
    } finally {
      if (!stopped.current) setReading(false);
    }
  };

  if (reading)
    return (
      <ReadingStep
        files={files}
        onCancel={() => {
          stopped.current = true;
          setReading(false);
        }}
      />
    );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs md:p-5 lg:col-span-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-bold">{W.add.title}</h2>
          <p className="text-sm text-muted-foreground">{W.add.line}</p>
        </div>

        <FileUpload
          accept={ACCEPT}
          multiple
          label={W.add.choose}
          onAccept={(picked) => void add(picked)}
          onFileReject={(file) => setProblem(W.add.wrongKind(file.name))}
          className="gap-3"
        >
          <FileUploadDropzone className="cursor-pointer gap-3 rounded-2xl border-2 border-border-strong bg-muted/30 px-4 py-8 hover:border-primary/60 data-dragging:border-primary data-dragging:bg-primary/5">
            <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UploadIcon className="size-6" aria-hidden="true" />
            </span>
            <span className="flex flex-col items-center gap-1 text-center">
              <span className="font-bold">{coarse ? W.add.dropPhone : W.add.drop}</span>
              <span className="text-sm text-muted-foreground">{W.add.kinds}</span>
            </span>
          </FileUploadDropzone>
        </FileUpload>

        {problem ? (
          <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
            {problem}
          </Notice>
        ) : null}

        {files.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {files.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-3 rounded-xl border bg-background p-2"
              >
                <FileThumb file={f} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{f.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {f.read?.kind === 'text' && f.read.sheet && readMenuSheet(f.read.text)
                      ? W.add.sheetReady
                      : formatStorage(f.read?.kind === 'file' ? f.read.bytes : f.size)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground md:size-9"
                  aria-label={W.add.remove(f.name)}
                  onClick={() => {
                    if (f.read?.kind === 'file' && f.read.preview)
                      URL.revokeObjectURL(f.read.preview);
                    setFiles((now) => now.filter((x) => x.id !== f.id));
                  }}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="setup-text">{W.add.textLabel}</Label>
          <Textarea
            id="setup-text"
            value={text}
            maxLength={AI_LIMITS.text}
            placeholder={W.add.textPlaceholder}
            className="min-h-32"
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        {failed ? (
          <Notice tone="error" icon={<CircleAlertIcon className="size-4" />}>
            <b>{W.failed.title}.</b> {failed}
          </Notice>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          {onCancel ? (
            <Button variant="outline" className="h-11 md:h-10" onClick={onCancel}>
              {W.reading.cancel}
            </Button>
          ) : null}
          <Button
            className="h-12 px-6 font-bold md:h-11"
            disabled={nothing || opening || !online}
            onClick={() => void read()}
          >
            {opening ? <Spinner /> : <SparklesIcon aria-hidden="true" />}
            {files.length > 0 ? W.add.readFiles(files.length) : W.add.read}
          </Button>
        </div>
      </section>

      <aside className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs md:p-5">
        <h2 className="font-bold">{W.add.getsTitle}</h2>
        <ul className="flex flex-col gap-3.5">
          {GETS.map((part) => {
            const Icon = PART_ICONS[part];
            const [name, line] = W.add.gets[part];
            return (
              <li key={part} className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-sm text-muted-foreground">{line}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <ul className="flex flex-col gap-2.5 border-t pt-4 text-sm text-muted-foreground">
          <SafeLine icon={ShieldCheckIcon}>{W.add.safe}</SafeLine>
          <SafeLine icon={FileSpreadsheetIcon}>{W.add.sheetHint}</SafeLine>
          <SafeLine icon={LockIcon}>{W.add.privacy}</SafeLine>
        </ul>
      </aside>
    </div>
  );
}

function SafeLine({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </li>
  );
}

function FileThumb({ file }: { file: Added }) {
  const box =
    'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground';
  if (!file.read)
    return (
      <span className={box}>
        <Spinner />
      </span>
    );
  if (file.read.kind === 'file' && file.read.preview)
    return <img src={file.read.preview} alt="" className={cn(box, 'object-cover')} />;
  const Icon =
    file.read.kind === 'text' && file.read.sheet
      ? FileSpreadsheetIcon
      : file.read.kind === 'file' && file.read.file.type !== 'application/pdf'
        ? ImageIcon
        : FileTextIcon;
  return (
    <span className={box}>
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

const STEP_MS = 6000;

/** What happens while it reads: the files, a moving bar, and steps that tick by. */
function ReadingStep({ files, onCancel }: { files: readonly Added[]; onCancel: () => void }) {
  const [step, setStep] = React.useState(0);
  const last = W.reading.steps.length - 1;
  React.useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(last, s + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [last]);
  return (
    <section
      aria-live="polite"
      className="mx-auto flex w-full max-w-lg flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs md:mt-6 md:p-6"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <SparklesIcon className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-bold">{W.reading.title}</h2>
          <p className="text-sm text-muted-foreground">{W.reading.line}</p>
        </div>
      </div>
      {files.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {files.map((f) => (
            <FileThumb key={f.id} file={f} />
          ))}
        </div>
      ) : null}
      <Progress aria-label={W.reading.title} value={((step + 1) / (last + 2)) * 100} />
      <ol className="flex flex-col gap-3">
        {W.reading.steps.map((name, i) => (
          <li
            key={name}
            className={cn(
              'flex items-center gap-2.5 text-sm',
              i === step ? 'font-semibold' : 'text-muted-foreground',
            )}
          >
            {i < step ? (
              <CheckIcon className="size-4 text-success-text" aria-hidden="true" />
            ) : i === step ? (
              <Spinner className="size-4" />
            ) : (
              <span className="size-4 rounded-full border" aria-hidden="true" />
            )}
            {name}
          </li>
        ))}
      </ol>
      <Button variant="outline" className="h-11 md:h-10" onClick={onCancel}>
        {W.reading.cancel}
      </Button>
    </section>
  );
}
