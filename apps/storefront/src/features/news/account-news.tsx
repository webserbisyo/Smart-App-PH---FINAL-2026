'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { BellIcon, ChevronRightIcon, MegaphoneIcon } from 'lucide-react';
import {
  formatManila,
  imageSources,
  allowWords,
  shopNewsWords,
  words,
  type ShopNewsItem,
} from '@smartapp/core';
import {
  useNewsChoice,
  useOnline,
  usePhonePush,
  usePushKey,
  useSetNewsChoice,
  useShopNews,
  useTurnOffPhonePush,
  useTurnOnPhonePush,
} from '@smartapp/data';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@smartapp/ui/components/drawer';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PushUpdatesCard, ShopNewsCard } from '@smartapp/ui/compositions/news-settings';
import { notify } from '@smartapp/ui/compositions/notify';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import {
  askPhone,
  enablePush,
  refreshPushState,
  usePushState,
  type PushState,
} from '../install/push';
import { DeniedSteps } from '../install/components/allow-first';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';

const W = shopNewsWords;
const ROW = 'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left sm:px-5';

/**
 * Account rows for push (decision T106): Notifications (order updates and shop news, with help when the
 * phone blocks them) and News from the shop (the last 30 days). Loads after the page (T31).
 */
export function AccountNews({ slug, shopName }: { slug: string; shopName: string }) {
  const [open, setOpen] = useState<'settings' | 'inbox' | null>(null);
  const state = usePushState();
  const choice = useNewsChoice(slug);
  const inbox = useShopNews(slug);
  const phone = usePhonePush(slug);
  const news = choice.data?.news ?? false;
  // The phone said yes once, but it gets nothing while it has no push address for this shop (T145).
  const phoneOn = phone.data?.on === true;
  const line =
    state !== 'granted'
      ? W.notificationsLine[state]
      : phoneOn
        ? W.notificationsLine.on(news)
        : phone.isPending
          ? ' '
          : W.notificationsLine.off;

  return (
    <>
      <button
        type="button"
        className={`${ROW} hover:bg-muted/50`}
        onClick={() => setOpen('settings')}
      >
        <BellIcon aria-hidden="true" className="size-5 text-shop-10-text" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{W.notifications}</span>
          <span className="text-sm text-muted-foreground">{line}</span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      </button>
      <button type="button" className={`${ROW} hover:bg-muted/50`} onClick={() => setOpen('inbox')}>
        <MegaphoneIcon aria-hidden="true" className="size-5 text-member-text" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{W.inbox(shopName)}</span>
          <span className="text-sm text-muted-foreground tabular">
            {inbox.data ? W.inboxLine(inbox.data.length) : ' '}
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      </button>
      <NewsDrawer
        open={open === 'settings'}
        onClose={() => setOpen(null)}
        title={W.notifications}
        description={W.notificationsHelp(shopName)}
      >
        <SettingsBody
          slug={slug}
          shopName={shopName}
          state={state}
          phoneOn={phoneOn}
          news={news}
          loading={choice.isPending || phone.isPending}
        />
      </NewsDrawer>
      <NewsDrawer
        open={open === 'inbox'}
        onClose={() => setOpen(null)}
        title={W.inbox(shopName)}
        description={W.inboxNote}
      >
        <InboxBody items={inbox.data} loading={inbox.isPending} onPick={() => setOpen(null)} />
      </NewsDrawer>
    </>
  );
}

