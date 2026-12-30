import * as React from 'react';
import {
  asapChoice,
  firstOpenDay,
  formatPeso,
  imageUrl,
  manilaDate,
  nextOpenSlot,
  paymentLabel,
  resolvePaymentOptions,
  scheduleDays,
  type Storefront,
  type WhenMode,
} from '@smartapp/core';
import { useNow, useStorefront } from '@smartapp/data';
import { Card } from '@smartapp/ui/components/card';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AreaChoice } from '@smartapp/ui/compositions/area-choice';
import { HoursList } from '@smartapp/ui/compositions/hours-list';
import { MembersPill } from '@smartapp/ui/compositions/members-pill';
import { OpenStateChip } from '@smartapp/ui/compositions/open-state-chip';
import { PayChoice } from '@smartapp/ui/compositions/pay-choice';
import { PayQrCard } from '@smartapp/ui/compositions/pay-qr-card';
import { ShopHead } from '@smartapp/ui/compositions/shop-head';
import { ShopInfoView } from '@smartapp/ui/compositions/shop-info-view';
import { SlotMonth } from '@smartapp/ui/compositions/slot-month';
import { TransferDetails } from '@smartapp/ui/compositions/transfer-details';
import { WhenCards, WhenTimes } from '@smartapp/ui/compositions/when-choice';
import { env } from '@/app/env';
import { ShopLookTheme } from '@/app/shop-look';
import { KitSection } from './kit-section.js';
import { useKitShop } from './kit-shop.js';

const ORIGIN = env.VITE_STOREFRONT_URL;
const SAMPLE_TOTAL = 34500;

function WhenDemo({ storefront: sf, now }: { storefront: Storefront; now: string }) {
  const schedule = scheduleDays(sf, [], [], { slotCounts: {}, itemCounts: {} }, now);
  const [mode, setMode] = React.useState<WhenMode>('schedule');
  const [picked, setPicked] = React.useState<{ day: string; at: string | null } | null>(null);
  const at = picked ? picked.at : nextOpenSlot(schedule, now);
  return (
    <Card className="gap-4 p-4 text-foreground">
      <WhenCards
        storefront={sf}
        type="pickup"
        now={now}
        asap={asapChoice(sf, schedule, now)}
        noticeItemName={null}
        mode={mode}
        onModeChange={setMode}
        idPrefix="kit-when"
      />
      {mode === 'schedule' ? (
        <WhenTimes
          schedule={schedule}
          type="pickup"
          now={now}
          day={picked?.day ?? (at ? manilaDate(at) : firstOpenDay(schedule))}
          at={at}
          onDayChange={(day) => setPicked({ day, at: null })}
          onTimeChange={(time) => setPicked({ day: manilaDate(time), at: time })}
          month={SlotMonth}
        />
      ) : null}
    </Card>
  );
}

function PayDemo({ storefront: sf }: { storefront: Storefront }) {
  const options = resolvePaymentOptions(sf, 'pickup', SAMPLE_TOTAL, null);
  const [picked, setPicked] = React.useState<string | null>(null);
  const current =
    options.find((o) => o.accountId === picked) ??
    options.find((o) => o.method === 'gcash') ??
    options[0];
  const account = sf.payments.find((p) => p.id === current?.accountId);
  return (
    <Card className="gap-4 p-4 text-foreground">
      <PayChoice
        options={options}
        selected={current?.accountId ?? null}
        onSelect={(option) => setPicked(option.accountId)}
        paidAhead={false}
        idPrefix="kit-pay"
      />
      {account && account.accountName ? (
        <TransferDetails
          account={account}
          total={SAMPLE_TOTAL}
          downpayment={null}
          orderType="pickup"
          qr={
            account.qr ? (
              <PayQrCard
                src={imageUrl(account.qr, 640, ORIGIN)}
                method={paymentLabel(account)}
                accountName={account.accountName}
                amount={formatPeso(SAMPLE_TOTAL)}
                shopName={sf.info.name}
                sample={account.sample}
                onZoom={() => undefined}
                phone
              />
            ) : null
          }
        />
      ) : null}
    </Card>
  );
}

function AreaDemo({ zones }: { zones: Storefront['delivery']['zones'] }) {
  const [zone, setZone] = React.useState<string | null>(null);
  return (
    <Card className="p-4 text-foreground">
      <AreaChoice zones={zones} value={zone} onValueChange={setZone} idPrefix="kit-area" />
    </Card>
  );
}

/** A phone's width beside the others, in the picked shop's own look. */
function ShopBox({ children }: { children: (sf: Storefront, now: string) => React.ReactNode }) {
  const { slug } = useKitShop();
  const sf = useStorefront(slug).data?.storefront;
  const now = useNow();
  return (
    <div className="max-w-sm">
      {sf && now ? (
        <ShopLookTheme look={sf.look}>{children(sf, now)}</ShopLookTheme>
      ) : (
        <Skeleton className="h-64 w-full rounded-2xl" />
      )}
    </div>
  );
}

/** What customers see, drawn once for the shop's app and for the previews in Settings (T229). */
export function ShopPartSections() {
  return (
    <>
      <KitSection
        title="Shop info"
        library="composition (Shop Cover, Shop Logo, Contact Tiles, Avatar Group)"
        path="packages/ui/src/compositions/shop-info-view.tsx, shop-head.tsx, members-pill.tsx"
        usedIn="storefront Shop info sheet and Home, Settings › Shop preview (T229)"
      >
        <ShopBox>
          {(sf, now) => (
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground">
                <ShopInfoView storefront={sf} now={now} origin={ORIGIN} preview />
              </div>
              <Card className="gap-10 overflow-hidden py-0 pb-4">
                <ShopHead storefront={sf} size="card" origin={ORIGIN} />
                <div className="px-4">
                  <MembersPill slug={sf.slug} count={sf.membersCount} origin={ORIGIN} />
                </div>
              </Card>
            </div>
          )}
        </ShopBox>
      </KitSection>
      <KitSection
        title="Open now and the week"
        library="composition (Badge)"
        path="packages/ui/src/compositions/open-state-chip.tsx, hours-list.tsx"
        usedIn="storefront Shop info sheet and top bar, Settings › Hours preview (T229)"
      >
        <ShopBox>
          {(sf, now) => (
            <Card className="gap-3 p-4 text-foreground">
              <OpenStateChip storefront={sf} now={now} />
              <HoursList storefront={sf} now={now} />
            </Card>
          )}
        </ShopBox>
      </KitSection>
      <KitSection
        title="When picker"
        library="composition (Radio Group, Slot Month, Slot Time Columns)"
        path="packages/ui/src/compositions/when-choice.tsx"
        usedIn="storefront How and where sheet, Settings › Ordering preview (T229)"
      >
        <ShopBox>{(sf, now) => <WhenDemo storefront={sf} now={now} />}</ShopBox>
      </KitSection>
      <KitSection
        title="Ways to pay"
        library="composition (Radio Group, Copy Button)"
        path="packages/ui/src/compositions/pay-choice.tsx, transfer-details.tsx, pay-qr-card.tsx"
        usedIn="storefront checkout and receipt, Settings › Payments preview (T229)"
      >
        <ShopBox>{(sf) => <PayDemo storefront={sf} />}</ShopBox>
      </KitSection>
      <KitSection
        title="Delivery areas"
        library="composition (Radio Group)"
        path="packages/ui/src/compositions/area-choice.tsx"
        usedIn="storefront How and where sheet, Settings › Delivery preview (T229)"
      >
        <ShopBox>{(sf) => <AreaDemo zones={sf.delivery.zones} />}</ShopBox>
      </KitSection>
    </>
  );
}
