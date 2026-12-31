import * as React from 'react';
import {
  ExternalLinkIcon,
  LifeBuoyIcon,
  MessageCircleIcon,
  PhoneIcon,
  StoreIcon,
  XIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  type AdminShopDetail,
  type AdminShopRow,
} from '@smartapp/core';
import { errorCodeOf, useAdminShop } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { Tabs, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { env } from '@/app/env';
import { useNow } from '@/app/orders/use-now';
import { FlagBadge, ShopFace, ShopStateBadge, TestBadge } from './look.js';
import { PANEL_TABS, type PanelTab } from './search.js';
import { Activity } from './shop-activity.js';
import { ShopChat } from './shop-chat.js';
import { ShopDialogs, type Ask } from './shop-dialogs.js';
import { CheckNext, PaymentList } from './shop-money.js';
import { ShopOverview } from './shop-overview.js';

const A = adminWords;
const P = A.panel;
const D = adminDeskWords.panel;

export interface ShopPanelProps {
  shopId: string | undefined;
  seed: AdminShopRow | undefined;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  // Payments A (T132): once this shop's payment is checked, open the next one waiting.
  next?: { shopName: string; onOpen: () => void } | null;
  // Beside the list on a wide laptop (T253) instead of over the page.
  docked?: boolean | undefined;
}

/** The open shop's place beside a list on a wide laptop (T253): Shops and Payments share it. */
export function PanelDock({ children }: { children: React.ReactNode }) {
  return (
    <aside
      aria-label={adminDeskWords.messages.aboutShop}
      className="flex w-104 shrink-0 flex-col overflow-hidden rounded-2xl border bg-popover shadow-xs 2xl:w-120"
    >
      {children}
    </aside>
  );
}

/**
 * One shop (decision T88, redrawn in T253): docked beside the list on a wide laptop, a side sheet from
 * 768 px, a bottom drawer on phones, `?shop=` in the address. Overview starts with what the shop needs,
 * Messages is its chat at the newest line, then its payments and its log.
 */
export function ShopPanel({
  shopId,
  seed,
  tab,
  onTab,
  onClose,
  next = null,
  docked = false,
}: ShopPanelProps) {
  // Keep the last shop while the panel slides away.
  const [lastId, setLastId] = React.useState(shopId);
  if (shopId && shopId !== lastId) setLastId(shopId);
  const id = shopId ?? lastId ?? null;
  const query = useAdminShop(id);
  const detail = query.data && query.data.id === id ? query.data : undefined;
  const head: AdminShopRow | undefined = detail ?? (seed && seed.id === id ? seed : undefined);
  const now = useNow().getTime();
  const undoing = detail?.undo ? new Date(detail.undo.until).getTime() > now : false;
  const checkNext =
    next && detail && (undoing || !detail.pending) ? <CheckNext next={next} /> : null;
  const [ask, setAsk] = React.useState<Ask>(null);
  const chat = tab === 'billing' && detail !== undefined;

  const header = (
    <>
      <PanelHeader row={head} onClose={onClose} />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const picked = PANEL_TABS.find((t) => t === value);
          if (picked) onTab(picked);
        }}
        className="shrink-0 border-b px-4 pb-3"
      >
        <TabBar className="w-full">
          {PANEL_TABS.map((t) => (
            <TabBarItem key={t} value={t} className="flex-1 px-2">
              {D.tabs[t]}
              {t === 'billing' && detail && (detail.pending || unseen(detail)) ? (
                <span className="ml-1 size-2 rounded-full bg-warning" aria-hidden="true" />
              ) : null}
            </TabBarItem>
          ))}
        </TabBar>
      </Tabs>
    </>
  );

  let body: React.ReactNode;
  if (detail && chat) {
    body = <ShopChat key={detail.id} shop={detail} after={checkNext} className="px-4 pb-3" />;
  } else if (detail) {
    body = (
      // Another shop starts fresh at its top.
      <div key={detail.id} className="p-4">
        {tab === 'overview' ? (
          <ShopOverview shop={detail} onAsk={setAsk} onTab={onTab} />
        ) : tab === 'payments' ? (
          <PaymentList shop={detail} />
        ) : (
          <Activity entries={detail.activity} />
        )}
      </div>
    );
  } else if (query.isError) {
    body = (
      <div className="flex flex-col items-center gap-3 p-8 text-center">
        <p className="text-sm text-muted-foreground">
          {errorCodeOf(query.error) === 'not_found' ? A.notFound : A.loadError}
        </p>
        <Button variant="outline" className="h-11 md:h-9" onClick={() => void query.refetch()}>
          {A.tryAgain}
        </Button>
      </div>
    );
  } else {
    body = (
      <div className="space-y-3 p-4" aria-hidden="true">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    );
  }

  const footer =
    detail && tab === 'overview' && detail.stage !== 'closed' ? (
      <PanelFooter
        onOwner={() => setAsk('owner')}
        onMessage={() => onTab('billing')}
        phone={detail.ownerPhone}
      />
    ) : undefined;
  const dialogs = detail ? (
    <ShopDialogs
      key={`ask-${detail.id}`}
      shop={detail}
      ask={ask}
      onAsk={setAsk}
      onDeleted={onClose}
    />
  ) : null;

  if (docked)
    return (
      <section aria-label={head?.name ?? P.close} className="flex min-h-0 flex-1 flex-col">
        {header}
        {chat ? (
          <div className="flex min-h-0 flex-1 flex-col">{body}</div>
        ) : (
          <ScrollHint key={`${id}-${tab}`}>{body}</ScrollHint>
        )}
        {footer ? <div className="shrink-0 border-t px-4 py-3">{footer}</div> : null}
        {dialogs}
      </section>
    );
  return (
    <ResponsiveSheet
      open={shopId !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={head?.name ?? P.close}
      header={header}
      footer={footer}
      fill={chat}
    >
      {body}
      {dialogs}
    </ResponsiveSheet>
  );
}

