import * as React from 'react';
import { LockIcon } from 'lucide-react';
import { formatStorage, settingsWords, type StoredFile } from '@smartapp/core';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { cn } from 'cn';
import { FilePicture } from './file-picture.js';
import { fileTitle } from '@/app/stored-file-title';
import { fileLine } from './file-text.js';

const W = settingsWords.storage.library;

export interface PhotoTilesProps {
  files: readonly StoredFile[];
  picked: ReadonlySet<string>;
  openId: string | null;
  // Ticks show on the photos (always on a laptop; a phone taps Pick first).
  ticks: boolean;
  // A tap on the photo ticks it instead of opening it (a phone while picking).
  tapPicks: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

/** One day's photos as pictures: a tick to pick, a lock on the ones that stay, a tap to look. */
export function PhotoTiles({ files, picked, openId, ...rest }: PhotoTilesProps) {
  return (
    <ul className="-mx-1 grid grid-cols-3 gap-1 @md:grid-cols-4 @2xl:grid-cols-5 @5xl:grid-cols-7">
      {files.map((file) => (
        <PhotoTile
          key={file.id}
          file={file}
          picked={picked.has(file.id)}
          open={openId === file.id}
          {...rest}
        />
      ))}
    </ul>
  );
}

const PhotoTile = React.memo(function PhotoTile({
  file,
  picked,
  open,
  ticks,
  tapPicks,
  onToggle,
  onOpen,
}: {
  file: StoredFile;
  picked: boolean;
  open: boolean;
  ticks: boolean;
  tapPicks: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const title = fileTitle(file);
  const line = fileLine(file);
  const label = `${title}, ${line}, ${formatStorage(file.bytes)}, ${file.lock ? W.locks[file.lock] : W.canDelete}`;
  return (
    <li
      data-slot="photo-tile"
      className={cn(
        'relative min-w-0 rounded-2xl border-2 border-transparent p-1 transition-colors duration-fast motion-reduce:transition-none',
        open && 'border-foreground/60',
        picked && 'border-primary bg-primary-soft',
      )}
    >
      <button
        type="button"
        aria-label={tapPicks ? W.pickOne(label) : W.open(label)}
        aria-pressed={tapPicks ? picked : undefined}
        onClick={() => (tapPicks ? onToggle(file.id) : onOpen(file.id))}
        className="flex w-full flex-col gap-1.5 rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="relative block aspect-square w-full overflow-hidden rounded-xl border border-border/60 bg-muted">
          <FilePicture file={file} width={320} />
          {file.lock ? (
            <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-card/90 text-foreground shadow-xs">
              <LockIcon aria-hidden="true" className="size-3.5" />
            </span>
          ) : null}
        </span>
        <span className="flex w-full min-w-0 flex-col px-0.5 pb-0.5">
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">{line}</span>
        </span>
      </button>
      {ticks ? (
        <label
          className={cn(
            'absolute top-0 left-0 flex size-11 items-center justify-center',
            // The photo itself takes the tap while a phone is picking.
            tapPicks && 'pointer-events-none',
          )}
        >
          <Checkbox
            checked={picked}
            onCheckedChange={() => onToggle(file.id)}
            tabIndex={tapPicks ? -1 : 0}
            aria-hidden={tapPicks || undefined}
            aria-label={W.pickOne(label)}
            className="size-5.5 rounded-sm border-2 border-muted-foreground bg-card/90 shadow-sm data-checked:border-primary"
          />
        </label>
      ) : null}
    </li>
  );
});
