// Selling without internet on this phone (T180, blueprint 6.4 and 6.8). The shell holds one provider: it
// loads the offline engine only on a phone that was turned on for offline sales (it has a marker), keeps the
// signed menu copy fresh every 15 minutes, tells the server how the phone is doing, and counts the sales not
// sent yet for the top bar and Log out. Every other phone and computer gets the empty value and loads nothing.
import * as React from 'react';
import { isDemoShopSlug, offlineWords } from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { adapters } from '../data.js';
import { isStandalone } from '../install.js';
import { dropOfflineShell, keepOfflineShell, offlineShellSaved } from '../offline-shell.js';
import { currentSupport } from '../support.js';
import { clearArmedMarker, readArmedMarker, writeArmedMarker, type ArmedMarker } from './marker.js';
import type { ArmResult, OfflineRuntime, OfflineView } from './runtime.js';
import { onLogoutBlocked, setUnsentNow } from './unsent-count.js';
import { env } from '../env.js';
import { menuPhotoUrls, warmMenuPhotos } from './warm-photos.js';

const BUILD = String(import.meta.env.VITE_BUILD_ID ?? 'dev');
// The menu copy and the phone's report are refreshed this often while online (6.4 rule 9).
const REFRESH_MS = 15 * 60 * 1000;

const UnsentSheet = React.lazy(() =>
  import('./unsent-sheet.js').then((m) => ({ default: m.UnsentSheet })),
);
const LogoutGuard = React.lazy(() =>
  import('./unsent-sheet.js').then((m) => ({ default: m.LogoutGuard })),
);

export type TurnOffResult = 'ok' | 'blocked' | 'failed';

export interface OfflineSales {
  /** Help mode: nothing offline from here (decision 17A). */
  helping: boolean;
  /** This phone sells offline for this shop. */
  armed: boolean;
  runtime: OfflineRuntime | null;
  view: OfflineView | null;
  /** Sales on this phone that have not reached Orders (waiting, sending, to check, unreadable). */
  unsent: number;
  needsCheck: number;
  arm(name: string): Promise<ArmResult>;
  turnOffHere(): Promise<TurnOffResult>;
  openList(): void;
}

const NONE: OfflineSales = {
  helping: false,
  armed: false,
  runtime: null,
  view: null,
  unsent: 0,
  needsCheck: 0,
  arm: () => Promise.resolve({ ok: false, code: 'unknown' }),
  turnOffHere: () => Promise.resolve('failed'),
  openList: () => undefined,
};

const OfflineContext = React.createContext<OfflineSales>(NONE);

export function useOfflineSales(): OfflineSales {
  return React.useContext(OfflineContext);
}

function unsentOf(view: OfflineView | null): number {
  if (!view) return 0;
  const c = view.counts;
  return c.queued + c.sending + c.needsCheck + c.quarantined;
}

function markerFor(userId: string, slug: string): ArmedMarker | null {
  const marker = readArmedMarker(userId);
  if (!marker || marker.slug === slug) return marker;
  // A login has one shop, so another slug is the same shop under its new link (T263): selling offline goes on,
  // with the sales still saved on this phone. A sample shop never changes its link.
  if (isDemoShopSlug(marker.slug) || isDemoShopSlug(slug)) return null;
  const moved = { ...marker, slug };
  writeArmedMarker(moved);
  return moved;
}

