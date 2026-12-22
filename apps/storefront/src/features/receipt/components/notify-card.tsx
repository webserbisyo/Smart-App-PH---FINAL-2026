'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { allowWords, words } from '@smartapp/core';
import {
  useNewsChoice,
  useOnline,
  useOrderPush,
  useStorefront,
  useStorefrontLiveRefresh,
  usePushKey,
  useSetNewsChoice,
  useSubscribePush,
  useUnsubscribePush,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Label } from '@smartapp/ui/components/label';
import { Switch } from '@smartapp/ui/components/switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { Bell, BellOff } from 'lucide-react';
import { askPhone, currentPushEndpoint, enablePush, usePushState } from '../../install/push';
import { NewsBox } from '../../news/news-box';
import { DeniedSteps } from '../../install/components/allow-first';

const CARD = 'rounded-3xl bg-card p-5 shadow-xs ring-1 ring-foreground/8 sm:p-6';

/**
 * Notify me (T13): order updates and shop news as phone notifications, asked for only on this switch
 * (T158, like T155's one button). Once on, the Shop news box under it can turn news off (decision T106). On or off is the server's answer for
 * this phone (T145): a phone that said yes before follows a new order without a tap. Hidden when this
 * phone already gets both the order's updates and the shop's news (T147); Account › Notifications turns
 * them off.
 */
export function NotifyCard({ slug, token }: { slug: string; token: string }) {
  // Read here, not passed in: the receipt's first JS stays as it is (T31).
  const shopName = useStorefront(slug).data?.storefront.info.name ?? '';
  // Read again when the customer comes back from the phone's Settings (T149).
  const state = usePushState();
  const isOnline = useOnline();
  const subscribe = useSubscribePush(slug, token);
  const unsubscribe = useUnsubscribePush(slug, token);
  const followed = useOrderPush(slug, token, state === 'granted');
  const pushKey = usePushKey(state === 'ask' || state === 'granted');
  const news = useNewsChoice(slug);
  const saveNews = useSetNewsChoice(slug);
  // A push to this phone (a step, a payment check) makes the order's page ask again at once (T147). Here,
  // in the card that loads late, so the receipt's first JS does not grow; it runs even while the card hides.
  useStorefrontLiveRefresh(slug);
  const [asking, setAsking] = useState(false);
  // Decided once, when the answers are in (T147): a phone that already gets this order's updates and the
  // shop's news sees no card, so nothing to tap by mistake. A tick made here never hides the card mid-tap.
  const [allOn, setAllOn] = useState<boolean | null>(null);
  const switchId = useId();
  const W = words.receipt.notify;

  const on = state === 'granted' && followed.data?.on === true;
  // A failed answer counts as settled: the card then shows, so the customer can still turn things on.
  const settled = state !== 'granted' || (followed.isFetched && (!on || news.isFetched));
  if (allOn === null && settled && state !== 'unsupported') {
    setAllOn(on && news.data?.news === true);
  }

  if (state === 'unsupported') return null;
  // Waiting for the server's answer draws nothing, so the card never flashes in and out.
  if (allOn === null || allOn) return null;
  const blocked = state === 'needs_install' || state === 'denied';
  const line =
    state === 'needs_install'
      ? words.install.pushIphone
      : state === 'denied'
        ? words.install.pushDenied
        : subscribe.isError
          ? W.failed
          : unsubscribe.isError
            ? W.failedOff
            : on
              ? W.on
              : state === 'ask'
                ? `${W.off} ${allowWords.phoneAsks}`
                : W.off;

  // Asks for permission only on this tap (T13). Off tells the server too, so the steps really stop.
  async function handleChange(next: boolean) {
    if (!next) {
      // Sample data keeps no push address: the order is still switched off for this phone.
      const endpoint = (await currentPushEndpoint().catch(() => null)) ?? 'sample-device';
      unsubscribe.mutate(endpoint);
      return;
    }
    setAsking(true);
    // The phone's question straight from this tap (T155, no note first); Don't Allow shows the Settings steps.
    const answer = await askPhone();
    if (answer !== 'granted') {
      setAsking(false);
      return;
    }
    const result = await enablePush(pushKey.data?.key ?? null).catch(() => null);
    setAsking(false);
    if (!result?.ok) {
      // Said out loud (T199): the switch used to slide back with no reason.
      notify({ title: W.failed, tone: 'error' });
      return;
    }
    // One tap turns on order updates and shop news together, as on the welcome step and Account (T155,
    // T158); the Shop news box below still turns news off.
    subscribe.mutate(result.subscription, {
      onSuccess: () => {
        if (news.data?.news !== true) saveNews.mutate(true);
      },
    });
  }

  return (
    <div className={`${CARD} flex flex-col gap-4`}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-shop-10-soft text-shop-10-soft-foreground">
            {blocked ? (
              <BellOff aria-hidden="true" className="size-5" />
            ) : (
              <Bell aria-hidden="true" className="size-5" />
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <Label htmlFor={switchId} className="text-base font-semibold">
              {W.title}
            </Label>
            <p id={`${switchId}-line`} className="text-sm text-muted-foreground">
              {line}
            </p>
          </div>
        </div>
        <Switch
          id={switchId}
          checked={on}
          onCheckedChange={(next) => void handleChange(next)}
          disabled={
            blocked ||
            !isOnline ||
            asking ||
            subscribe.isPending ||
            unsubscribe.isPending ||
            (state === 'granted' && followed.isPending)
          }
          aria-describedby={`${switchId}-line`}
        />
      </div>
      {/* iPhone outside the Home Screen app: the switch can't work here, so the install steps come next. */}
      {state === 'needs_install' ? (
        <Button
          nativeButton={false}
          render={<Link href={`/${slug}/app`} />}
          className="h-11 rounded-full bg-shop-10 text-shop-10-foreground hover:bg-shop-10-hover sm:self-start sm:px-6"
        >
          {words.account.appRow}
        </Button>
      ) : null}
      {state === 'denied' ? <DeniedSteps shopName={shopName} /> : null}
      {/* Shop news (T106): offered only once order updates are on, always unticked at first. */}
      {on ? (
        <div className="border-t border-border/60 pt-4">
          <NewsBox slug={slug} />
        </div>
      ) : null}
    </div>
  );
}
