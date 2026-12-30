import * as React from 'react';
import {
  errorWords,
  imageSources,
  type OwnerOrder,
  type ReceiptLook,
  type ReceiptSettings,
  receiptWords,
  srcsetUrls,
} from '@smartapp/core';
import {
  errorCodeOf,
  useFetchOrder,
  useFetchReceiptSettings,
  useReceiptSettings,
  useStorefront,
} from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { env } from '../env.js';
import { storefrontUrl } from '../shop-link.js';
import { useShop } from '../shop.js';
import { useIsPro } from '../use-is-pro.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import { readTicketPaper } from '../orders/ticket-paper.js';
import { PAPER_DOTS, type PrintDoc } from './print-doc.js';
import { useBrowserPrint } from './print-paper.js';
import { claimAutoPrint, printDirect, rollOf, usePrinter, wakePrinter } from './printer.js';
import { receiptDoc, type ReceiptOrder } from './receipt-doc.js';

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
 * Prints the shop's receipt for an order (T234): straight on this device's own printer when it has one, else through the
 * browser's print window. Reads the order fresh, so it also works from a list or after the screen is gone.
 */
export function useReceiptPrinter() {
  const shop = useReceiptShop();
  const { slug } = useShop();
  const printer = usePrinter();
  const browser = useBrowserPrint();
  const fetchOrder = useFetchOrder(slug);
  const fetchSettings = useFetchReceiptSettings();

  const build = async (orderId: string, received: number): Promise<PrintDoc> => {
    const [order, settings] = await Promise.all([fetchOrder(orderId), fetchSettings()]);
    return receiptDoc({ ...shop, order, settings, received });
  };

  const print = async (orderId: OwnerOrder['id'], received = 0): Promise<void> => {
    const key = receiptKey(orderId);
    // A printer that needs a tap to come back gets this one.
    if (printer.status === 'ready' || (printer.status === 'asleep' && (await wakePrinter()))) {
      await printDirect(key, () => build(orderId, received));
      return;
    }
    if (printer.status === 'asleep') return;
    try {
      browser.print(await build(orderId, received));
    } catch (error) {
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };

  /** After a sale: once for each order, and only where a printer is ready. Never opens the browser's window by itself. */
  const printBySelf = (orderId: OwnerOrder['id'], received = 0): void => {
    if (printer.status !== 'ready' || !printer.auto || !claimAutoPrint(orderId)) return;
    void printDirect(receiptKey(orderId), () => build(orderId, received));
  };

  /** The receipt as a picture, for the printer's own app on a phone that can't reach it from the browser (every iPhone). */
  const save = async (orderId: OwnerOrder['id'], received = 0): Promise<void> => {
    try {
      const [order, settings, { drawDoc }, { savePicture }] = await Promise.all([
        fetchOrder(orderId),
        fetchSettings(),
        import('./draw-doc.js'),
        import('@smartapp/ui/lib/save-qr'),
      ]);
      const doc = receiptDoc({ ...shop, order, settings, received });
      const picture = await drawDoc(doc, PAPER_DOTS[rollOf(readTicketPaper())]);
      await savePicture(picture, `receipt-${orderNoLabel(order.orderNo).replace('#', '')}`, {
        phoneOnly: true,
      });
    } catch {
      notify({ title: receiptWords.print.saveFailed, tone: 'error' });
    }
  };

  return { print, printBySelf, save, printer, node: browser.node };
}

export function receiptKey(orderId: OwnerOrder['id']): string {
  return `receipt:${orderId}`;
}
