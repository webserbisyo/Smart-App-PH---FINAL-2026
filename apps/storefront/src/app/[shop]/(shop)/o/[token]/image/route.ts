import { createElement, type CSSProperties, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import {
  freeDeliveryLabel,
  formatPeso,
  oklchToHex,
  parseOklch,
  receiptDate,
  shopPalette,
  words,
} from '@smartapp/core';
import {
  paidWays,
  paymentStateWord,
  splitRows,
  RECEIPT_PAPER,
  slipState,
  slipTotals,
  summaryOrderNo,
} from '@smartapp/core/rules/order-summary';
import { qrSvgDataUrl } from '@smartapp/ui/lib/qr-svg';
import { getReceipt, getShop } from '@/server/shop-read';
import { drawableImage, splashIconUrl } from '@/features/install/shop-icons';
import { slipItems } from '@/features/receipt/slip-items';

interface RouteProps {
  params: Promise<{ shop: string; token: string }>;
}

// The image renderer takes plain colours; the palette and the paper tokens are OKLCH.
function hex(value: string): string {
  const color = parseOklch(value);
  return color ? oklchToHex(color) : value;
}

// The receipt paper (the same slip colours as on screen, in any shop).
const PAPER = hex(RECEIPT_PAPER.paper);
const INK = hex(RECEIPT_PAPER.ink);
const MUTED = hex(RECEIPT_PAPER.muted);
const RULE = hex(RECEIPT_PAPER.rule);

const WIDTH = 1080;
const PAD = 64; // around the slip
const SLIP_PAD = 64; // inside the slip
const CHARS_PER_LINE = 46; // at the item size, for the height estimate
const QR_SIZE = 260;
const LOGO_SIZE = 120;

function el(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

// The picture is as tall as the order needs (a long order is never cut off, a short one has no gap).
function rowsFor(text: string, chars = CHARS_PER_LINE): number {
  return Math.max(1, Math.ceil(text.length / chars));
}

/**
 * The receipt as a picture to save or share (T154): the same paper slip as on the receipt page, line for
 * line (shop, order and date, items with their size, add-ons and notes, totals, payment, time, QR,
 * pickup code, the slip line), on the shop's page colour. Words come from words.ts (decision R44).
 */
export async function GET(request: Request, { params }: RouteProps): Promise<Response> {
  const { shop: slug, token } = await params;
  const storefront = await getShop(slug);
  const order = await getReceipt(slug, token);

  if (!storefront || !order) {
    return new Response(null, { status: 404 });
  }

  const { info, look } = storefront.storefront;
  const page = hex(shopPalette(look.brandColor, 'light').shop60);
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? url.host;
  const proto = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  const receiptUrl = `${proto}://${host}/${slug}/o/${token}`;
  const state = slipState(order);
  // The QR and the shop's logo (a PNG the renderer can draw, T170) are fetched side by side.
  const logoUrl = splashIconUrl(slug, info.logo);
  const [qr, logo] = await Promise.all([
    state.void ? Promise.resolve(null) : qrSvgDataUrl(receiptUrl, INK, PAPER),
    logoUrl ? drawableImage(new URL(logoUrl, request.url)) : Promise.resolve(null),
  ]);

  const items = slipItems(order);
  const address = info.contact.address && info.contact.showAddress ? info.contact.address : null;
  const when =
    order.scheduledAt && order.type !== 'walk_in'
      ? words.location.summary(order.type, receiptDate(order.scheduledAt))
      : null;
  const free = freeDeliveryLabel(order.voucher);
  const slipMoney = slipTotals(order.totals);
  // Paid in parts (T195): the downpayment and what is left, under the total.
  const split = splitRows(order);
  const after = slipMoney.after
    ? {
        label:
          slipMoney.after.kind === 'deliveryFee'
            ? words.basket.deliveryFee
            : (order.discountLabel ?? words.basket.discount),
        amount: formatPeso(slipMoney.after.amount),
      }
    : free
      ? { label: free, amount: formatPeso(0) }
      : null;

  const divider = () =>
    el('div', {
      display: 'flex',
      borderTop: `3px dashed ${RULE}`,
      marginTop: 36,
      marginBottom: 36,
    });
  const money = (label: string, value: string, style: CSSProperties = {}) =>
    el(
      'div',
      { display: 'flex', justifyContent: 'space-between', fontSize: 30, color: MUTED, ...style },
      el('span', {}, label),
      el('span', {}, value),
    );

  const itemRows = items.map((item) =>
    el(
      'div',
      { display: 'flex', flexDirection: 'column', fontSize: 30, marginBottom: 16 },
      el(
        'div',
        { display: 'flex', justifyContent: 'space-between', gap: 24 },
        el('span', { flex: 1 }, item.name),
        el('span', { flexShrink: 0 }, item.price),
      ),
      ...(item.details ?? []).map((detail) =>
        el('span', { fontSize: 26, color: MUTED, paddingLeft: 40, marginTop: 4 }, detail),
      ),
    ),
  );

  // Height: fixed parts plus each item's wrapped rows.
  const itemsHeight = items.reduce(
    (sum, item) =>
      sum +
      16 +
      rowsFor(item.name) * 40 +
      (item.details ?? []).reduce((s, d) => s + 4 + rowsFor(d, 52) * 34, 0),
    0,
  );
  const height =
    PAD * 2 +
    SLIP_PAD * 2 +
    (logo ? LOGO_SIZE + 24 : 0) +
    60 + // shop name
    (address ? rowsFor(address, 60) * 36 + 8 : 0) +
    48 + // order and date
    32 +
    rowsFor(state.word, 40) * 44 +
    24 + // the state box
    36 * 4 + // two dividers
    itemsHeight +
    40 * ((after ? 3 : 2) + split.length) +
    16 +
    40 + // payment line
    (when ? 40 : 0) +
    (qr ? QR_SIZE + 32 + 50 : 0) + // QR and pickup code
    24 +
    rowsFor(words.shop.orderSlip, 52) * 34 +
    40; // slack

  const slip = el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      backgroundColor: PAPER,
      color: INK,
      padding: SLIP_PAD,
      borderRadius: 8,
    },
    // Header: shop, its address when shown, order number and date (the slip's centred header).
    el(
      'div',
      { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' },
      logo
        ? createElement('img', {
            src: logo,
            width: LOGO_SIZE,
            height: LOGO_SIZE,
            style: { borderRadius: 24, marginBottom: 24 },
          })
        : null,
      el('span', { fontSize: 38, fontWeight: 700, letterSpacing: 4 }, info.name),
      address ? el('span', { fontSize: 26, color: MUTED, marginTop: 8 }, address) : null,
      el(
        'span',
        { fontSize: 28, color: MUTED, marginTop: 16 },
        `${summaryOrderNo(order.orderNo)} · ${receiptDate(order.placedAt)}`,
      ),
      // What the order and its payment are now (T170).
      el(
        'span',
        {
          display: 'flex',
          justifyContent: 'center',
          width: '100%',
          marginTop: 32,
          padding: '10px 16px',
          border: `4px solid ${INK}`,
          fontSize: 30,
          fontWeight: 700,
          letterSpacing: 2,
          textAlign: 'center',
        },
        state.word.toUpperCase(),
      ),
    ),
    divider(),
    el('div', { display: 'flex', flexDirection: 'column' }, ...itemRows),
    divider(),
    el(
      'div',
      { display: 'flex', flexDirection: 'column', gap: 8 },
      money(words.basket.subtotal, formatPeso(slipMoney.subtotal)),
      after ? money(after.label, after.amount) : null,
      money(words.basket.total, formatPeso(order.totals.total), {
        fontSize: 38,
        fontWeight: 700,
        color: INK,
        paddingTop: 8,
      }),
      ...split.map((row) => money(row.label, row.amount)),
    ),
    // The code block: payment, the time it is for, the receipt's QR and the pickup code.
    el(
      'div',
      { display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 48 },
      el(
        'span',
        { fontSize: 28, fontWeight: 700 },
        words.receipt.paidWith(paidWays(order), paymentStateWord(order)),
      ),
      when ? el('span', { fontSize: 28, fontWeight: 700, marginTop: 8 }, when) : null,
      qr
        ? createElement('img', {
            src: qr,
            width: QR_SIZE,
            height: QR_SIZE,
            style: { marginTop: 24 },
          })
        : null,
      qr
        ? el(
            'span',
            { fontSize: 34, fontWeight: 700, letterSpacing: 6, marginTop: 24 },
            words.receipt.slipCode(order.pickupCode, order.type),
          )
        : null,
      el(
        'span',
        { fontSize: 24, color: MUTED, marginTop: 24, textAlign: 'center' },
        words.shop.orderSlip,
      ),
    ),
  );

  const picture = el(
    'div',
    {
      display: 'flex',
      width: '100%',
      height: '100%',
      backgroundColor: page,
      padding: PAD,
      fontFamily: 'sans-serif',
    },
    slip,
  );

  return new ImageResponse(picture, {
    width: WIDTH,
    height,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, no-store',
    },
  });
}
