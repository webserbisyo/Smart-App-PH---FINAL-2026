import {
  BadgeCheckIcon,
  CameraIcon,
  CircleXIcon,
  GiftIcon,
  HandCoinsIcon,
  PackageCheckIcon,
  PackageXIcon,
  PencilIcon,
  StampIcon,
  TagIcon,
  Undo2Icon,
  UserPenIcon,
  UserPlusIcon,
  WalletCardsIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  activityWords,
  formatPeso,
  words,
  type ActivityKind,
  type ActivityLine,
} from '@smartapp/core';
import { orderNoLabel } from '@/app/orders/order-ticket-label';

const W = activityWords;
const L = W.line;

// Money that goes out and stamps stand out; the rest stays quiet, so the list can be read at a glance.
export const MONEY = 'bg-warning-soft text-warning-text';
export const MEMBER = 'bg-member-soft text-member-text';
const QUIET = 'bg-muted text-muted-foreground';

export interface LineLook {
  icon: LucideIcon;
  tone: string;
}

const LOOK: Readonly<Record<ActivityKind, LineLook>> = {
  give_back: { icon: HandCoinsIcon, tone: MONEY },
  cancelled: { icon: CircleXIcon, tone: MONEY },
  photo_approved: { icon: BadgeCheckIcon, tone: QUIET },
  photo_refused: { icon: CameraIcon, tone: QUIET },
  order_changed: { icon: PencilIcon, tone: QUIET },
  stamps: { icon: StampIcon, tone: MEMBER },
  stamps_undone: { icon: Undo2Icon, tone: MEMBER },
  prize_given: { icon: GiftIcon, tone: MEMBER },
  member_changed: { icon: UserPenIcon, tone: QUIET },
  price_changed: { icon: TagIcon, tone: QUIET },
  item_sold_out: { icon: PackageXIcon, tone: QUIET },
  item_back: { icon: PackageCheckIcon, tone: QUIET },
  account_added: { icon: WalletCardsIcon, tone: MONEY },
  account_changed: { icon: WalletCardsIcon, tone: MONEY },
  account_removed: { icon: WalletCardsIcon, tone: MONEY },
};

export function lineLook(line: ActivityLine): LineLook {
  // Nothing was paid yet, so no money went out; and a new member is not an edited one.
  if (line.kind === 'cancelled' && line.amount === 0) return { icon: CircleXIcon, tone: QUIET };
  if (line.kind === 'member_changed' && line.what === 'added')
    return { icon: UserPlusIcon, tone: MEMBER };
  return LOOK[line.kind];
}

export interface LineWords {
  // After the name: "gave money back".
  text: string;
  // Under it: which order, what changed, why.
  detail: string | null;
}

/** What a line says, from its facts; the reasons are the shop's own words. */
export function lineWords(line: ActivityLine): LineWords {
  switch (line.kind) {
    case 'give_back':
      return {
        text: L.give_back,
        detail: `${orderText(line.order)} · ${words.shop.paymentMethod[line.method]}`,
      };
    case 'cancelled':
      return {
        text:
          line.amount > 0
            ? L.cancelledPaid(theOrder(line.order))
            : L.cancelled(theOrder(line.order)),
        detail: line.note,
      };
    case 'photo_approved':
      return { text: L.photo_approved, detail: orderText(line.order) };
    case 'photo_refused':
      return { text: L.photo_refused, detail: join(orderText(line.order), line.note) };
    case 'order_changed':
      return {
        text: L.order_changed(theOrder(line.order)),
        detail: W.fromTo(formatPeso(line.before), formatPeso(line.after)),
      };
    case 'stamps': {
      const n = Math.abs(line.count);
      return {
        text:
          line.count > 0 ? L.stampsGiven(n, line.member.name) : L.stampsTaken(n, line.member.name),
        detail: join(line.reason ? words.rewards.reason[line.reason] : null, line.note),
      };
    }
    case 'stamps_undone':
      return { text: L.stampsUndone(line.member.name), detail: null };
    case 'prize_given':
      return { text: L.prize_given(line.member.name), detail: line.subject ?? W.menuPrize };
    case 'member_changed':
      if (!line.member) return { text: L.member.addedMany(line.count), detail: null };
      return { text: L.member[line.what](line.member.name), detail: null };
    case 'price_changed':
      return {
        text: L.price_changed(line.subject),
        detail: W.fromTo(formatPeso(line.before), formatPeso(line.after)),
      };
    case 'item_sold_out':
    case 'item_back':
      return { text: L[line.kind](line.subject), detail: null };
    default:
      return { text: L[line.kind], detail: line.subject };
  }
}

const orderText = (order: { orderNo: number }) => W.order(orderNoLabel(order.orderNo));
const theOrder = (order: { orderNo: number }) => W.theOrder(orderNoLabel(order.orderNo));
const join = (...parts: (string | null)[]) => parts.filter((p) => p).join(' · ') || null;
