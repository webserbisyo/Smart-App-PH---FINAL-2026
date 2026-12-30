import * as React from 'react';
import {
  imageSources,
  type OwnerOrder,
  type ReceiptLook,
  type ReceiptSettings,
  srcsetUrls,
} from '@smartapp/core';
import {
  useFetchOrder,
  useFetchReceiptSettings,
  useReceiptSettings,
  useStorefront,
} from '@smartapp/data';
import { env } from '../env.js';
import { storefrontUrl } from '../shop-link.js';
import { useShop } from '../shop.js';
import { useIsPro } from '../use-is-pro.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import type { PrintDoc } from './print-doc.js';
import { claimAutoPrint, printDirect } from './printer.js';
import { receiptDoc, type ReceiptOrder } from './receipt-doc.js';
import { usePaperPrinter } from './use-paper.js';

/** The shop's own facts on every receipt: its name, logo and page. */
export function useReceiptShop() {
  const shop = useShop();
  const logo = useStorefront(shop.slug).data?.storefront.info.logo ?? null;
  return React.useMemo(() => {
    const files = srcsetUrls(imageSources(logo, env.VITE_STOREFRONT_URL)?.webp ?? '');
    return {
      shopName: shop.name,
      logo: files[files.length - 1] || null,
      shopUrl: storefrontUrl(shop.slug),
    };
  }, [shop.name, shop.slug, logo]);
}

/** One receipt as it will look, for a screen; null while the shop's look is on its way. */
export function useReceiptPaper(
  order: ReceiptOrder | undefined,
  received = 0,
  look?: ReceiptLook,
): { doc: PrintDoc | null; settings: ReceiptSettings | undefined } {
  const shop = useReceiptShop();
  const { pro } = useIsPro();
  const { data } = useReceiptSettings({ enabled: pro });
  const doc = React.useMemo(
    () =>
      order && data
        ? receiptDoc({
            ...shop,
            order,
            received,
            settings: look ? { ...data, look } : data,
          })
        : null,
    [order, data, look, received, shop],
  );
  return { doc, settings: data };
}

/**
 * Prints the shop's receipt for an order (T234). Reads the order fresh, so it also works from a list or after the screen
 * is gone.
 */
export function useReceiptPrinter() {
  const shop = useReceiptShop();
  const { slug } = useShop();
  const paper = usePaperPrinter();
  const { printer } = paper;
  const fetchOrder = useFetchOrder(slug);
  const fetchSettings = useFetchReceiptSettings();

  const build = async (orderId: string, received: number): Promise<PrintDoc> => {
    const [order, settings] = await Promise.all([fetchOrder(orderId), fetchSettings()]);
    return receiptDoc({ ...shop, order, settings, received });
  };

  const print = (orderId: OwnerOrder['id'], received = 0): Promise<void> =>
    paper.print(receiptKey(orderId), () => build(orderId, received));

  /** After a sale: once for each order, and only where a printer is ready. Never opens the browser's window by itself. */
  const printBySelf = (orderId: OwnerOrder['id'], received = 0): void => {
    if (printer.status !== 'ready' || !printer.auto || !claimAutoPrint(orderId)) return;
    void printDirect(receiptKey(orderId), () => build(orderId, received));
  };

  const save = (orderId: OwnerOrder['id'], received = 0): Promise<void> =>
    paper.save(async () => {
      const [doc, order] = await Promise.all([build(orderId, received), fetchOrder(orderId)]);
      return { doc, name: `receipt-${orderNoLabel(order.orderNo).replace('#', '')}` };
    });

  return { print, printBySelf, save, printer, node: paper.node };
}

export function receiptKey(orderId: OwnerOrder['id']): string {
  return `receipt:${orderId}`;
}
