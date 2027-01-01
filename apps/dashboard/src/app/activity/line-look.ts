import {
  BadgeCheckIcon,
  BadgePercentIcon,
  CameraIcon,
  CircleXIcon,
  ClipboardListIcon,
  CoffeeIcon,
  GiftIcon,
  BanknoteArrowDownIcon,
  BanknoteArrowUpIcon,
  HandCoinsIcon,
  HandIcon,
  LinkIcon,
  LockIcon,
  LockOpenIcon,
  KeyRoundIcon,
  PackageCheckIcon,
  PackagePlusIcon,
  PackageXIcon,
  PauseCircleIcon,
  PencilIcon,
  SmartphoneIcon,
  StampIcon,
  StoreIcon,
  TagIcon,
  Undo2Icon,
  UserCheckIcon,
  UserPenIcon,
  UserPlusIcon,
  UserXIcon,
  WalletCardsIcon,
  type LucideIcon,
  TicketPercentIcon,
} from 'lucide-react';
import {
  activityWords,
  actorKey,
  askedWords,
  askWords,
  cashInFor,
  cashOutFor,
  DISCOUNT_WHY,
  discountWords,
  drawerGap,
  formatPeso,
  RETURN_WHY,
  teamWords,
  words,
  type ActivityKind,
  type ActivityLine,
  type Actor,
} from '@smartapp/core';
import { gapText, whoseInLine } from '../drawers/drawer-text.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';

const W = activityWords;
const L = W.line;

// Money that goes out and stamps stand out; the rest stays quiet, so the list can be read at a glance.
export const MONEY = 'bg-warning-soft text-warning-text';
export const MEMBER = 'bg-member-soft text-member-text';
const TEAM = 'bg-info-soft text-info-text';
const QUIET = 'bg-muted text-muted-foreground';

export interface LineLook {
  icon: LucideIcon;
  tone: string;
}

const LOOK: Readonly<Record<ActivityKind, LineLook>> = {
  give_back: { icon: HandCoinsIcon, tone: MONEY },
  cancelled: { icon: CircleXIcon, tone: MONEY },
  asked: { icon: HandIcon, tone: QUIET },
  discount: { icon: BadgePercentIcon, tone: MONEY },
  discount_off: { icon: BadgePercentIcon, tone: QUIET },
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
  stock_started: { icon: ClipboardListIcon, tone: QUIET },
  stock_counted: { icon: ClipboardListIcon, tone: QUIET },
  stock_added: { icon: PackagePlusIcon, tone: QUIET },
  voucher_added: { icon: TicketPercentIcon, tone: MONEY },
  voucher_changed: { icon: TicketPercentIcon, tone: MONEY },
  voucher_off: { icon: TicketPercentIcon, tone: QUIET },
  voucher_on: { icon: TicketPercentIcon, tone: MONEY },
  voucher_removed: { icon: TicketPercentIcon, tone: QUIET },
  account_added: { icon: WalletCardsIcon, tone: MONEY },
  account_changed: { icon: WalletCardsIcon, tone: MONEY },
  account_removed: { icon: WalletCardsIcon, tone: MONEY },
  person_added: { icon: UserPlusIcon, tone: TEAM },
  job_changed: { icon: UserPenIcon, tone: TEAM },
  person_off: { icon: UserXIcon, tone: TEAM },
  person_on: { icon: UserCheckIcon, tone: TEAM },
  pin_new: { icon: KeyRoundIcon, tone: TEAM },
  limit_changed: { icon: HandCoinsIcon, tone: MONEY },
  device_added: { icon: SmartphoneIcon, tone: TEAM },
  device_off: { icon: SmartphoneIcon, tone: QUIET },
  cash_out: { icon: BanknoteArrowUpIcon, tone: MONEY },
  cash_in: { icon: BanknoteArrowDownIcon, tone: QUIET },
  drawer_opened: { icon: LockOpenIcon, tone: QUIET },
  drawer_closed: { icon: LockIcon, tone: QUIET },
  link_changed: { icon: LinkIcon, tone: QUIET },
  shop_busy: { icon: CoffeeIcon, tone: QUIET },
  shop_paused: { icon: PauseCircleIcon, tone: MONEY },
  shop_opened: { icon: StoreIcon, tone: QUIET },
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
  // Something the owner may want to look at.
  look?: string | null;
}

