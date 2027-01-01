import type { AdminShopDetail } from '@smartapp/core';
import {
  CloseShopDialog,
  DeleteShopDialog,
  ExtraDaysDialog,
  NotYetDialog,
  OpenAsOwnerDialog,
  RecordPaymentDialog,
  SetPlanDialog,
} from './dialogs.js';
import { ShopLinkAdminDialog } from './shop-link-admin.js';
import { GoLiveDialog } from './go-live.js';

export type Ask =
  | 'approve'
  | 'extra'
  | 'record'
  | 'pro'
  | 'starter'
  | 'close'
  | 'delete'
  | 'owner'
  | 'link'
  | 'not_yet'
  | null;

/** Every question a shop's panel can ask, in one place, so its cards and its bottom bar open the same ones. */
export function ShopDialogs({
  shop,
  ask,
  onAsk,
  onDeleted,
}: {
  shop: AdminShopDetail;
  ask: Ask;
  onAsk: (ask: Ask) => void;
  onDeleted: () => void;
}) {
  const of = (id: Exclude<Ask, null>) => ({
    shop,
    open: ask === id,
    onOpenChange: (open: boolean) => onAsk(open ? id : null),
  });
  return (
    <>
      <GoLiveDialog
        shopId={shop.id}
        shopName={shop.name}
        open={ask === 'approve'}
        onOpenChange={(open) => onAsk(open ? 'approve' : null)}
      />
      <ExtraDaysDialog {...of('extra')} />
      <RecordPaymentDialog {...of('record')} />
      <SetPlanDialog
        shop={shop}
        tier={ask === 'pro' || ask === 'starter' ? ask : null}
        onOpenChange={(open) => (open ? undefined : onAsk(null))}
      />
      <CloseShopDialog {...of('close')} />
      <DeleteShopDialog {...of('delete')} onDeleted={onDeleted} />
      <OpenAsOwnerDialog {...of('owner')} />
      <ShopLinkAdminDialog {...of('link')} />
      <NotYetDialog {...of('not_yet')} />
    </>
  );
}
