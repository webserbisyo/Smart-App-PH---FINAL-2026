'use client';

import { useMemo } from 'react';
import {
  imageSources,
  RECEIPT_START,
  srcsetUrls,
  type OrderReceipt,
  type Storefront,
} from '@smartapp/core';
import { receiptDoc } from '@smartapp/core/rules/receipt-paper';
import { PrintPaper } from '@smartapp/ui/compositions/print-paper';

export interface ThermalSlipProps {
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
}

/**
 * The customer's slip is the shop's own receipt (T256): the same rows the shop's printer prints, with what the owner
 * turned on in Settings › Receipt (logo, address, stamps, the QR and the last line). An older saved receipt that has no
 * look yet uses the look every shop starts with, and the shop's facts from its page.
 */
export function ThermalSlip({ order, storefront, receiptUrl }: ThermalSlipProps) {
  const doc = useMemo(() => {
    const { info } = storefront;
    const files = srcsetUrls(imageSources(info.logo)?.webp ?? '');
    const settings = order.paper ?? {
      look: RECEIPT_START,
      address: info.contact.showAddress ? info.contact.address : null,
      reviewUrl: info.contact.googleReviewUrl,
      facebookUrl: info.contact.facebookUrl,
    };
    return receiptDoc({
      order,
      shopName: info.name,
      logo: files[files.length - 1] || null,
      // The shop's own page: the receipt link without its /o/<token>.
      shopUrl: receiptUrl.replace(/\/o\/[^/]+$/, ''),
      settings,
    });
  }, [order, storefront, receiptUrl]);

  return (
    <div id="receipt-thermal-slip" className="w-full px-1 py-2">
      <PrintPaper doc={doc} paper="58" className="rounded-xl" />
    </div>
  );
}