/** What a line says, from its facts; the reasons are the shop's own words. `nameOf` is how this reader names someone. */
export function lineWords(line: ActivityLine, nameOf: (actor: Actor) => string): LineWords {
  switch (line.kind) {
    case 'give_back':
      return {
        text: L.give_back,
        detail: join(
          orderText(line.order),
          line.subject,
          line.why ? RETURN_WHY[line.why] : null,
          words.shop.paymentMethod[line.method],
          line.yes ? askWords.saidYes(nameOf(line.yes)) : null,
        ),
      };
    case 'cancelled':
      return {
        text:
          line.amount > 0
            ? L.cancelledPaid(theOrder(line.order))
            : L.cancelled(theOrder(line.order)),
        detail: join(line.note, line.yes ? askWords.saidYes(nameOf(line.yes)) : null),
      };
    case 'asked':
      return {
        text:
          line.cause === 'cash_out'
            ? askedWords.drawer
            : line.cause === 'discount'
              ? askedWords.discount(line.order && theOrder(line.order))
              : askedWords.line(line.order ? theOrder(line.order) : ''),
        detail: join(
          askedWords.end[line.status](line.answer ? nameOf(line.answer) : W.owner),
          line.reply ? askWords.replies[line.reply].button : null,
        ),
      };
    case 'discount': {
      const [first, ...more] = line.cards;
      const what = first && more.every((c) => c.kind === first.kind) ? first.kind : 'pesos';
      return {
        text: L.discount(L.discountOf[what], theOrder(line.order)),
        detail: join(
          ...line.cards.map((c) => discountWords.row.card(c.name, c.ending)),
          line.why ? DISCOUNT_WHY[line.why] : null,
          line.yes ? askWords.saidYes(nameOf(line.yes)) : null,
        ),
        look: line.again > 0 ? W.cardAgain(line.again) : null,
      };
    }
    case 'discount_off':
      return { text: L.discount_off(theOrder(line.order)), detail: null };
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
          line.count > 0
            ? L.stampsGiven(n, line.member.name, line.unit)
            : L.stampsTaken(n, line.member.name, line.unit),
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
    case 'stock_started':
    case 'stock_counted': {
      const off = line.missing + line.extra > 0 ? L.stockOff(line.missing, line.extra) : null;
      return {
        text: L[line.kind](line.subject ?? L.stockSizes(line.count)),
        detail: line.missing > 0 ? null : off,
        // Something left the shelf without a sale.
        look: line.missing > 0 ? off : null,
      };
    }
    case 'stock_added':
      return { text: L.stock_added(line.qty, line.subject), detail: null };
    case 'cash_out':
      return {
        text: L.cash_out,
        detail: join(
          cashOutFor(line.why, line.note),
          line.yes ? askWords.saidYes(nameOf(line.yes)) : null,
        ),
      };
    case 'cash_in':
      return { text: L.cash_in, detail: cashInFor(line.why, line.note) };
    case 'drawer_opened':
      return { text: L.drawer_opened, detail: null };
    case 'drawer_closed': {
      const own = actorKey(line.whose) === actorKey(line.by);
      const gap = drawerGap(line);
      return {
        text: own ? L.drawer_closed.own : L.drawer_closed.others(whoseInLine(nameOf(line.whose))),
        detail: gap === 0 ? gapText(gap) : null,
        look: gap === 0 ? null : gapText(gap),
      };
    }
    case 'voucher_added':
    case 'voucher_changed':
    case 'voucher_off':
    case 'voucher_on':
    case 'voucher_removed':
    case 'link_changed':
    case 'person_added':
    case 'job_changed':
    case 'person_off':
    case 'person_on':
    case 'pin_new':
    case 'device_added':
    case 'device_off':
      return { text: L[line.kind](line.subject), detail: null };
    case 'shop_busy':
    case 'shop_paused':
    case 'shop_opened':
      return { text: L[line.kind], detail: null };
    case 'limit_changed':
      return { text: L.limit_changed, detail: teamWords.limit.options[line.limit].name };
    default:
      return { text: L[line.kind], detail: line.subject };
  }
}

const orderText = (order: { orderNo: number }) => W.order(orderNoLabel(order.orderNo));
const theOrder = (order: { orderNo: number }) => W.theOrder(orderNoLabel(order.orderNo));
const join = (...parts: (string | null)[]) => parts.filter((p) => p).join(' · ') || null;
