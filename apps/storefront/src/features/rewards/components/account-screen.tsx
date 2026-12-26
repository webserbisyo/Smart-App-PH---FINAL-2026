'use client';

import { lazy, Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronRightIcon,
  GiftIcon,
  LogOutIcon,
  ReceiptTextIcon,
  RotateCwIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  UserPenIcon,
} from 'lucide-react';
import {
  artPath,
  myDetailsWords,
  shopErrorWords,
  formatManila,
  formatPhPhone,
  normalisePhPhone,
  words,
} from '@smartapp/core';
import {
  errorCodeOf,
  useHydrated,
  useMyAccount,
  useMyPicture,
  useSignOutCustomer,
} from '@smartapp/data';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { EmptyState } from '@smartapp/ui/compositions/empty-state';
import { notify } from '@smartapp/ui/compositions/notify';
import { HomeStampCard } from '../../home/components/home-stamp-card';
import { useShop } from '../../shell/components/shop-context';
import { useLaterPart } from '../../shell/use-when-idle';
import { AvatarPicker } from './avatar-picker';
import { LoginLink } from './login-link';

const W = words.account;

// The confirm (Base UI alert dialog) loads when the page is idle or Sign out is touched (decision R49).
const SignOutConfirm = lazy(() =>
  import('./sign-out-confirm').then((m) => ({ default: m.SignOutConfirm })),
);
// Notifications and News from the shop (T106) load after the page, like the confirm.
const AccountNews = lazy(() =>
  import('../../news/account-news').then((m) => ({ default: m.AccountNews })),
);
const SIGN_OUT_ID = 'account-sign-out';
const SIGN_OUT_CLASS = 'h-12 gap-2 rounded-full text-base text-destructive-text';
const ROW = 'flex min-h-14 items-center gap-3 px-4 py-3 sm:px-5';

/**
 * Account (T12): the member's picture (tap to change it, decisions R23, R24), details and code,
 * shortcuts to Rewards and My orders, the privacy notice with how to delete your data (ask the shop),
 * and Sign out with a confirm (c-alert-dialog-2).
 */
