import { DownloadIcon, Trash2Icon, XIcon } from 'lucide-react';
import { formatStorage, settingsWords, type StoredFile } from '@smartapp/core';
import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarItem,
} from '@smartapp/ui/components/action-bar';
import { Spinner } from '@smartapp/ui/components/spinner';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { cn } from 'cn';
import { totalBytes } from './file-text.js';

const W = settingsWords.storage.library;

/** The picked photos: how many, how big, which stay, and the two things to do with them. */
export function PickedBar({
  files,
  phone,
  downloading,
  offline,
  onDownload,
  onDelete,
  onClear,
}: {
  files: readonly StoredFile[];
  phone: boolean;
  downloading: boolean;
  offline: boolean;
  onDownload: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const free = files.filter((file) => file.lock === null).length;
  const staying = files.length - free;
  const open = files.length > 0;
  return (
    <>
      {/* Toasts drop in at the top while the bar is open on phones, and the dock makes room for it. */}
      <RootMark mark="bulk-bar" on={open} />
      <RootMark mark="pick-bar" on={open} />
      <ActionBar
        open={open}
        onOpenChange={(next) => {
          if (!next) onClear();
        }}
        side="bottom"
        sideOffset={phone ? 0 : 24}
        className={cn(
          'border-border/80 bg-card text-card-foreground shadow-xl',
          phone
            ? 'w-full flex-col items-stretch gap-3 rounded-none border-x-0 border-b-0 px-4 pt-3 pb-4 pb-safe'
            : 'gap-3 rounded-2xl px-4 py-3',
        )}
      >
        <div className={cn('flex flex-col', !phone && 'min-w-36')} aria-live="polite">
          <span className="text-sm font-bold whitespace-nowrap tabular-nums">
            {W.picked(files.length, formatStorage(totalBytes(files)))}
          </span>
          {staying > 0 ? (
            <span className="text-xs font-medium whitespace-nowrap text-warning-text">
              {W.staying(staying)}
            </span>
          ) : null}
        </div>
        <ActionBarGroup className={cn('gap-2', phone && 'grid grid-cols-2')}>
          <ActionBarItem
            variant="secondary"
            className="h-11 font-semibold"
            disabled={downloading || offline}
            onSelect={(event) => event.preventDefault()}
            onClick={onDownload}
          >
            {downloading ? <Spinner /> : <DownloadIcon aria-hidden="true" />}
            {downloading ? W.downloading : W.download}
          </ActionBarItem>
          <ActionBarItem
            className="h-11 bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90"
            disabled={free === 0 || offline}
            onSelect={(event) => event.preventDefault()}
            onClick={onDelete}
          >
            <Trash2Icon aria-hidden="true" />
            {free > 0 ? W.deleteMany(free) : W.delete}
          </ActionBarItem>
        </ActionBarGroup>
        {phone ? null : (
          <ActionBarClose
            className="flex size-11 items-center justify-center rounded-lg hover:bg-muted"
            aria-label={W.clearPicks}
          >
            <XIcon className="size-4" />
          </ActionBarClose>
        )}
      </ActionBar>
    </>
  );
}
