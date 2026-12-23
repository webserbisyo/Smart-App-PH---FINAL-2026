import * as React from 'react';
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  Maximize2Icon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { formatManila, formatStorage, settingsWords, type StoredFile } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@smartapp/ui/components/carousel';
import { Dialog, DialogContent, DialogTitle } from '@smartapp/ui/components/dialog';
import { Spinner } from '@smartapp/ui/components/spinner';
import { cn } from 'cn';
import { FilePicture } from './file-picture.js';
import { fileTitle } from '@/app/stored-file-title';
import { fileLine, fileWhy } from './file-text.js';
import { FileStatus } from './photo-list.js';
import { WhereLink } from './where-link.js';

const W = settingsWords.storage.library;

export interface PhotoActions {
  onDownload: (file: StoredFile) => void;
  onDelete: (file: StoredFile) => void;
  downloading: boolean;
  offline: boolean;
}

/** Download, then Delete; a photo in use opens where it is used instead. */
function PhotoButtons({ file, actions }: { file: StoredFile; actions: PhotoActions }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 font-semibold"
        disabled={actions.downloading || actions.offline}
        onClick={() => actions.onDownload(file)}
      >
        {actions.downloading ? <Spinner /> : <DownloadIcon />}
        {W.download}
      </Button>
      {file.lock ? (
        file.usedBy ? (
          <Button
            variant="secondary"
            className="h-11 font-semibold"
            nativeButton={false}
            render={<WhereLink file={file} />}
          >
            <ArrowUpRightIcon />
            {W.openWhere[file.usedBy.kind]}
          </Button>
        ) : null
      ) : (
        <Button
          type="button"
          variant="destructive"
          className="h-11 font-semibold"
          disabled={actions.offline}
          onClick={() => actions.onDelete(file)}
        >
          <Trash2Icon />
          {W.delete}
        </Button>
      )}
    </div>
  );
}

/** The open photo beside the library on a laptop: what it is, whether it may go, and its buttons. */
export function PhotoPanel({
  file,
  actions,
  onClose,
  onEnlarge,
}: {
  file: StoredFile;
  actions: PhotoActions;
  onClose: () => void;
  onEnlarge: () => void;
}) {
  const over = 'absolute top-2 size-11 rounded-xl shadow-sm';
  const rows: [string, React.ReactNode][] = [
    [W.statusLabel, <FileStatus key="status" file={file} />],
    [W.cols.uploaded, formatManila(file.uploadedAt, 'date')],
    [W.cols.size, formatStorage(file.bytes)],
  ];
  return (
    <Card
      role="region"
      aria-label={fileTitle(file)}
      data-slot="photo-panel"
      className="gap-0 overflow-hidden p-3.5"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-muted">
        <FilePicture key={file.id} file={file} width={640} />
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={W.enlarge}
          className={cn(over, 'right-15')}
          onClick={onEnlarge}
        >
          <Maximize2Icon />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={W.close}
          className={cn(over, 'right-2')}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
      <div className="flex flex-col gap-1 px-0.5 pt-3.5 pb-3">
        <h3 className="text-lg leading-tight font-bold">{fileTitle(file)}</h3>
        <p className="text-sm font-medium tabular-nums">{fileLine(file)}</p>
        <p className="text-sm text-muted-foreground">{fileWhy(file)}</p>
      </div>
      <dl className="mb-4 flex flex-col px-0.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-h-10 items-center gap-3 border-t border-border">
            <dt className="w-24 shrink-0 text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <PhotoButtons file={file} actions={actions} />
    </Card>
  );
}

// The photos drawn on each side of the open one, so a swipe never shows an empty box.
const NEAR = 1;

/** One photo over the whole screen: swipe (or the arrows) for the next, with its buttons at the bottom. */
export function PhotoViewer({
  files,
  total,
  openId,
  actions,
  onMove,
  onClose,
}: {
  files: readonly StoredFile[];
  // Every photo in the list, for "12 of 930".
  total: number;
  // null while closed.
  openId: string | null;
  actions: PhotoActions;
  onMove: (id: string) => void;
  onClose: () => void;
}) {
  const at = files.findIndex((file) => file.id === openId);
  const file = files[at];
  return (
    <Dialog
      open={file !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {/* Always dark: photos read best on black, in both themes. */}
      <DialogContent
        showCloseButton={false}
        data-slot="photo-viewer"
        className="dark flex h-dvh max-w-none flex-col gap-0 rounded-none bg-background p-0 pt-safe pb-safe text-foreground ring-0 sm:max-w-none"
      >
        {file ? (
          <ViewerBody
            files={files}
            total={total}
            at={at}
            file={file}
            actions={actions}
            onMove={onMove}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ViewerBody({
  files,
  total,
  at,
  file,
  actions,
  onMove,
  onClose,
}: {
  files: readonly StoredFile[];
  total: number;
  at: number;
  file: StoredFile;
  actions: PhotoActions;
  onMove: (id: string) => void;
  onClose: () => void;
}) {
  const [api, setApi] = React.useState<CarouselApi>();
  const [startAt] = React.useState(at);

  const onSelect = React.useEffectEvent((index: number) => {
    const next = files[index];
    if (next && next.id !== file.id) onMove(next.id);
  });
  React.useEffect(() => {
    if (!api) return;
    const read = () => onSelect(api.selectedScrollSnap());
    api.on('select', read);
    return () => {
      api.off('select', read);
    };
  }, [api]);

  return (
    <>
      <div className="flex shrink-0 items-center gap-3 px-3 py-2.5">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="size-11 shrink-0 rounded-xl"
          aria-label={W.close}
          onClick={onClose}
        >
          <XIcon />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <DialogTitle className="truncate text-base leading-tight font-bold">
            {fileTitle(file)}
          </DialogTitle>
          <p className="truncate text-sm text-muted-foreground tabular-nums">
            {formatManila(file.uploadedAt, 'date')} · {formatStorage(file.bytes)}
          </p>
        </div>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
          {W.place(at + 1, total)}
        </span>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center">
        <Carousel
          setApi={setApi}
          opts={{ startIndex: startAt, duration: 20 }}
          aria-label={fileTitle(file)}
          className="w-full"
        >
          <CarouselContent className="ml-0">
            {files.map((slide, i) => (
              <CarouselItem
                key={slide.id}
                className="flex min-h-40 items-center justify-center px-4 py-2"
              >
                {Math.abs(i - at) <= NEAR ? (
                  <FilePicture
                    file={slide}
                    width={1080}
                    whole
                    className="max-h-vh-60 max-w-full rounded-xl"
                  />
                ) : null}
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="absolute left-4 hidden size-11 rounded-full md:inline-flex"
          aria-label={W.previous}
          disabled={at === 0}
          onClick={() => api?.scrollPrev()}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="absolute right-4 hidden size-11 rounded-full md:inline-flex"
          aria-label={W.next}
          disabled={at === files.length - 1}
          onClick={() => api?.scrollNext()}
        >
          <ChevronRightIcon />
        </Button>
      </div>

      <div className="mx-auto flex w-full max-w-lg shrink-0 flex-col gap-3 px-4 pt-3 pb-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium tabular-nums">{fileLine(file)}</p>
          <p className="text-sm text-muted-foreground">{fileWhy(file)}</p>
          <FileStatus file={file} className="pt-1" />
        </div>
        <PhotoButtons file={file} actions={actions} />
      </div>
    </>
  );
}