export function AccountScreen() {
  const { slug, shop } = useShop();
  const router = useRouter();
  const account = useMyAccount(slug);
  // Loading look until the page is awake, so it always matches the server's copy (T110).
  const hydrated = useHydrated();
  const signOut = useSignOutCustomer();
  const confirm = useLaterPart();
  const member = account.data;
  const avatar = useMyPicture(slug, member);
  const stampsOn = shop.storefront.stampCard.status !== 'off';

  if (!hydrated || account.isPending) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6" aria-hidden="true">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-3xl" />
      </div>
    );
  }

  // Not known yet is not signed out (T199): a member with a bad connection never sees Join.
  if (!member && account.isError) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
        <h1 id="account-title" className="text-2xl font-bold tracking-tight">
          {W.title}
        </h1>
        <Alert variant="warning" id="account-error">
          <RotateCwIcon aria-hidden="true" />
          <AlertTitle>{W.errorTitle}</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              onClick={() => void account.refetch()}
              className="h-11 rounded-full px-4"
            >
              {W.tryAgain}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // Signed out with the stamp card on (T77 part 7): the card itself, with the welcome stamp and Join,
  // is the reason to join, so it shows instead of a bare empty page.
  if (!member && stampsOn) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
        <div className="flex flex-col gap-1">
          <h1 id="account-title" className="text-2xl font-bold tracking-tight">
            {W.title}
          </h1>
          <p className="text-sm text-muted-foreground">{W.guestBody}</p>
        </div>
        <div id="account-guest">
          <HomeStampCard slug={slug} stampCard={shop.storefront.stampCard} />
        </div>
        <LoginLink slug={slug} className="-mt-2" />
      </div>
    );
  }

  if (!member) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
        <h1 id="account-title" className="text-2xl font-bold tracking-tight">
          {W.title}
        </h1>
        <EmptyState
          id="account-guest"
          art={artPath('gift')}
          title={W.guestTitle}
          description={W.guestBody}
          action={
            <Button
              nativeButton={false}
              render={<Link href={`/${slug}/join`} />}
              className="h-11 rounded-full bg-shop-10 px-6 text-shop-10-foreground hover:bg-shop-10-hover"
            >
              {W.join}
            </Button>
          }
        >
          <LoginLink slug={slug} className="-mt-2" />
        </EmptyState>
      </div>
    );
  }

  function handleSignOut() {
    signOut.mutate(undefined, {
      onSuccess: () => {
        notify({ title: W.signedOut, tone: 'success' });
        router.push(`/${slug}`);
      },
      onError: (error) => notify({ title: shopErrorWords(errorCodeOf(error)), tone: 'error' }),
    });
  }

  const signOutLabel = (
    <>
      <LogOutIcon aria-hidden="true" className="size-5" />
      {W.signOut}
    </>
  );
  // Looks and reads the same as the confirm's own button; a tap asks as soon as it arrives.
  const signOutStandIn = (
    <Button
      id={SIGN_OUT_ID}
      variant="outline"
      className={SIGN_OUT_CLASS}
      aria-haspopup="dialog"
      {...confirm.standIn}
    >
      {signOutLabel}
    </Button>
  );

  const phone = normalisePhPhone(member.phone);
  const details = [
    // A member the shop added may have no email yet (T216).
    ...(member.email ? [{ label: W.email, value: member.email }] : []),
    { label: W.mobile, value: phone.ok ? formatPhPhone(phone.e164) : member.phone },
    { label: W.memberCode, value: member.memberCode },
    { label: W.since, value: formatManila(member.joinedAt, 'date') },
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
      <h1 id="account-title" className="text-2xl font-bold tracking-tight">
        {W.title}
      </h1>

      <section
        aria-label={W.details}
        className="flex flex-col overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-foreground/8"
      >
        <div className="flex items-center gap-4 bg-member-soft p-4 text-member-soft-foreground sm:p-5">
          <AvatarPicker slug={slug} name={member.name} current={avatar} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-lg font-bold">{member.name}</span>
            <span className="truncate text-sm">{member.email ?? member.phone}</span>
          </div>
        </div>
        <dl className="flex flex-col divide-y divide-border/60">
          {details.map((row) => (
            <div key={row.label} className={`${ROW} justify-between`}>
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="min-w-0 text-right font-medium break-all tabular">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav
        aria-label={W.shortcuts}
        className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-foreground/8"
      >
        <Link href={`/${slug}/account/details`} className={`${ROW} hover:bg-muted/50`}>
          <UserPenIcon aria-hidden="true" className="size-5 text-shop-10-text" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{myDetailsWords.open}</span>
            <span className="text-sm text-muted-foreground">{myDetailsWords.openHint}</span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        </Link>
        {stampsOn ? (
          <Link href={`/${slug}/rewards`} className={`${ROW} hover:bg-muted/50`}>
            <GiftIcon aria-hidden="true" className="size-5 text-member-text" />
            <span className="flex-1 font-medium">{words.storefrontShell.rewards}</span>
            <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          </Link>
        ) : null}
        <Link href={`/${slug}/orders`} className={`${ROW} hover:bg-muted/50`}>
          <ReceiptTextIcon aria-hidden="true" className="size-5 text-shop-10-text" />
          <span className="flex-1 font-medium">{words.storefrontShell.myOrders}</span>
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        </Link>
        {/* T141: the install and notification steps, always here even after the card was hidden. */}
        <Link href={`/${slug}/app`} className={`${ROW} hover:bg-muted/50`}>
          <SmartphoneIcon aria-hidden="true" className="size-5 text-shop-10-text" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{W.appRow}</span>
            <span className="text-sm text-muted-foreground">
              {member.welcomeWaiting
                ? words.join.waitingTitle
                : W.appLine(shop.storefront.info.name)}
            </span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        </Link>
        <Suspense
          fallback={
            <>
              <div className={ROW} aria-hidden="true">
                <Skeleton className="h-8 w-full" />
              </div>
              <div className={ROW} aria-hidden="true">
                <Skeleton className="h-8 w-full" />
              </div>
            </>
          }
        >
          <AccountNews slug={slug} shopName={shop.storefront.info.name} />
        </Suspense>
        <Link href={`/${slug}/privacy`} className={`${ROW} hover:bg-muted/50`}>
          <ShieldCheckIcon aria-hidden="true" className="size-5 text-success-text" />
          <span className="flex flex-1 flex-col">
            <span className="font-medium">{W.privacy}</span>
            <span className="text-sm text-muted-foreground">{W.deleteHint}</span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        </Link>
      </nav>

      {confirm.loaded ? (
        <Suspense fallback={signOutStandIn}>
          <SignOutConfirm
            buttonId={SIGN_OUT_ID}
            buttonClassName={SIGN_OUT_CLASS}
            pending={signOut.isPending}
            onConfirm={handleSignOut}
            openNow={confirm.openNow}
            focused={confirm.focused}
          >
            {signOutLabel}
          </SignOutConfirm>
        </Suspense>
      ) : (
        signOutStandIn
      )}
    </div>
  );
}
