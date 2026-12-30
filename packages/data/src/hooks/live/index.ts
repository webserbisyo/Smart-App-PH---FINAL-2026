// Live refresh after a push (T147): the service worker posts PUSH_ARRIVED to every open page of its app,
// and the page asks again for what a push can be about. No push, no message: the 5 to 15 s checks stay.
import { useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isPushArrived } from '@smartapp/core';
import { ownerBoardQk } from '../owner-board/qk';
import { ownerHomeQk } from '../owner-home/qk';
import { ownerOrdersQk } from '../owner-orders/qk';
import { qk } from '../storefront/qk';

function usePushArrived(onArrive: () => void): void {
  useEffect(() => {
    const container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
    if (!container) return;
    const onMessage = (event: MessageEvent<unknown>) => {
      if (isPushArrived(event.data)) onArrive();
    };
    container.addEventListener('message', onMessage);
    return () => container.removeEventListener('message', onMessage);
  }, [onArrive]);
}

/** The dashboard: a new order or a payment photo refreshes the orders screens and Home. */
export function useOwnerLiveRefresh(): void {
  const client = useQueryClient();
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: ownerOrdersQk.all });
    void client.invalidateQueries({ queryKey: ownerHomeQk.all });
    void client.invalidateQueries({ queryKey: ownerBoardQk.all });
  }, [client]);
  usePushArrived(refresh);
}

/** The storefront: an order step, a payment check or a stamp refreshes this shop's orders and account. */
export function useStorefrontLiveRefresh(slug: string): void {
  const client = useQueryClient();
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: qk.ordersAll(slug) });
    void client.invalidateQueries({ queryKey: qk.myOrdersAll(slug) });
    void client.invalidateQueries({ queryKey: qk.account(slug) });
  }, [client, slug]);
  usePushArrived(refresh);
}
