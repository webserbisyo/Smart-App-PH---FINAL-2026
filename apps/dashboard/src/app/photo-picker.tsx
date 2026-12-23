import * as React from 'react';
import { CheckIcon, ImagesIcon, UploadIcon } from 'lucide-react';
import {
  REUSE_GROUPS,
  catalogWords,
  errorWords,
  reusablePhotos,
  settingsWords,
  type ReusablePhoto,
  type ReuseGroup,
} from '@smartapp/core';
import { errorCodeOf, useStoredFiles } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ChoiceChips } from './choice-chips.js';
import { orderPhotoSrc } from './orders/order-photo.js';
import { PageEmpty, PageError } from './page-state.js';
import { fileTitle } from './stored-file-title.js';

const W = catalogWords.photoPicker;
const TILE_WIDTH = 240;

/**
 * "My photos" (T205): pick a photo the shop already uploaded, so it takes no more room. Goes inside a File
 * Upload, whose own trigger is the Upload new button.
 */
export function PhotoPicker({
  open,
  onOpenChange,
  taken,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The photos already here, left out of the list.
  taken: readonly string[];
  onPick: (ref: string) => void;
}) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={W.title} scroll>
      {/* Mounted only while open, so each time starts fresh and the list is asked for only when needed. */}
      <Picker taken={taken} onPick={onPick} />
    </ResponsiveDialog>
  );
}

function Picker({ taken, onPick }: { taken: readonly string[]; onPick: (ref: string) => void }) {
  const list = useStoredFiles();
  const [group, setGroup] = React.useState<ReuseGroup | 'all'>('all');
  const [picked, setPicked] = React.useState<ReusablePhoto | null>(null);
  const photos = React.useMemo(
    () => reusablePhotos(list.data?.files ?? [], taken),
    [list.data, taken],
  );
  const shown = group === 'all' ? photos : photos.filter((p) => p.group === group);
  const thumb = picked ? orderPhotoSrc(picked.ref, TILE_WIDTH) : null;

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <span className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-soft text-sm font-semibold text-primary">
            <ImagesIcon aria-hidden="true" className="size-4" />
            {W.mine}
          </span>
          <FileUploadTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1 gap-2 rounded-xl font-semibold"
              />
            }
          >
            <UploadIcon aria-hidden="true" />
            {W.uploadNew}
          </FileUploadTrigger>
        </div>
        {list.isPending ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        ) : list.isError ? (
          <PageError
            title={settingsWords.storage.library.errorTitle}
            message={errorWords(errorCodeOf(list.error))}
            retryLabel={settingsWords.tryAgain}
            onRetry={() => void list.refetch()}
          />
        ) : photos.length === 0 ? (
          <PageEmpty variant="box" icon={<ImagesIcon />} title={W.empty} />
        ) : (
          <>
            <ChoiceChips
              label={W.show}
              choices={(['all', ...REUSE_GROUPS] as const).map((value) => ({
                value,
                label: W.groups[value],
              }))}
              value={group}
              onChange={setGroup}
            />
            {shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{W.noneHere}</p>
            ) : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {shown.map((photo) => {
                  const on = picked?.ref === photo.ref;
                  return (
                    <li key={photo.ref}>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={fileTitle(photo.file)}
                        onClick={() => setPicked(on ? null : photo)}
                        className={cn(
                          'relative block aspect-square w-full overflow-hidden rounded-xl border border-border/60 bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                          on && 'ring-3 ring-primary',
                        )}
                      >
                        <Picture photo={photo} />
                        {on ? (
                          <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <CheckIcon aria-hidden="true" className="size-4" />
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
      <ResponsiveDialogFooter>
        <div className="flex min-h-12 items-center gap-3">
          {picked && thumb ? (
            <img src={thumb} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
          ) : null}
          <p aria-live="polite" className="flex min-w-0 flex-1 flex-col text-sm">
            {picked ? (
              <>
                <span className="truncate font-semibold text-foreground">
                  {fileTitle(picked.file)}
                </span>
                <span className="text-xs text-muted-foreground">{W.free}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{W.hint}</span>
            )}
          </p>
          <Button
            type="button"
            className="h-12 shrink-0 rounded-xl px-4 font-semibold"
            disabled={picked === null}
            onClick={() => {
              if (picked) onPick(picked.ref);
            }}
          >
            {W.use}
          </Button>
        </div>
      </ResponsiveDialogFooter>
    </>
  );
}

function Picture({ photo }: { photo: ReusablePhoto }) {
  const [broken, setBroken] = React.useState(false);
  const src = orderPhotoSrc(photo.ref, TILE_WIDTH);
  if (!src || broken)
    return (
      <span className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
        {fileTitle(photo.file)}
      </span>
    );
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
      className="size-full object-cover"
    />
  );
}
