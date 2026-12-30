import { createElement, type CSSProperties, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import {
  oklchToHex,
  parseOklch,
  RECEIPT_START,
  shopPalette,
} from '@smartapp/core';
import { RECEIPT_PAPER } from '@smartapp/core/rules/order-summary';
import {
  receiptDoc,
  stampRows,
  type PrintBlock,
  type TextSize,
} from '@smartapp/core/rules/receipt-paper';
import { qrSvgDataUrl } from '@smartapp/ui/lib/qr-svg';
import { getReceipt, getShop } from '@/server/shop-read';
import { drawableImage, splashIconUrl } from '@/features/install/shop-icons';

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
const RULE = hex(RECEIPT_PAPER.rule);

const WIDTH = 1080;
const PAD = 64; // around the slip
const SLIP_PAD = 64; // inside the slip
// The paper's sizes are dots on the 384-dot roll: the picture is the same paper, wider.
const SCALE = (WIDTH - PAD * 2 - SLIP_PAD * 2) / 384;
const QR_SIZE = 260;
const LOGO_SIZE = 150;
const STAMP_SIZE = 44;

function el(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

const px = (size: TextSize) => Math.round(size * SCALE);

// The picture is as tall as the order needs (a long order is never cut off, a short one has no gap).
function rowsFor(text: string, size: TextSize, share = 1): number {
  const perLine = Math.floor(((WIDTH - PAD * 2 - SLIP_PAD * 2) * share) / (px(size) * 0.55));
  return Math.max(1, Math.ceil(text.length / Math.max(8, perLine)));
}

/**
 * The receipt as a picture (T154, T256): the shop's own receipt, block by block, as its printer prints it and as the
 * slip on the receipt page shows it, on the shop's page colour.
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
  // A PNG the renderer can draw (T170).
  const logoUrl = splashIconUrl(slug, info.logo);
  const settings = order.paper ?? {
    look: RECEIPT_START,
    address: info.contact.showAddress ? info.contact.address : null,
    reviewUrl: info.contact.googleReviewUrl,
    facebookUrl: info.contact.facebookUrl,
  };
  const doc = receiptDoc({
    order,
    shopName: info.name,
    logo: logoUrl,
    shopUrl: `${proto}://${host}/${slug}`,
    settings,
  });
  // Every QR and the logo are fetched side by side.
  const pictures = await Promise.all(
    doc.map((block) =>
      block.kind === 'qr'
        ? qrSvgDataUrl(block.value, INK, PAPER)
        : block.kind === 'logo'
          ? drawableImage(new URL(block.src, request.url))
          : Promise.resolve(null),
    ),
  );

  let height = PAD * 2 + SLIP_PAD * 2 + 40;
  const draw = (block: PrintBlock, picture: string | null): ReactNode => {
    switch (block.kind) {
      case 'logo':
        if (!picture) return null;
        height += LOGO_SIZE + 16;
        return createElement('img', {
          src: picture,
          width: LOGO_SIZE,
          height: LOGO_SIZE,
          style: { borderRadius: 24, marginBottom: 16, alignSelf: 'center' },
        });
      case 'text':
        height += rowsFor(block.text, block.size) * px(block.size) * 1.3;
        return el(
          'div',
          {
            display: 'flex',
            justifyContent: block.center ? 'center' : 'flex-start',
            textAlign: block.center ? 'center' : 'left',
            fontSize: px(block.size),
            fontWeight: block.bold ? 700 : 400,
            lineHeight: 1.3,
            paddingLeft: block.indent ? 40 : 0,
          },
          block.text,
        );
      case 'pair':
        height += rowsFor(block.left, block.size, 0.7) * px(block.size) * 1.3;
        return el(
          'div',
          {
            display: 'flex',
            justifyContent: 'space-between',
            gap: 24,
            fontSize: px(block.size),
            fontWeight: block.bold ? 700 : 400,
            lineHeight: 1.3,
          },
          el('span', { flex: 1 }, block.left),
          el('span', { flexShrink: 0 }, block.right),
        );
      case 'box':
        height += px(20) * 1.3 + 24 + 8;
        return el(
          'div',
          {
            display: 'flex',
            justifyContent: 'center',
            padding: '10px 16px',
            border: `4px solid ${INK}`,
            fontSize: px(20),
            fontWeight: 700,
            textAlign: 'center',
          },
          block.text,
        );
      case 'stamps': {
        const rows = stampRows(block.have, block.goal);
        height += rows.length * (STAMP_SIZE + 10);
        return el(
          'div',
          { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 },
          ...rows.map((row) =>
            el(
              'div',
              { display: 'flex', gap: 10 },
              ...row.map((full) =>
                el('div', {
                  display: 'flex',
                  width: STAMP_SIZE,
                  height: STAMP_SIZE,
                  borderRadius: STAMP_SIZE,
                  border: `5px solid ${INK}`,
                  backgroundColor: full ? INK : PAPER,
                }),
              ),
            ),
          ),
        );
      }
      case 'qr':
        if (!picture) return null;
        height += QR_SIZE + 16;
        return createElement('img', {
          src: picture,
          width: QR_SIZE,
          height: QR_SIZE,
          style: { alignSelf: 'center', marginTop: 16 },
        });
      case 'rule':
        height += 3 + 48;
        return el('div', {
          display: 'flex',
          borderTop: `3px dashed ${RULE}`,
          marginTop: 24,
          marginBottom: 24,
        });
      case 'gap':
        height += Math.round(block.size * SCALE);
        return el('div', { display: 'flex', height: Math.round(block.size * SCALE) });
    }
  };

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
    ...doc.map((block, i) => draw(block, pictures[i] ?? null)),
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
    height: Math.ceil(height),
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, no-store',
    },
  });
}
