import * as React from 'react';
import { errorWords, shopLinkWords, type AdminShopDetail } from '@smartapp/core';
import { errorCodeOf, useSetShopLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FieldError } from '@smartapp/ui/components/field';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ShopLinkField, useSlugTry } from '@/app/shop-link-field';
import { shopLinkText } from '@/app/shop-link';
import { useOnlineStatus } from '@/app/use-online-status';

const W = shopLinkWords;

/** A shop's link, changed by the founder for an owner who asks (T263): no wait, and the old one still works. */
export function ShopLinkAdminDialog({
  shop,
  open,
  onOpenChange,
}: {
  shop: AdminShopDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={W.admin.title}
      description={W.admin.line(shop.name)}
      scroll
    >
      {open ? <LinkForm shop={shop} onClose={() => onOpenChange(false)} /> : null}
    </ResponsiveDialog>
  );
}

function LinkForm({ shop, onClose }: { shop: AdminShopDetail; onClose: () => void }) {
  const use = useSlugTry(shop.slug, shop.oldSlugs);
  const setLink = useSetShopLink();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!use.ready || !online || action.busy) return;
        setError(null);
        void action
          .run(async () => {
            const next = await setLink.mutateAsync({ shopId: shop.id, slug: use.slug });
            notify({ title: W.admin.saved(shopLinkText(next.slug)), tone: 'success' });
            onClose();
          })
          .catch((err: unknown) => setError(errorWords(errorCodeOf(err))));
      }}
    >
      <div className="flex flex-col gap-4">
        <ShopLinkField id="admin-shop-link" label={W.admin.field} use={use} />
        <p className="text-sm text-muted-foreground">{W.admin.keeps}</p>
        {shop.oldSlugs.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold">{W.admin.oldLinks}</p>
            <ul className="flex flex-col gap-1 text-sm break-all text-muted-foreground">
              {shop.oldSlugs.map((slug) => (
                <li key={slug}>{shopLinkText(slug)}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}
      </div>
      <ResponsiveDialogFooter>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={onClose}>
            {W.cancel}
          </Button>
          <AsyncButton
            type="submit"
            status={action.status}
            busyLabel={W.saving}
            doneLabel={W.save}
            disabled={!online || !use.ready}
            className="h-11 font-semibold md:h-9"
          >
            {W.save}
          </AsyncButton>
        </div>
      </ResponsiveDialogFooter>
    </form>
  );
}
