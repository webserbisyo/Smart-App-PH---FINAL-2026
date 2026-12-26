'use client';

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeftIcon,
  KeyRoundIcon,
  MailIcon,
  MapPinIcon,
  PlusIcon,
  RotateCwIcon,
  UserIcon,
} from 'lucide-react';
import {
  defaultAddress,
  formatPhPhone,
  MEMBER_ADDRESSES_MAX,
  myDetailsWords,
  normalisePhPhone,
  words,
  type CustomerAddress,
} from '@smartapp/core';
import { useHydrated, useMyAccount, useMyLogin } from '@smartapp/data';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useShop } from '../../shell/components/shop-context';
import type { Sheet } from './my-details-sheet';

const W = myDetailsWords;
const A = words.account;

// The sheet and its forms load when one is opened (the JS budget).
const DetailsSheet = lazy(() =>
  import('./my-details-sheet').then((m) => ({ default: m.DetailsSheet })),
);

const CARD =
  'flex flex-col divide-y divide-border/60 overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-foreground/8';

function Row({
  icon,
  title,
  children,
  action,
  label,
  onOpen,
}: {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action: string;
  label: string;
  onOpen: () => void;
}) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">
      {icon}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium break-words">{title}</span>
        {children}
      </div>
      <Button
        type="button"
        variant="outline"
        aria-label={label}
        onClick={onOpen}
        className="h-11 shrink-0 rounded-full px-4"
      >
        {action}
      </Button>
    </div>
  );
}

const ICON = 'size-5 shrink-0 text-shop-10-text';
const QUIET = 'text-sm break-words text-muted-foreground';

/**
 * Account › Edit details (T217): what the shop knows about a member, each with its own Change. Name and
 * mobile, email, PIN, then the delivery addresses checkout can start from.
 */
export function MyDetailsScreen() {
  const { slug, shop } = useShop();
  const router = useRouter();
  const hydrated = useHydrated();
  const account = useMyAccount(slug);
  const member = account.data;
  const login = useMyLogin(slug, Boolean(member));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // Kept while the sheet slides away, so it never empties first.
  const [open, setOpen] = useState(false);

  const signedOut = hydrated && account.isSuccess && !member;
  useEffect(() => {
    if (signedOut) router.replace(`/${slug}/login`);
  }, [signedOut, router, slug]);

  function show(next: Sheet) {
    setSheet(next);
    setOpen(true);
  }

  const heading = (
    <div className="flex flex-col gap-1">
      <Button
        nativeButton={false}
        variant="ghost"
        render={<Link href={`/${slug}/account`} />}
        className="-ml-3 h-11 self-start rounded-full px-3"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {W.back}
      </Button>
      <h1 className="text-2xl font-bold tracking-tight">{W.title}</h1>
      <p className="text-sm text-muted-foreground">{W.intro}</p>
    </div>
  );
  const page = 'mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6';

  if (hydrated && ((!member && account.isError) || (!login.data && login.isError))) {
    return (
      <div className={page}>
        {heading}
        <Alert variant="warning">
          <RotateCwIcon aria-hidden="true" />
          <AlertTitle>{A.errorTitle}</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              onClick={() => {
                void account.refetch();
                if (member) void login.refetch();
              }}
              className="h-11 rounded-full px-4"
            >
              {A.tryAgain}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!hydrated || !member || !login.data) {
    return (
      <div className={page}>
        {heading}
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    );
  }

  const phone = normalisePhPhone(member.phone);
  const saved = member.addresses;
  const first = defaultAddress(saved);
  const delivers = shop.storefront.orderTypes.includes('delivery');
  const areaOf = (place: CustomerAddress) =>
    shop.storefront.delivery.zones.find((z) => z.id === place.zoneId)?.name;
  return (
    <div className={page}>
      {heading}
      <section aria-label={A.details} className={CARD}>
        <Row
          icon={<UserIcon aria-hidden="true" className={ICON} />}
          title={member.name}
          action={W.change}
          label={`${W.change}: ${W.detailsTitle}`}
          onOpen={() => show({ kind: 'name' })}
        >
          <span className={`${QUIET} tabular`}>
            {phone.ok ? formatPhPhone(phone.e164) : member.phone}
          </span>
        </Row>
        <Row
          icon={<MailIcon aria-hidden="true" className={ICON} />}
          title={W.email}
          action={member.email ? W.change : W.add}
          label={W.emailTitle[member.email ? 'change' : 'add']}
          onOpen={() => show({ kind: 'email' })}
        >
          <span className={QUIET}>{member.email ?? W.emailNone}</span>
        </Row>
        <Row
          icon={<KeyRoundIcon aria-hidden="true" className={ICON} />}
          title={W.pin}
          action={login.data.hasPin ? W.change : W.add}
          label={W.pinTitle[login.data.hasPin ? 'change' : 'add']}
          onOpen={() => show({ kind: 'pin' })}
        >
          <span className={QUIET}>{login.data.hasPin ? W.pinSet : W.pinNone}</span>
        </Row>
      </section>

      {delivers || saved.length > 0 ? (
        <section aria-labelledby="my-addresses" className="flex flex-col gap-3 pt-2">
          <h2 id="my-addresses" className="text-lg font-bold">
            {W.addresses}
          </h2>
          {saved.length > 0 ? (
            <div className={CARD}>
              {[...saved].reverse().map((place) => (
                <Row
                  key={place.id}
                  icon={<MapPinIcon aria-hidden="true" className={ICON} />}
                  title={place.addressLine}
                  action={words.checkout.editDetails}
                  label={W.edit(place.addressLine)}
                  onOpen={() => show({ kind: 'address', place })}
                >
                  <span className={QUIET}>
                    {[place.houseNo, place.floor, place.landmark, areaOf(place)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {place === first ? (
                    <Badge variant="outline" size="lg" radius="full" className="mt-1 self-start">
                      {W.isDefault}
                    </Badge>
                  ) : null}
                </Row>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{W.addressesNone}</p>
          )}
          {saved.length >= MEMBER_ADDRESSES_MAX ? (
            <p className="text-sm text-muted-foreground">{W.addressFull}</p>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => show({ kind: 'address', place: null })}
              className="h-12 gap-2 rounded-full text-base"
            >
              <PlusIcon aria-hidden="true" className="size-5" />
              {W.addressAdd}
            </Button>
          )}
        </section>
      ) : null}

      {sheet ? (
        <Suspense>
          <DetailsSheet
            slug={slug}
            shop={shop}
            member={member}
            login={login.data}
            sheet={sheet}
            open={open}
            onOpenChange={setOpen}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
