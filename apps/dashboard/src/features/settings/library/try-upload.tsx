import * as React from 'react';
import { CircleAlertIcon, ImageUpIcon, SplitIcon } from 'lucide-react';
import { UPLOAD_ACCEPT, settingsWords } from '@smartapp/core';
import { prepareImage } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { FileUpload, FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Spinner } from '@smartapp/ui/components/spinner';
import {
  CompareDialog,
  ShrinkLine,
  uploadProblemText,
  type UploadedImage,
} from '@/app/image-upload-row';
import { SettingsCard } from '../settings-ui.js';

const W = settingsWords.storage;
// Menu photos keep 1080 px on the longest side (T65); the try-out uses the same step.
const MENU_SIDE = 1080;

/** "How photos are made smaller": a test tool, so it waits behind a link (T93). */
export function HowSmaller() {
  return (
    <Collapsible>
      <CollapsibleTrigger
        render={
          <Button type="button" variant="link" className="h-11 gap-1.5 self-start px-1 md:h-9" />
        }
      >
        <ImageUpIcon />
        {W.howSmaller}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <TryUpload />
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Runs the shared shrink step on a photo without saving it, to show what an upload would use. */
function TryUpload() {
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<UploadedImage | null>(null);
  const [compareOpen, setCompareOpen] = React.useState(false);

  // Free the local copies when a new photo replaces them or the page closes.
  React.useEffect(
    () => () => {
      if (result) {
        URL.revokeObjectURL(result.preview);
        URL.revokeObjectURL(result.original);
      }
    },
    [result],
  );

  const onFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setProblem(null);
    setBusy(true);
    const prepared = await prepareImage(file, { maxSide: MENU_SIDE, quality: 0.8 });
    setBusy(false);
    if (!prepared.ok) {
      setProblem(uploadProblemText(prepared));
      return;
    }
    setResult({
      ref: '',
      // A try-out: shrunk on the phone only, never sent.
      sample: true,
      preview: URL.createObjectURL(prepared.image.blob),
      image: prepared.image,
      original: URL.createObjectURL(file),
    });
  };

  return (
    <SettingsCard title={W.tryTitle} description={W.tryLine}>
      <FileUpload
        accept={UPLOAD_ACCEPT}
        maxFiles={1}
        label={W.tryTitle}
        disabled={busy}
        onAccept={(files) => void onFiles(files)}
        className="gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground">
            {busy ? (
              <Spinner className="size-5" />
            ) : result ? (
              <img src={result.preview} alt="" className="size-full object-cover" />
            ) : (
              <ImageUpIcon className="size-6" aria-hidden />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {busy ? (
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {settingsWords.upload.shrinking}
              </span>
            ) : result ? (
              <ShrinkLine image={result.image} className="text-sm" />
            ) : (
              <span className="text-xs text-muted-foreground">{settingsWords.upload.dropHint}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <FileUploadTrigger render={<Button type="button" variant="outline" />}>
            <ImageUpIcon />
            {result ? settingsWords.upload.replace : settingsWords.upload.pick}
          </FileUploadTrigger>
          {result ? (
            <Button
              type="button"
              variant="ghost"

              onClick={() => setCompareOpen(true)}
            >
              <SplitIcon />
              {settingsWords.upload.compare}
            </Button>
          ) : null}
        </div>
        {problem ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-xs font-medium text-destructive-text"
          >
            <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {problem}
          </p>
        ) : null}
      </FileUpload>
      <CompareDialog open={compareOpen} onOpenChange={setCompareOpen} upload={result} />
    </SettingsCard>
  );
}