export function OfflineProvider({
  claims,
  slug,
  shopName,
  children,
}: {
  claims: UserClaims;
  slug: string;
  shopName: string;
  children: React.ReactNode;
}) {
  const userId = claims.userId;
  const helping = Boolean(claims.isAdmin && currentSupport());
  const [marker, setMarker] = React.useState<ArmedMarker | null>(() =>
    helping ? null : markerFor(userId, slug),
  );
  const [runtime, setRuntime] = React.useState<OfflineRuntime | null>(null);
  const [view, setView] = React.useState<OfflineView | null>(null);
  const [listOpen, setListOpen] = React.useState(false);
  const [guardOpen, setGuardOpen] = React.useState(false);
  const viewRef = React.useRef<OfflineView | null>(null);
  React.useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // The engine, only on a phone that is on.
  React.useEffect(() => {
    if (!marker) return;
    let stopped = false;
    let started: OfflineRuntime | null = null;
    let unsubscribe = () => {};
    void import('./runtime.js').then((m) => {
      if (stopped) return;
      const rt = m.startOfflineRuntime({
        marker,
        ownerOffline: adapters.ownerOffline,
        build: BUILD,
      });
      started = rt;
      const reread = () => {
        void rt.read().then((next) => {
          if (!stopped) setView(next);
        });
      };
      unsubscribe = rt.subscribe(reread);
      reread();
      setRuntime(rt);
    });
    return () => {
      stopped = true;
      unsubscribe();
      started?.stop();
      setRuntime(null);
      setView(null);
    };
  }, [marker]);

  // A fresh menu copy, the login copy for opening offline, and the phone's report (6.4 rules 9 and 10).
  React.useEffect(() => {
    if (!runtime || !marker) return;
    const tick = async () => {
      if (!navigator.onLine) return;
      // The app's files, if the internet dropped before they were all saved (T237).
      if (!(await offlineShellSaved().catch(() => true))) void keepOfflineShell();
      const pack = await runtime.refreshPack();
      if (pack === 'revoked') {
        // Turned off on another phone or by support: forget it here too; unsent sales stay saved.
        clearArmedMarker(userId);
        void dropOfflineShell();
        setMarker(null);
        return;
      }
      if (pack === 'ok') {
        await runtime.writeSession({
          userId,
          shopId: marker.shopId,
          slug,
          role: 'owner',
          shopName: shopName.slice(0, 120),
        });
      }
      await runtime.heartbeat();
    };
    void tick();
    const timer = window.setInterval(() => void tick(), REFRESH_MS);
    const onOnline = () => {
      const waiting = unsentOf(viewRef.current);
      if (waiting > 0) notify({ title: offlineWords.unsent.backOnline(waiting), tone: 'info' });
      void tick();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [runtime, marker, userId, slug, shopName]);

  // T190: once per saved menu copy, while online, load the item photos so they show with no internet.
  const packId = view?.pack?.packId ?? null;
  const warmed = React.useRef<string | null>(null);
  React.useEffect(() => {
    const pack = viewRef.current?.pack;
    if (!marker || !pack || packId === null || warmed.current === packId) return;
    if (!navigator.onLine) return;
    warmed.current = packId;
    void warmMenuPhotos(menuPhotoUrls(pack, env.VITE_STOREFRONT_URL));
  }, [marker, packId]);

  const unsent = unsentOf(view);
  React.useEffect(() => {
    setUnsentNow(unsent);
  }, [unsent]);
  React.useEffect(() => {
    onLogoutBlocked(() => setGuardOpen(true));
    return () => {
      onLogoutBlocked(null);
      setUnsentNow(0);
    };
  }, []);

  const value = React.useMemo<OfflineSales>(
    () => ({
      helping,
      armed: marker !== null && (view === null || view.identity !== null),
      runtime,
      view,
      unsent,
      needsCheck: view?.counts.needsCheck ?? 0,
      async arm(name) {
        if (helping) return { ok: false, code: 'forbidden' };
        const m = await import('./runtime.js');
        const result = await m.armThisPhone({
          userId,
          slug,
          shopName,
          name,
          installed: isStandalone(),
          ownerOffline: adapters.ownerOffline,
          deviceId: await m.earlierDeviceId(readArmedMarker(userId)),
        });
        if (result.ok) setMarker(result.marker);
        return result;
      },
      async turnOffHere() {
        if (unsent > 0) return 'blocked';
        const id = view?.identity?.deviceId;
        try {
          if (id) await adapters.ownerOffline.revokeOfflineDevice({ slug, id });
        } catch {
          return 'failed';
        }
        await runtime?.forget();
        clearArmedMarker(userId);
        void dropOfflineShell();
        setMarker(null);
        return 'ok';
      },
      openList: () => setListOpen(true),
    }),
    [helping, marker, runtime, view, unsent, userId, slug, shopName],
  );

  return (
    <OfflineContext value={value}>
      {children}
      {runtime && (listOpen || guardOpen) ? (
        <React.Suspense fallback={null}>
          {listOpen ? <UnsentSheet open={listOpen} onOpenChange={setListOpen} /> : null}
          {guardOpen ? (
            <LogoutGuard
              open={guardOpen}
              onOpenChange={setGuardOpen}
              onOpenList={() => {
                setGuardOpen(false);
                setListOpen(true);
              }}
            />
          ) : null}
        </React.Suspense>
      ) : null}
    </OfflineContext>
  );
}
