import { createContext, useContext } from 'react';
import { redirect } from '@tanstack/react-router';
import { DEMO_SHOPS, words, type MyShop, type PlanTier, type ShopKind } from '@smartapp/core';
import { setMockOwnerSlug, type UserClaims } from '@smartapp/data';
import { adapters, realShops } from './data.js';
import { clearSupport, currentSupport } from './support.js';
import { warmPreview } from './warm-preview.js';

export interface CurrentShop {
  slug: string;
  name: string;
  kind: ShopKind;
  initials: string;
  // The plan when the dashboard opened; useIsPro has the newest.
  plan: PlanTier;
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1] ?? '';
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

/** The shop's name and letters from a team device's answer, for its lock screen (T227). */
export function shopFace({ slug, name, kind, plan }: MyShop): CurrentShop {
  return { slug, name, kind, plan, initials: makeInitials(name) };
}

function shopOf(
  slug: string,
  name: string,
  kind: ShopKind,
  plan: PlanTier = 'starter',
): CurrentShop {
  // Areas still on sample data follow a sample shop; a real shop's own slug changes nothing there.
  if (DEMO_SHOPS.some((shop) => shop.slug === slug)) setMockOwnerSlug(slug);
  if (slug) warmPreview(slug);
  return { slug, name, kind, plan, initials: makeInitials(name) };
}

function sampleShop(slug0: string | undefined): CurrentShop {
  const found = DEMO_SHOPS.find((shop) => shop.slug === slug0);
  return shopOf(found?.slug ?? '', found?.name ?? words.shell.myShop, found?.kind ?? 'food');
}

/**
 * The shop the signed-in owner works in. With shops from the API (decision T116) it is the owner's own shop,
 * and an owner whose sign-up stopped before the shop step goes back to finish it. On sample data it is the
 * owner's demo shop, a food shop by default. In help mode (T91) the founder sees the shop they opened.
 */
/** The shop from the login copy kept on a phone that sells offline (T180), opened with no signal. */
export function shopFromCopy(slug: string, name: string, kind: ShopKind): CurrentShop {
  return shopOf(slug, name, kind);
}

/** The shop a team device belongs to (T227): it comes with the staff login's answer. */
export function shopOfDoor({ slug, name, kind, plan }: MyShop): CurrentShop {
  return shopOf(slug, name, kind, plan);
}

export async function resolveShop(claims: UserClaims): Promise<CurrentShop> {
  const helping = claims.isAdmin ? currentSupport() : null;
  if (helping && realShops) {
    // NestJS answers with the shop being helped while its session is open (the help cookie).
    const helped = await adapters.onboarding.getMyShop();
    if (!helped) {
      clearSupport();
      throw redirect({ to: '/admin' });
    }
    return shopOf(helped.slug, helped.name, helped.kind, helped.plan);
  }
  if (helping || claims.demoShop || !realShops) {
    return sampleShop(helping?.slug ?? claims.demoShop);
  }
  const mine = await adapters.onboarding.getMyShop();
  if (!mine) throw redirect({ to: '/signup' });
  return shopOf(mine.slug, mine.name, mine.kind, mine.plan);
}

export const ShopContext = createContext<CurrentShop | null>(null);

/** The words and icons of this kind of shop. Outside a shop (the lock screen while it loads, /kit) it is food. */
export function useShopKind(): ShopKind {
  return useContext(ShopContext)?.kind ?? 'food';
}

export function useShop(): CurrentShop {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error('useShop must be used inside the signed-in shell');
  return shop;
}
