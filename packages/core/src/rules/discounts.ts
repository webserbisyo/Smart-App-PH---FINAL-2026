// The sums of a discount at the counter (T231). The API decides; the screens and the sample shop show the same.
import type { ShopKind } from '../schemas/demo-shop.js';
import type { DiscountInput } from '../schemas/discounts.js';

/** Senior citizens and people with a disability: RA 9994 and RA 10754. */
export const CARD_DISCOUNT_PERCENT = 20;

/** Food sold to eat now has the senior and PWD discount by law; clothes and most other goods do not. */
export const TAKES_CARDS: Readonly<Record<ShopKind, boolean>> = { food: true, retail: false };

export type DiscountSum =
  | { kind: 'cards'; percent: number; people: number; cards: number }
  // `from`: what the items cost when the owner or a manager said yes to it; null when nobody had to.
  | { kind: 'pesos'; amount: number; from: number | null };

export function discountSum(input: DiscountInput, from: number | null = null): DiscountSum {
  return input.kind === 'cards'
    ? {
        kind: 'cards',
        percent: CARD_DISCOUNT_PERCENT,
        people: input.people,
        cards: input.cards.length,
      }
    : { kind: 'pesos', amount: input.amount, from };
}

/**
 * What it takes off. `left` is what the items cost after the member's free prize; the delivery fee is never part of it.
 * Cards: the percent of the card holders' own share of the bill, up to the next whole peso, so it is never less than
 * the law gives and nobody has to count centavos. Pesos off with a yes: the yes was for a sale of `from`, so a smaller
 * one gets less off in the same measure. Without that rule "₱300 off ₱1,240" could end as a free burger.
 */
export function discountOff(sum: DiscountSum, left: number): number {
  if (left <= 0) return 0;
  if (sum.kind === 'pesos') {
    const { amount, from } = sum;
    if (from !== null && left < from) return Math.floor((amount * left) / (from * 100)) * 100;
    return Math.min(amount, left);
  }
  const { percent, people, cards } = sum;
  return Math.min(left, Math.ceil((left * percent * cards) / (100 * people * 100)) * 100);
}

/** "4567": all a screen shows of a card's number once it is saved. */
export const cardEnding = (idNo: string) => idNo.replaceAll('-', '').slice(-4);