function NewsDrawer({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const phone = useFormFactor() === 'phone';
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      swipeDirection={phone ? 'down' : 'right'}
      showSwipeHandle={phone}
    >
      <DrawerContent>
        <RootMark mark="sheet" />
        <DrawerHeader className="pb-2">
          <DrawerTitle className="text-lg font-bold">{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-6">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function SettingsBody({
  slug,
  shopName,
  state,
  phoneOn,
  news,
  loading,
}: {
  slug: string;
  shopName: string;
  state: PushState;
  phoneOn: boolean;
  news: boolean;
  loading: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const save = useSetNewsChoice(slug);
  const on = useTurnOnPhonePush(slug);
  const off = useTurnOffPhonePush(slug);
  const online = useOnline();
  const pushKey = usePushKey(state === 'ask' || state === 'granted');
  // Allowed on the phone, but no push address for this shop (turned off here, or dropped): Turn on again.
  const shown: PushState = state === 'granted' && !phoneOn && !loading ? 'ask' : state;
  // A failure with signal is the phone or the server saying no: never tell the customer they're offline.
  const failed = () =>
    notify({ title: navigator.onLine ? words.errors.unknown : W.offline, tone: 'error' });

  // One button for both (T155): the phone's Allow comes straight from this tap (no note of ours first), then
  // order updates and shop news turn on together. Don't Allow shows the Settings steps (the state reads the
  // phone again); the Shop news switch below still turns news off on its own.
  function turnOn() {
    setAsking(true);
    void askPhone().then(async (answer) => {
      if (answer !== 'granted') {
        setAsking(false);
        return;
      }
      const result = await enablePush(pushKey.data?.key ?? null).catch(() => null);
      if (!result?.ok) {
        setAsking(false);
        if (!result) failed();
        return;
      }
      on.mutate(undefined, {
        onSuccess: () => {
          if (news) {
            notify({ title: W.turnedOn, tone: 'success' });
            return;
          }
          save.mutate(true, {
            onSuccess: (saved) =>
              notify({ title: saved.news ? W.turnedOnBoth : W.turnedOn, tone: 'success' }),
            onError: () => notify({ title: W.turnedOn, tone: 'success' }),
          });
        },
        onError: failed,
        onSettled: () => setAsking(false),
      });
    });
  }

  function turnOff() {
    off.mutate(undefined, {
      onSuccess: () => notify({ title: W.turnedOff, tone: 'success' }),
      onError: failed,
    });
  }

  // News on while this phone gets nothing yet turns on both, like the button (T155). A Done toast only when
  // the server kept it (T149).
  function setNews(next: boolean) {
    if (next && shown !== 'granted') {
      turnOn();
      return;
    }
    save.mutate(next, {
      onSuccess: (result) => {
        if (result.news !== next) {
          refreshPushState();
          notify({ title: allowWords.blocked, tone: 'error' });
          return;
        }
        notify({ title: next ? W.boxOn : W.boxOff, tone: 'success' });
      },
      onError: failed,
    });
  }

  return (
    <>
      <PushUpdatesCard
        state={shown}
        asking={asking || off.isPending}
        disabled={!online || loading}
        onTurnOn={turnOn}
        onTurnOff={turnOff}
        turnOnHelp={state === 'ask' ? `${W.turnOnHelp} ${allowWords.phoneAsks}` : W.turnOnHelp}
        blockedBody={state === 'denied' ? <DeniedSteps shopName={shopName} /> : undefined}
        blockedAction={
          state === 'needs_install' ? (
            <Button
              nativeButton={false}
              render={<Link href={`/${slug}/app`} />}
              className="h-11 rounded-full bg-shop-10 text-shop-10-foreground hover:bg-shop-10-hover"
            >
              {words.account.appRow}
            </Button>
          ) : null
        }
      />
      <ShopNewsCard
        checked={news}
        state={state}
        disabled={loading || save.isPending || asking || !online}
        onCheckedChange={setNews}
      />
      {!online ? <p className="text-sm text-muted-foreground">{W.offline}</p> : null}
    </>
  );
}

function InboxBody({
  items,
  loading,
  onPick,
}: {
  items: ShopNewsItem[] | undefined;
  loading: boolean;
  onPick: () => void;
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }
  if (!items || items.length === 0) {
    return (
      <p className="rounded-2xl bg-card px-4 py-8 text-center text-sm text-muted-foreground ring-1 ring-foreground/8">
        {W.inboxEmpty}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.path}
            onClick={onPick}
            className="flex items-start gap-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/8 hover:bg-muted/50"
          >
            {item.imageUrl ? (
              <div className="size-16 shrink-0 overflow-hidden rounded-xl">
                <ShopImage
                  src={imageSources(item.imageUrl)}
                  alt=""
                  ratio="1:1"
                  sizes="64px"
                  fallbackText={item.title}
                  className="size-16"
                />
              </div>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-semibold break-words">{item.title}</span>
              <span className="text-sm break-words text-muted-foreground">{item.body}</span>
              <span className="text-xs text-muted-foreground">
                {formatManila(item.sentAt, 'date')}
              </span>
            </span>
            <ChevronRightIcon
              aria-hidden="true"
              className="mt-1 size-4 shrink-0 text-muted-foreground"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
