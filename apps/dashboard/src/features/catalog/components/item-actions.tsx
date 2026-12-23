import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  actionWords,
  catalogWords,
  errorWords,
  type Availability,
  type OwnerItem,
} from '@smartapp/core';
import {
  useBulkSetSoldOut,
  useRemoveItem,
  useSaveItem,
  useSetItemStatus,
  errorCodeOf,
} from '@smartapp/data';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { notify } from '@smartapp/ui/compositions/notify';
import { draftOf } from '@/app/catalog/draft-of';

export interface ItemActions {
  edit: (item: OwnerItem) => void;
  duplicate: (item: OwnerItem) => void;
  setVisible: (item: OwnerItem, visible: boolean) => void;
  /** One tap (T194): on, sold out for today (back at the next opening), or off until the owner says so. */
  setAvailability: (item: OwnerItem, availability: Availability) => void;
  setFeatured: (item: OwnerItem, featured: boolean) => void;
  archive: (item: OwnerItem) => void;
  remove: (item: OwnerItem) => void;
  restore: (item: OwnerItem) => void;
}

function showError(err: unknown) {
  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
}

/**
 * Every single-item action of the Menu list in one place, so the list row, the grid card and the
 * table behave the same. Render `dialogs` once next to the list.
 */
export function useItemActions(): { actions: ItemActions; dialogs: React.ReactNode } {
  const navigate = useNavigate();
  const setStatus = useSetItemStatus();
  const setSoldOutMany = useBulkSetSoldOut();
  const removeItem = useRemoveItem();
  const saveItem = useSaveItem();
  const [deleteTarget, setDeleteTarget] = React.useState<OwnerItem | null>(null);
  const deleteAction = useAsyncAction();

  // "Today" comes back at the shop's next opening (the server reads its hours); the other stays off.
  const mark = (item: OwnerItem, availability: Availability) =>
    setSoldOutMany.mutate(
      { items: item.variants.map((v) => ({ variantId: v.id, availability, soldOutUntil: null })) },
      {
        onError: showError,
        // Selling out is easy to tap by mistake, so the toast can undo it.
        onSuccess: () => {
          if (availability !== 'sold_out_today') return;
          notify({
            title: catalogWords.nowSoldOut(item.name),
            tone: 'success',
            action: {
              label: catalogWords.undo,
              onClick: () =>
                setSoldOutMany.mutate({
                  items: item.variants.map((v) => ({
                    variantId: v.id,
                    availability: v.availability,
                    soldOutUntil: v.soldOutUntil,
                  })),
                }),
            },
          });
        },
      },
    );

  const actions: ItemActions = {
    edit: (item) => {
      void navigate({ to: '/catalog/$itemId', params: { itemId: item.id } });
    },
    duplicate: (item) => {
      void navigate({ to: '/catalog/new', search: { from: item.id } });
    },
    setVisible: (item, visible) => {
      const previous = item.status;
      setStatus.mutate(
        { id: item.id, status: visible ? 'active' : 'hidden' },
        {
          onError: showError,
          // The change shows on the row, but Hide is in a menu, so the toast confirms it and offers Undo.
          onSuccess: () =>
            notify({
              title: visible
                ? catalogWords.itemShown(item.name)
                : catalogWords.itemHidden(item.name),
              tone: 'success',
              action: {
                label: catalogWords.undo,
                onClick: () => setStatus.mutate({ id: item.id, status: previous }),
              },
            }),
        },
      );
    },
    setAvailability: mark,
    setFeatured: (item, featured) =>
      saveItem.mutate(
        { id: item.id, draft: { ...draftOf(item), featured } },
        { onError: showError },
      ),
    archive: (item) => {
      const previous = item.status;
      setStatus.mutate(
        { id: item.id, status: 'archived' },
        {
          onError: showError,
          onSuccess: () =>
            notify({
              title: catalogWords.itemArchived(item.name),
              tone: 'success',
              action: {
                label: catalogWords.undo,
                onClick: () => setStatus.mutate({ id: item.id, status: previous }),
              },
            }),
        },
      );
    },
    remove: (item) => setDeleteTarget(item),
    // A restored item comes back hidden, so it never reaches customers by surprise (decision T43).
    restore: (item) => {
      setStatus.mutate(
        { id: item.id, status: 'hidden' },
        {
          onError: showError,
          onSuccess: () =>
            notify({
              title: catalogWords.itemRestored(item.name),
              tone: 'success',
              action: {
                label: catalogWords.showNow,
                onClick: () =>
                  setStatus.mutate({ id: item.id, status: 'active' }, { onError: showError }),
              },
            }),
        },
      );
    },
  };

  const forever = deleteTarget?.status === 'archived';
  const handleDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    try {
      await deleteAction.run(() => removeItem.mutateAsync({ id: target.id }));
      setDeleteTarget(null);
      notify({ title: catalogWords.itemDeleted(target.name), tone: 'success' });
    } catch (err: unknown) {
      setDeleteTarget(null);
      showError(err);
    }
  };

  const dialogs = (
    <AlertDialog
      open={deleteTarget !== null}
      onOpenChange={(open) => {
        if (!open) setDeleteTarget(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {forever
              ? catalogWords.deleteForeverTitle(deleteTarget?.name ?? '')
              : catalogWords.deleteItemTitle(deleteTarget?.name ?? '')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {forever ? catalogWords.deleteForeverDescription : catalogWords.deleteItemDescription}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 md:h-9">{catalogWords.cancel}</AlertDialogCancel>
          <AsyncButton
            variant="destructive"
            className="h-11 font-semibold md:h-9"
            status={deleteAction.status}
            busyLabel={actionWords.deleting}
            doneLabel={actionWords.deleted}
            onClick={() => void handleDelete()}
          >
            {forever ? catalogWords.deleteForever : catalogWords.delete}
          </AsyncButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { actions, dialogs };
}