const unseen = (shop: AdminShopDetail) =>
  shop.thread.some((m) => m.from === 'owner' && m.seenAt === null);

function PanelHeader({ row, onClose }: { row: AdminShopRow | undefined; onClose: () => void }) {
  return (
    <div className="flex shrink-0 items-start gap-3 px-4 pt-3 pb-3">
      {row ? (
        <ShopFace name={row.name} className="size-12" />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <StoreIcon className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {row ? (
          <>
            <h2 className="truncate text-lg leading-tight font-bold">{row.name}</h2>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {[row.ownerName, row.city].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <ShopStateBadge row={row} />
              {row.isTest ? <TestBadge /> : null}
              {row.flags.map((f) => (
                <FlagBadge key={f} flag={f} />
              ))}
            </div>
          </>
        ) : (
          <Skeleton className="h-12 w-48" />
        )}
      </div>
      <div className="-mt-1 -mr-2 flex shrink-0 items-center">
        {row ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 text-muted-foreground"
            aria-label={P.openShop}
            title={P.openShop}
            nativeButton={false}
            render={
              <a
                href={`${env.VITE_STOREFRONT_URL}/${row.slug}`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <ExternalLinkIcon />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={P.close}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
    </div>
  );
}

/** Always in reach: help the owner in their own dashboard, write to them, or call. */
function PanelFooter({
  onOwner,
  onMessage,
  phone,
}: {
  onOwner: () => void;
  onMessage: () => void;
  phone: string | null;
}) {
  return (
    <div className="flex gap-2">
      <Button className="h-11 flex-1 gap-1.5 font-semibold md:h-10" onClick={onOwner}>
        <LifeBuoyIcon aria-hidden="true" />
        {P.openAsOwner}
      </Button>
      <Button variant="outline" className="h-11 gap-1.5 md:h-10" onClick={onMessage}>
        <MessageCircleIcon aria-hidden="true" />
        {D.message}
      </Button>
      {phone ? (
        <Button
          variant="outline"
          size="icon"
          className="size-11 md:size-10"
          aria-label={D.call}
          title={D.call}
          nativeButton={false}
          render={<a href={`tel:${phone}`} />}
        >
          <PhoneIcon />
        </Button>
      ) : null}
    </div>
  );
}
