import {
  facebookPageUrl,
  formatPhPhone,
  googleReviewUrl,
  messengerHandle,
  normalisePhPhone,
  settingsWords,
  type LatLng,
  type ShopFacts,
} from '@smartapp/core';

const W = settingsWords.shop;

/** What the owner types for the shop's name, contact and address: Settings and My App use one form (T208). */
export interface ShopDraft {
  name: string;
  city: string;
  phone: string;
  messenger: string;
  facebook: string;
  review: string;
  address: string;
  showAddress: boolean;
  pin: LatLng | null;
  pickupNote: string;
}

export function shopDraftOf(shop: ShopFacts): ShopDraft {
  const c = shop.contact;
  return {
    name: shop.name,
    city: shop.city ?? '',
    phone: c.phone ? formatPhPhone(c.phone) : '',
    messenger: c.messengerUsername ?? '',
    facebook: c.facebookUrl ?? '',
    review: c.googleReviewUrl ?? '',
    address: c.address ?? '',
    showAddress: c.showAddress,
    pin: c.pin,
    pickupNote: c.pickupNote ?? '',
  };
}

const orNull = (text: string): string | null => (text.trim() ? text.trim() : null);

// What is saved (T156): the tidy form when the box reads well, what was typed otherwise (Save is off then).
const tidy = (result: { ok: true; value: string } | { ok: false } | null, text: string) =>
  result === null ? null : result.ok ? result.value : text.trim();

export function shopFactsOf(d: ShopDraft): ShopFacts {
  const phone = normalisePhPhone(d.phone);
  return {
    name: d.name.trim(),
    city: d.city.trim(),
    contact: {
      phone: d.phone.trim() && phone.ok ? phone.e164 : null,
      messengerUsername: tidy(messengerHandle(d.messenger), d.messenger),
      facebookUrl: tidy(facebookPageUrl(d.facebook), d.facebook),
      googleReviewUrl: tidy(googleReviewUrl(d.review), d.review),
      address: orNull(d.address),
      showAddress: d.showAddress,
      pin: d.pin,
      pickupNote: orNull(d.pickupNote),
    },
  };
}

/** What is wrong in each box, in words; undefined when it reads well (or is empty). */
export function shopProblems(d: ShopDraft) {
  return {
    name: d.name.trim() ? undefined : W.nameRequired,
    // Empty is fine: a new shop adds it before it asks to go live (T215).
    city: d.city.trim().length === 1 ? W.cityBad : undefined,
    phone: d.phone.trim() && !normalisePhPhone(d.phone).ok ? W.phoneBad : undefined,
    messenger: messengerHandle(d.messenger)?.ok === false ? W.messengerBad : undefined,
    facebook: facebookPageUrl(d.facebook)?.ok === false ? W.facebookBad : undefined,
    review: googleReviewUrl(d.review)?.ok === false ? W.reviewBad : undefined,
  };
}
