import * as React from 'react';
import {
  FileQuestionIcon,
  PaletteIcon,
  QrCodeIcon,
  ReceiptIcon,
  UserIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, settingsWords, type StorageFolder, type StoredFile } from '@smartapp/core';
import { useFilePicture } from '@smartapp/data';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { orderPhotoSrc } from '@/app/orders/order-photo';

const FOLDER_ICON: Record<StorageFolder, LucideIcon> = {
  menu: UtensilsIcon,
  proofs: ReceiptIcon,
  look: PaletteIcon,
  qr: QrCodeIcon,
  profile: UserIcon,
  unused: FileQuestionIcon,
};

/**
 * A stored photo. A payment photo asks for its own 5-minute link (its bucket is private, T202); one that
 * has no picture shows what it is, and its amount.
 */
export function FilePicture({
  file,
  width,
  whole = false,
  className,
}: {
  file: StoredFile;
  // About how wide it is drawn, so a tile never downloads the big one.
  width: number;
  // The whole photo instead of a square cut.
  whole?: boolean | undefined;
  className?: string | undefined;
}) {
  const link = useFilePicture(file.folder === 'proofs' ? file.id : null);
  const src = link.data ?? orderPhotoSrc(file.ref, width);
  // The address that failed, so a fresh link is tried again.
  const [broken, setBroken] = React.useState<string | null>(null);
  if (file.folder === 'proofs' && link.isPending)
    return <Skeleton className={cn('size-full rounded-none', className)} />;
  if (src && src !== broken)
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setBroken(src)}
        className={cn(
          whole ? 'object-contain' : 'size-full object-cover',
          // A receipt's amount is near its top.
          !whole && file.folder === 'proofs' && 'object-top',
          className,
        )}
      />
    );
  const Icon = FOLDER_ICON[file.folder];
  return (
    <span
      role="img"
      aria-label={settingsWords.storage.library.noPicture}
      className={cn(
        'flex size-full flex-col items-center justify-center gap-1.5 bg-muted text-muted-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-6" />
      {file.amount !== null && width > 100 ? (
        <span className="text-sm font-bold text-foreground tabular-nums">
          {formatPeso(file.amount)}
        </span>
      ) : null}
    </span>
  );
}
