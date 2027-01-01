import { LinkIcon } from 'lucide-react';
import { shopLinkWords } from '@smartapp/core';
import { useShopLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { useCan } from './me.js';
import { useChangeLink } from './shell/change-link.js';
import { SHOP_LINK_FRAME } from './shop-link.js';

const W = shopLinkWords;

/** True for someone who may change this shop's link: never a sample shop's, never a cashier. */
export function useMayChangeLink(): boolean {
  const owner = useCan('settings:manage');
  const link = useShopLink(owner);
  return owner && link.data?.fixed === false;
}

/** The link as people read it: on a narrow phone it breaks before the domain, never inside a word. */
export function LinkText({ slug }: { slug: string }) {
  return (
    <span className="wrap-anywhere">
      {SHOP_LINK_FRAME.before}
      {slug}
      <wbr />
      {SHOP_LINK_FRAME.after}
    </span>
  );
}

/** The link with its Change button (T263): on Home while the shop sets up, before anything is printed. */
export function ShopLinkRow({
  slug,
  onChange,
  className,
}: {
  slug: string;
  onChange: () => void;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card py-2 pr-2 pl-3 text-left',
        className,
      )}
    >
      <LinkIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-muted-foreground">{W.yours}</span>
        <span className="text-sm font-semibold text-foreground">
          <LinkText slug={slug} />
        </span>
      </div>
      <Button
        type="button"
        variant="secondary"
        className="h-11 shrink-0 px-3 font-semibold md:h-9"
        aria-label={W.change}
        onClick={onChange}
      >
        {W.short}
      </Button>
    </div>
  );
}

/** Beside the QR codes: the last look before anything is printed (T263). */
export function CheckLinkLine({
  onChange,
  className,
}: {
  onChange?: (() => void) | undefined;
  className?: string | undefined;
}) {
  const may = useMayChangeLink();
  const change = useChangeLink();
  if (!may) return null;
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <p className="text-sm text-muted-foreground">{W.beforePrint}</p>
      <Button
        type="button"
        variant="secondary"
        className="h-11 shrink-0 px-3 font-semibold md:h-9"
        onClick={onChange ?? change}
      >
        {W.change}
      </Button>
    </div>
  );
}
