import { env } from './env.js';

/**
 * A shop's link for customers: its own address on live (`https://kanto-smash.webserbisyo.com`, decision
 * T105), else the storefront's `/<slug>` (laptop, staging, demo). Paths after it work on both (the
 * storefront's proxy maps `/join` on the shop's address to `/<slug>/join`).
 */
export function storefrontUrl(slug: string): string {
  return env.VITE_SHOP_DOMAIN
    ? `https://${slug}.${env.VITE_SHOP_DOMAIN}`
    : `${env.VITE_STOREFRONT_URL}/${slug}`;
}

/** A voucher's link (T241): opens the shop with the code already in. Shared in chats, so `/v` must never move. */
export const storefrontVoucherUrl = (slug: string, code: string): string =>
  `${storefrontUrl(slug)}/v/${code}`;

/**
 * The shop's App link (T161): its Get the app page, the steps to add the shop to a phone. Printed on the App
 * poster and the App QR, so `/app` must never move.
 */
export function storefrontAppUrl(slug: string): string {
  return `${storefrontUrl(slug)}/app`;
}

/** The fixed part around the name in a shop's link: `nena` + `.webserbisyo.com`, or `shop…/` + `nena`. */
export const SHOP_LINK_FRAME: { before: string; after: string } = env.VITE_SHOP_DOMAIN
  ? { before: '', after: `.${env.VITE_SHOP_DOMAIN}` }
  : { before: `${env.VITE_STOREFRONT_URL.replace(/^https?:\/\//, '')}/`, after: '' };

/** The link as people read it, without https://. */
export const shopLinkText = (slug: string): string =>
  `${SHOP_LINK_FRAME.before}${slug}${SHOP_LINK_FRAME.after}`;
