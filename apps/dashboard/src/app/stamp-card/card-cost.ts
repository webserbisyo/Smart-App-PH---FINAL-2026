import { variantLabel, type OwnerItem, type Reward, type StampRule } from '@smartapp/core';

// "₱10 back for every ₱100" is the share a custom prize is measured against.
const CUSTOM_SHARE = 0.1;

export interface CardCost {
  // Paid orders a member needs, after the welcome stamp.
  orders: number;
  // Centavos they spend at least before the prize; null while any order gets a stamp.
  spend: number | null;
  // What the prize takes off, or sells for; null for a custom prize or while nothing is picked.
  worth: number | null;
  // Centavos given back for every ₱100 spent, at most.
  backPerHundred: number | null;
  // For a custom prize: what it may cost to give back ₱10 for every ₱100.
  tenBackWorth: number | null;
}

/** What a stamp card gives away against what it brings in (T200), from the numbers on the page. */
export function cardCost(
  rule: Pick<StampRule, 'minOrderTotal' | 'stampsNeeded' | 'welcomeStamps'>,
  worth: number | null,
): CardCost {
  const orders = Math.max(1, rule.stampsNeeded - rule.welcomeStamps);
  const spend = rule.minOrderTotal > 0 ? orders * rule.minOrderTotal : null;
  return {
    orders,
    spend,
    worth,
    backPerHundred: spend !== null && worth !== null ? (worth / spend) * 10_000 : null,
    tenBackWorth: spend !== null ? Math.round((spend * CUSTOM_SHARE) / 100) * 100 : null,
  };
}

/** The prize's price today: the peso off, or the free item in the size picked. */
export function prizeWorth(reward: Reward, item: OwnerItem | undefined): number | null {
  if (reward.kind === 'discount') return reward.amount && reward.amount > 0 ? reward.amount : null;
  if (reward.kind === 'custom' || !item) return null;
  const variant = item.variants.find((v) => v.id === reward.variantId) ?? item.variants[0];
  return variant?.price ?? null;
}

// The longest reward title the database keeps.
const TITLE_MAX = 60;

/** The reward for one item in one size, titled the way members read it. */
export function freeItemReward(
  item: OwnerItem,
  variantId: string | null,
  base: Reward,
  titleOf: (name: string, variant: string | null) => string,
): Reward {
  const variant = item.variants.find((v) => v.id === variantId) ?? item.variants[0];
  const label = variant && item.variants.length > 1 ? variantLabel(variant) : null;
  return {
    ...base,
    kind: 'free_item',
    amount: null,
    itemId: item.id,
    variantId: variant?.id ?? null,
    title: titleOf(item.name, label).slice(0, TITLE_MAX).trim(),
    image: item.photos[0] ?? null,
    quantityTotal: null,
    quantityLeft: null,
    onePerCustomer: false,
  };
}
