import { DownloadIcon, ShieldCheckIcon, TriangleAlertIcon } from 'lucide-react';
import {
  errorWords,
  formatStorage,
  ofArchivedItem,
  settingsWords,
  type StoredFile,
} from '@smartapp/core';
import { errorCodeOf, useCleanupPreview, useDeleteStoredFiles } from '@smartapp/data';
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
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { Notice } from '@/app/notice';
import { useOnlineStatus } from '@/app/use-online-status';
import { totalBytes } from './file-text.js';

const S = settingsWords.storage;
const W = S.library;
// The API takes up to 500 photos at a time.
const BATCH = 500;

/**
 * Asks before any delete: how many, how much space, what stays, and whether the payment photos are in a
 * saved copy (T66). `files` holds only photos that may go; null while closed.
 */
export function DeletePhotos({
  files,
  onClose,
  onDeleted,
  onSaveCopy,
}: {
  files: readonly StoredFile[] | null;
  onClose: () => void;
  onDeleted: () => void;
  onSaveCopy: () => void;
}) {
  const remove = useDeleteStoredFiles();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const list = files ?? [];
  const bytes = totalBytes(list);
  const hasProofs = list.some((file) => file.folder === 'proofs');
  // Only its "is there a saved copy" is read: the photos to delete are the picked ones.
  const saved = useCleanupPreview(hasProofs ? 'old_proofs' : null);

  const onConfirm = async () => {
    const ids = list.map((file) => file.id);
    try {
      await action.run(async () => {
        for (let i = 0; i < ids.length; i += BATCH)
          await remove.mutateAsync({ ids: ids.slice(i, i + BATCH) });
      });
      notify({ title: W.deleted(ids.length, formatStorage(bytes)), tone: 'success' });
      onDeleted();
    } catch (error) {
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };

  return (
    <AlertDialog
      open={files !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{W.deleteTitle(list.length)}</AlertDialogTitle>
          <AlertDialogDescription>
            {[
              W.deleteBody(formatStorage(bytes)),
              hasProofs ? W.deleteProofs : null,
              list.some(ofArchivedItem) ? W.deleteArchived : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {saved.data ? (
          <Notice
            tone={saved.data.savedCopy ? 'info' : 'warning'}
            icon={
              saved.data.savedCopy ? (
                <ShieldCheckIcon className="size-4" />
              ) : (
                <TriangleAlertIcon className="size-4" />
              )
            }
          >
            {saved.data.savedCopy ? (
              S.hasCopy
            ) : (
              <span className="flex flex-col items-start gap-2">
                {S.noCopy}
                {/* In the warning, not the footer: three buttons don't fit the dialog's width (T93). */}
                <Button variant="outline" className="h-11 bg-card md:h-9" onClick={onSaveCopy}>
                  <DownloadIcon />
                  {S.saveCopyFirst}
                </Button>
              </span>
            )}
          </Notice>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 md:h-9">{S.cancel}</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            status={action.status}
            busyLabel={W.delete}
            doneLabel={W.delete}
            disabled={!online || list.length === 0}
            className="h-11 font-semibold md:h-9"
            onClick={() => void onConfirm()}
          >
            {W.deleteMany(list.length)}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
