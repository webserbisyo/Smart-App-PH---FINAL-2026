import {
  sameNameKey,
  type AiDelivery,
  type AiLook,
  type AiReading,
  type AiShop,
  type DeliverySettings,
  type OwnerSettings,
  type StorefrontContent,
} from '@smartapp/core';
import { shopDraftOf, shopProblems, type ShopDraft } from '@/app/shop-facts';
import type { Part } from './draft.js';

/** The shop's form with what was read put over it: a box the files said nothing about keeps the shop's own. */
export function shopWith(read: AiShop, now: OwnerSettings['shop']): ShopDraft {
  const kept = shopDraftOf(now);
  const put = (text: string | null, old: string) => (text?.trim() ? text.trim() : old);
  return {
    ...kept,
    phone: put(read.phone, kept.phone),
    messenger: put(read.messenger, kept.messenger),
    facebook: put(read.facebook, kept.facebook),
    address: put(read.address, kept.address),
    city: put(read.city, kept.city),
    pickupNote: put(read.pickupNote, kept.pickupNote),
  };
}

export const MAX_AREAS = 20;

/** Areas are added to the shop's own; one with the same name gets the new fee and time. */
export function deliveryWith(read: AiDelivery, now: DeliverySettings): DeliverySettings {
  const fresh = new Map(read.areas.map((a) => [sameNameKey(a.name), a]));
  const zones = now.zones.map((zone) => {
    const area = fresh.get(sameNameKey(zone.name));
    if (!area) return zone;
    fresh.delete(sameNameKey(zone.name));
    return { ...zone, fee: area.fee, etaText: area.etaText };
  });
  return {
    ...now,
    zones: [
      ...zones,
      ...Array.from(fresh.values(), (area) => ({ id: `zone-${crypto.randomUUID()}`, ...area })),
    ].slice(0, MAX_AREAS),
    freeDeliveryFrom: read.freeDeliveryFrom ?? now.freeDeliveryFrom,
  };
}

export const MAX_BANNERS = 3;

/** The look with the words that were read; a banner goes in only once it has its photo. */
export function lookWith(read: AiLook, now: StorefrontContent): StorefrontContent {
  const text = (value: string | null, old: string | null) => (value?.trim() ? value.trim() : old);
  const banners = read.banners.flatMap((b) =>
    b.photo && b.title.trim()
      ? [
          {
            ref: b.photo,
            alt: b.title.trim(),
            title: b.title.trim(),
            ...(b.description?.trim() ? { description: b.description.trim() } : {}),
          },
        ]
      : [],
  );
  const line = read.announcement?.trim();
  return {
    ...now,
    tagline: text(read.tagline, now.tagline),
    about: text(read.about, now.about),
    look: {
      ...now.look,
      banners: [...now.look.banners, ...banners].slice(0, MAX_BANNERS),
      announcement: line ? { text: line, tone: 'info', endsAt: null } : now.look.announcement,
      // A part that was off would hide what was just added.
      sections: {
        ...now.look.sections,
        ...(line ? { announcement: true } : {}),
        ...(read.about?.trim() ? { about: true } : {}),
        ...(banners.length > 0 ? { banners: true } : {}),
      },
    },
  };
}

/** Something in this part can't be saved yet. */
export function partHasProblem(part: Part, reading: AiReading, settings: OwnerSettings): boolean {
  switch (part) {
    case 'menu':
      return false;
    case 'shop':
      return (
        reading.shop !== null &&
        Object.values(shopProblems(shopWith(reading.shop, settings.shop))).some(Boolean)
      );
    case 'hours':
      return (reading.hours ?? []).some((h) => h.close <= h.open);
    case 'delivery':
      return (reading.delivery?.areas ?? []).some((a) => !a.name.trim() || !a.etaText.trim());
    case 'look':
      return false;
  }
}
