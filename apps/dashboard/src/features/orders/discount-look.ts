import {
  AccessibilityIcon,
  BadgePercentIcon,
  CircleAlertIcon,
  HandHeartIcon,
  HeartHandshakeIcon,
  HeartIcon,
  PackagePlusIcon,
  TicketPercentIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  cardEnding,
  DISCOUNT_WHY,
  discountWords,
  voucherLabel,
  type CardKind,
  type DiscountInput,
  type DiscountWhy,
  type OrderDiscount,
} from '@smartapp/core';

const W = discountWords;

// What the first row of the window offers. Pesos off is the only one a shop without food has.
export const DISCOUNT_TILES = ['senior', 'pwd', 'voucher', 'pesos'] as const;
export type DiscountTile = (typeof DISCOUNT_TILES)[number];

export const TILE_LOOK: Readonly<Record<DiscountTile, { icon: LucideIcon; tone: string }>> = {
  senior: { icon: HandHeartIcon, tone: 'bg-chart-1/15 text-chart-1' },
  pwd: { icon: AccessibilityIcon, tone: 'bg-chart-3/15 text-chart-3' },
  voucher: { icon: TicketPercentIcon, tone: 'bg-chart-5/15 text-chart-5' },
  pesos: { icon: BadgePercentIcon, tone: 'bg-chart-2/15 text-chart-2' },
};

export const WHY_ICON: Readonly<Record<DiscountWhy, LucideIcon>> = {
  suki: HeartIcon,
  many: PackagePlusIcon,
  flaw: CircleAlertIcon,
  sorry: HeartHandshakeIcon,
};

/** How a discount that is on reads, on the screen where it is given and on its order. */
export interface DiscountLook {
  icon: LucideIcon;
  tone: string;
  // "Senior", "Senior and PWD", "Pesos off".
  label: string;
  // "Lourdes Reyes ••2217", "2 cards, 4 people", "Suki".
  line: string;
}

function cardsLook(
  cards: readonly { kind: CardKind; name: string; ending: string }[],
  people: number,
): DiscountLook {
  const [first, ...more] = cards;
  const line = !first
    ? ''
    : more.length > 0
      ? W.row.many(cards.length, people)
      : [W.row.card(first.name, first.ending), people > 1 ? W.row.shared(people) : null]
          .filter(Boolean)
          .join(' · ');
  return {
    ...TILE_LOOK[first?.kind ?? 'senior'],
    label: W.row.cards(cards.map((card) => card.kind)),
    line,
  };
}

const pesosLook = (why: DiscountWhy, yes: string | null): DiscountLook => ({
  ...TILE_LOOK.pesos,
  label: W.tiles.pesos,
  line: W.row.why(DISCOUNT_WHY[why], yes),
});

/** The discount on the screen, not saved yet. `yes`: who said yes to it. */
export const lookOfInput = (input: DiscountInput, yes: string | null): DiscountLook =>
  input.kind === 'cards'
    ? cardsLook(
        input.cards.map((card) => ({ ...card, ending: cardEnding(card.idNo) })),
        input.people,
      )
    : pesosLook(input.why, yes);

/** A voucher (T241): what it gives, and its code. Until the price check knows it, the code alone. */
export const lookOfVoucher = (code: string, title: string | null): DiscountLook => ({
  ...TILE_LOOK.voucher,
  label: title ?? W.tiles.voucher,
  line: title === null ? code : voucherLabel(code),
});

/** The discount on an order. Who gave it and who said yes have their own line there. */
export const lookOfGiven = (given: OrderDiscount): DiscountLook =>
  given.kind === 'cards' ? cardsLook(given.cards, given.people) : pesosLook(given.why, null);
