'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { words } from '@smartapp/core';
import {
  useOnline,
  useOrderPush,
  usePushKey,
  useSubscribePush,
  useUnsubscribePush,
} from '@smartapp/data';
import { Label } from '@smartapp/ui/components/label';
import { Switch } from '@smartapp/ui/components/switch';
import { Bell, BellOff } from 'lucide-react';
import { currentPushEndpoint, enablePush, pushState, type PushState } from '../../install/push';
import { NewsBox } from '../../news/news-box';

const CARD = 'rounded-3xl bg-card p-5 shadow-xs ring-1 ring-foreground/8 sm:p-6';

function noSubscribe() {
  return () => {};
}

/**
 * Notify me (T13): order updates as phone notifications, asked for only on this switch. Once on, the
 * unticked Also send me shop news box shows under it (decision T106). On or off is the server's answer for
 * this phone (T145): a phone that said yes before follows a new order without a tap.
 */
export function NotifyCard({ slug, token }: { slug: string; token: string }) {
  const state = useSyncExternalStore<PushState>(noSubscribe, pushState, () => 'unsupported');
  const isOnline = useOnline();
  const subscribe = useSubscribePush(slug, token);
  const unsubscribe = useUnsubscribePush(slug, token);
  const followed = useOrderPush(slug, token, state === 'granted');
  const pushKey = usePushKey(state === 'ask' || state === 'granted');
  const [asking, setAsking] = useState(false);
  const switchId = useId();
  const W = words.receipt.notify;

  if (state === 'unsupported') return null;
  const on = state === 'granted' && followed.data?.on === true;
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
    const result = await enablePush(pushKey.data?.key ?? null).catch(() => null);
    setAsking(false);
    if (!result?.ok) return;
    subscribe.mutate(result.subscription);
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
      {/* Shop news (T106): offered only once order updates are on, always unticked at first. */}
      {on ? (
        <div className="border-t border-border/60 pt-4">
          <NewsBox slug={slug} />
        </div>
      ) : null}
    </div>
  );
}
