import * as React from 'react';
import { CircleAlertIcon, FileUpIcon, WifiOffIcon } from 'lucide-react';
import {
  addMemberWords,
  checkMemberList,
  errorWords,
  MEMBER_LIST_BATCH,
  memberListWords,
  readMemberList,
  stampsOf,
  type ListedMember,
  type ListRow,
} from '@smartapp/core';
import { errorCodeOf, useAddMemberList, useCheckMemberList, usePinSettings } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { FileUpload, FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Progress } from '@smartapp/ui/components/progress';
import { Textarea } from '@smartapp/ui/components/textarea';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { Notice } from '@/app/notice';
import { ListCheck, type CheckedRow, type ListGroup } from './list-check.js';
import { ListDone } from './list-done.js';
import { PinSettingsForm } from './pin-settings-form.js';
import { SheetHead, StarterLine } from './sheet-head.js';

const W = memberListWords;
const FILE_MAX = 1024 * 1024;

type Step = 'paste' | 'check' | 'settings' | 'saving' | 'done';

const contactOf = (row: ListRow) => ({
  phone: row.phone.trim(),
  email: row.email.trim() || null,
});

/** A CSV as text. Excel on Windows still saves one in its old alphabet, where ñ is not UTF-8. */
async function textOf(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Add a whole customer list (T218): paste or upload, check every row, then save in small batches with the
 * count on screen. A dropped connection stops it where it is, and Continue carries on from there.
 */
export function AddListSheet({
  open,
  onOpenChange,
  online,
  onSeeWaiting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  online: boolean;
  onSeeWaiting: () => void;
}) {
  const check = useCheckMemberList();
  const add = useAddMemberList();
  const settings = usePinSettings().data;
  const checking = useAsyncAction();
  const [step, setStep] = React.useState<Step>('paste');
  const [text, setText] = React.useState('');
  const [textError, setTextError] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<readonly ListRow[]>([]);
  const [over, setOver] = React.useState(0);
  // Line in the list → whose card already has that number or email.
  const [cards, setCards] = React.useState<ReadonlyMap<number, string>>(new Map());
  const [group, setGroup] = React.useState<ListGroup>('ready');
  const [agreed, setAgreed] = React.useState(false);
  const [agreedError, setAgreedError] = React.useState(false);
  const [queue, setQueue] = React.useState<readonly ListRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [stopped, setStopped] = React.useState<string | null>(null);
  const [made, setMade] = React.useState<readonly ListedMember[]>([]);
  const [skipped, setSkipped] = React.useState(0);
  const [kept, setKept] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);

  const checked = React.useMemo<CheckedRow[]>(() => {
    const problems = checkMemberList(rows);
    return rows.map((row, i) => {
      const problem = problems[i] ?? null;
      const cardOf = problem ? null : (cards.get(row.line) ?? null);
      return { row, problem, cardOf, group: problem ? 'fix' : cardOf ? 'member' : 'ready' };
    });
  }, [rows, cards]);
  const ready = checked.filter((r) => r.group === 'ready');
  const toFix = checked.filter((r) => r.group === 'fix');

  /** Asks who already has a card. Throws when offline, so the owner stays on the step they are on. */
  const askCards = async (next: readonly ListRow[]): Promise<Map<number, string>> => {
    const problems = checkMemberList(next);
    const clean = next.filter((_, i) => problems[i] === null);
    if (clean.length === 0) return new Map();
    const found = await check.mutateAsync({ people: clean.map(contactOf) });
    return new Map(
      found.members.flatMap(({ index, name }) => {
        const row = clean[index];
        return row ? [[row.line, name] as const] : [];
      }),
    );
  };

  const readList = async () => {
    if (!text.trim()) {
      setTextError(W.empty);
      document.getElementById('member-list')?.focus();
      return;
    }
    const list = readMemberList(text);
    if (!list.rows.some((r) => r.name || r.phone)) {
      setTextError(W.noPeople);
      document.getElementById('member-list')?.focus();
      return;
    }
    try {
      const found = await checking.run(() => askCards(list.rows));
      const problems = checkMemberList(list.rows);
      setRows(list.rows);
      setOver(list.over);
      setCards(found);
      setGroup(problems.some((p) => p !== null) ? 'fix' : 'ready');
      setStep('check');
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const fixRow = async (row: ListRow) => {
    const next = rows.map((r) => (r.line === row.line ? row : r));
    setRows(next);
    try {
      setCards(await askCards(next));
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const upload = async (files: File[]) => {
    const [file] = files;
    if (!file) return;
    // A real Excel file is a zip; its bytes would show as nonsense in the box.
    const read = await textOf(file).catch(() => '');
    if (!read.trim() || read.startsWith('PK') || read.includes('\0')) {
      setTextError(W.uploadBad);
      return;
    }
    setText(read.replace(/^\uFEFF/, ''));
    setTextError(null);
  };

  const saveAll = async (all: readonly ListRow[]) => {
    setStep('saving');
    setStopped(null);
    let left = all;
    while (left.length > 0) {
      const batch = left.slice(0, MEMBER_LIST_BATCH);
      try {
        const result = await add.mutateAsync({
          agreed: true,
          people: batch.map((row) => ({
            ...contactOf(row),
            name: row.name.trim(),
            stamps: stampsOf(row.stamps) ?? 0,
          })),
        });
        setMade((m) => [...m, ...result.added]);
        setSkipped((n) => n + result.skipped);
      } catch (err) {
        setStopped(errorWords(errorCodeOf(err)));
        return;
      }
      left = left.slice(MEMBER_LIST_BATCH);
      setQueue(left);
    }
    setStep('done');
  };

  const start = () => {
    if (!agreed) {
      setAgreedError(true);
      document.getElementById('list-agreed')?.focus();
      return;
    }
    const people = ready.map((r) => r.row);
    setQueue(people);
    setTotal(people.length);
    void saveAll(people);
  };

  const running = step === 'saving' && stopped === null;
  // Closing never happens in the middle of saving, and asks first while the PINs are only here.
  const close = () => {
    if (running) return;
    if (made.length > 0 && !kept) setLeaving(true);
    else onOpenChange(false);
  };

  const saved = total - queue.length;
  const title =
    step === 'paste'
      ? W.title
      : step === 'settings'
        ? addMemberWords.settings
        : step === 'check'
          ? W.checkTitle
          : step === 'saving'
            ? W.saving(saved, total)
            : W.doneTitle(made.length);
  const subtitle =
    step === 'paste'
      ? W.intro
      : step === 'settings'
        ? addMemberWords.settingsBody
        : step === 'check'
          ? W.found(rows.length)
          : running
            ? W.savingHint
            : null;

  const footer =
    step === 'paste' ? (
      <AsyncButton
        status={checking.status}
        busyLabel={W.checking}
        doneLabel={W.checked}
        disabled={!online}
        className="h-12 w-full text-base font-bold"
        onClick={() => void readList()}
      >
        {W.check}
      </AsyncButton>
    ) : step === 'check' ? (
      <div className="flex flex-col gap-2">
        {toFix.length > 0 && ready.length > 0 ? (
          <p className="text-center text-sm text-muted-foreground">{W.leftOut(toFix.length)}</p>
        ) : null}
        <Button
          className="h-12 w-full text-base font-bold"
          disabled={!online || ready.length === 0 || check.isPending}
          onClick={start}
        >
          {W.save(ready.length)}
        </Button>
      </div>
    ) : step === 'saving' && stopped !== null ? (
      <Button
        className="h-12 w-full text-base font-bold"
        disabled={!online}
        onClick={() => void saveAll(queue)}
      >
        {W.carryOn}
      </Button>
    ) : step === 'done' ? (
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="h-12 flex-1 font-bold"
          onClick={() => {
            onSeeWaiting();
            close();
          }}
        >
          {W.seeWaiting}
        </Button>
        <Button className="h-12 flex-1 text-base font-bold" onClick={close}>
          {addMemberWords.done}
        </Button>
      </div>
    ) : undefined;

  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={title}
        footer={footer}
        header={
          <SheetHead
            title={title}
            subtitle={subtitle}
            onBack={
              step === 'check'
                ? () => setStep('paste')
                : step === 'settings'
                  ? () => setStep('check')
                  : undefined
            }
            onClose={running ? undefined : close}
          />
        }
      >
        <div className="flex flex-col gap-5 p-4">
          {!online ? (
            <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
              {errorWords('offline')}
            </Notice>
          ) : null}
          {step === 'paste' ? (
            <>
              <Field data-invalid={textError ? true : undefined}>
                <FieldLabel htmlFor="member-list">{W.paste}</FieldLabel>
                <FieldDescription id="member-list-hint">{W.pasteHint}</FieldDescription>
                <Textarea
                  id="member-list"
                  value={text}
                  spellCheck={false}
                  autoComplete="off"
                  wrap="off"
                  placeholder={W.pastePlaceholder}
                  aria-invalid={textError !== null}
                  aria-describedby={textError ? 'member-list-error' : 'member-list-hint'}
                  onChange={(e) => {
                    setText(e.target.value);
                    setTextError(null);
                  }}
                  className="field-sizing-fixed h-56 resize-none overflow-auto text-base md:text-sm"
                />
                {textError ? <FieldError id="member-list-error">{textError}</FieldError> : null}
              </Field>
              <FileUpload
                accept=".csv,.tsv,.txt,text/csv,text/plain"
                maxFiles={1}
                maxSize={FILE_MAX}
                value={[]}
                label={W.upload}
                onAccept={(files) => void upload(files)}
                onFileReject={() => setTextError(W.uploadBad)}
              >
                <FileUploadTrigger
                  render={<Button type="button" variant="outline" className="h-11 w-full gap-2" />}
                >
                  <FileUpIcon aria-hidden="true" />
                  {W.upload}
                </FileUploadTrigger>
              </FileUpload>
            </>
          ) : step === 'settings' && settings ? (
            <PinSettingsForm settings={settings} onSaved={() => setStep('check')} />
          ) : step === 'check' ? (
            <>
              {over > 0 ? (
                <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
                  {W.over(over)}
                </Notice>
              ) : null}
              <ListCheck
                rows={checked}
                group={group}
                onGroup={setGroup}
                busy={check.isPending}
                onFix={(row) => void fixRow(row)}
                onRemove={(line) => setRows((all) => all.filter((r) => r.line !== line))}
              />
              <StarterLine
                settings={settings}
                online={online}
                onChange={() => setStep('settings')}
              />
              <Field data-invalid={agreedError ? true : undefined}>
                <label
                  htmlFor="list-agreed"
                  className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"
                >
                  <Checkbox
                    id="list-agreed"
                    checked={agreed}
                    aria-invalid={agreedError}
                    aria-describedby={agreedError ? 'list-agreed-error' : undefined}
                    className="size-5"
                    onCheckedChange={(on) => {
                      setAgreed(on);
                      setAgreedError(false);
                    }}
                  />
                  {W.agreed}
                </label>
                {agreedError ? (
                  <FieldError id="list-agreed-error">{W.agreedRequired}</FieldError>
                ) : null}
              </Field>
            </>
          ) : step === 'saving' ? (
            <>
              <Progress
                value={total === 0 ? 0 : (saved / total) * 100}
                aria-label={W.saving(saved, total)}
              />
              {stopped !== null ? (
                <Notice tone="error" icon={<CircleAlertIcon className="size-4" />}>
                  <p className="font-semibold">{stopped}</p>
                  <p>{W.stopped(made.length, queue.length)}</p>
                </Notice>
              ) : null}
            </>
          ) : null}
          {step === 'done' || (stopped !== null && made.length > 0) ? (
            <ListDone
              made={made}
              skipped={skipped}
              sharedPin={settings?.sharedPin ?? null}
              onKept={() => setKept(true)}
            />
          ) : null}
        </div>
      </ResponsiveSheet>
      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.leaveTitle}</AlertDialogTitle>
            <AlertDialogDescription>{W.leaveBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{W.stay}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setLeaving(false);
                onOpenChange(false);
              }}
            >
              {W.leave}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
