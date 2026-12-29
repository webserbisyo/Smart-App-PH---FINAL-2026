import * as React from 'react';
import {
  homeNeeds,
  manilaDate,
  openState,
  payWindowOver,
  storageLevel,
  storagePercent,
  type BoardOrder,
  type HomeNeed,
  type HomeSummary,
  type OpenState,
} from '@smartapp/core';
import {
  useHome,
  useOpenOrders,
  usePlan,
  useScheduledOrders,
  useStorage,
  useStorefront,
} from '@smartapp/data';
import { isPhoneDevice } from '@/app/install';
import { useCan } from '@/app/me';
import { useNow } from '@/app/orders/use-now';
import { useAlertsHere } from '@/app/use-alerts-here';
import { useShop } from '@/app/shop';

const PLAN_NEEDS = new Set(['due', 'overdue', 'paused']);
const STORAGE_NEEDS = new Set(['almost', 'full']);

export interface HomeView {
  now: Date;
  today: string;
  summary: HomeSummary | undefined;
  // The live board, the same orders the Orders page shows (pay windows that ran out left out).
  live: BoardOrder[];
  // Orders due today, for Done today.
  todays: BoardOrder[];
  needs: HomeNeed[];
  open: OpenState | null;
  storagePercent: number;
  // This phone has no order alerts while another device does (T153): the row says "on this phone".
  alertsHereOnly: boolean;
  home: ReturnType<typeof useHome>;
  board: ReturnType<typeof useOpenOrders>;
}

/** Everything Home reads (T69): the summary, the open orders and the plan and storage for Needs you. */
export function useHomeView(): HomeView {
  const shop = useShop();
  const now = useNow(30_000);
  const today = manilaDate(now);
  const home = useHome();
  const board = useOpenOrders(shop.slug);
  // Due today (T194), the same orders the List shows for today.
  const todaysQuery = useScheduledOrders(shop.slug, today, today);
  const storefront = useStorefront(shop.slug);
  // The plan, the storage, the menu and the alerts are the owner's to fix, so a manager isn't asked to (T227).
  const owner = useCan('settings:manage');
  const plan = usePlan(owner);
  const storage = useStorage(owner);
  const summary = home.data;
  const here = useAlertsHere(owner);
  const [phone] = React.useState(() => isPhoneDevice());
  // A phone without alerts gets the row even when the laptop has them on: the phone is what's in the pocket.
  const offHere = phone && here.known && !here.on;
  const noneOn = summary ? summary.alertDevices === 0 : false;

  const live = React.useMemo(
    () => (board.data ?? []).filter((o) => !payWindowOver(o, now)),
    [board.data, now],
  );
  const sf = storefront.data?.storefront;
  const open = React.useMemo(() => (sf ? openState(sf, now) : null), [sf, now]);
  const used = storage.data ? storagePercent(storage.data.usedBytes, storage.data.limitBytes) : 0;
  const needs = React.useMemo(
    () =>
      homeNeeds({
        orders: live,
        now,
        prizesToGive: summary?.members.prizesToGive ?? 0,
        soldOut: owner ? (summary?.soldOut.length ?? 0) : 0,
        noticeTomorrow: summary?.noticeTomorrow ?? 0,
        // A payment waiting for our check is not a need: the plan notice says we're checking (T140).
        plan: plan.data ? PLAN_NEEDS.has(plan.data.status) && !plan.data.pending : false,
        storage: storage.data
          ? STORAGE_NEEDS.has(storageLevel(storage.data.usedBytes, storage.data.limitBytes))
          : false,
        alertsOff: owner && (noneOn || offHere),
      }),
    [live, now, summary, plan.data, storage.data, noneOn, offHere, owner],
  );

  return {
    now,
    today,
    summary,
    live,
    todays: todaysQuery.data?.orders ?? [],
    needs,
    open,
    storagePercent: used,
    alertsHereOnly: offHere && !noneOn,
    home,
    board,
  };
}
