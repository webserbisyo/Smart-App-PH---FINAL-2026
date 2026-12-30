import {
  cashInFor,
  cashOutFor,
  drawerGap,
  daySlipWords,
  formatClock,
  formatManila,
  formatPeso,
  manilaDate,
  teamDrawerWords,
  type Actor,
  type DrawerDetail,
  type SalesData,
} from '@smartapp/core';
import { gapText } from '../drawers/drawer-text.js';
import { placeName } from '../pay-place.js';
import type { PrintBlock, PrintDoc, TextSize } from './print-doc.js';

export interface DrawerSlipFacts {
  drawer: DrawerDetail;
  // That day's sales; null when they could not be read. The drawer is what the slip is for, so it still prints.
  sales: Pick<SalesData, 'asOf' | 'from' | 'to' | 'money' | 'numbers' | 'path'> | null;
  shopName: string;
}

/** On paper nobody is "You": whoever reads it later was not there. */
export function slipName(actor: Actor): string {
  if (actor.kind === 'staff') return actor.person.name || daySlipWords.owner;
  return actor.kind === 'owner' ? daySlipWords.owner : daySlipWords.support;
}

/** The day a drawer belongs to: the one it was opened on, also when the shop closes past midnight. */
export const slipDay = (drawer: Pick<DrawerDetail, 'openedAt'>): string =>
  manilaDate(drawer.openedAt);

// Room to sign with a pen: 7 mm on the paper.
const SIGN_ROOM = 56;

/**
 * The end-of-day slip (T247): how one closed drawer adds up, what was taken out and put in, and the sales of its day by
 * where the money is. The same numbers as Team, Drawers and Sales. Two lines to sign, for the envelope with the cash.
 */
export function drawerDoc({ drawer, sales, shopName }: DrawerSlipFacts): PrintDoc {
  const W = daySlipWords;
  const D = teamDrawerWords;
  const doc: PrintBlock[] = [];
  const pair = (left: string, right: string, size: TextSize = 18, bold = false) =>
    doc.push({ kind: 'pair', left, right, size, bold });
  const text = (value: string, size: TextSize = 18, bold = false) =>
    doc.push({ kind: 'text', text: value, size, bold });
  const middle = (value: string, size: TextSize, bold = false) =>
    doc.push({ kind: 'text', text: value, size, bold, center: true });
  const rule = () => doc.push({ kind: 'rule' });
  const gap = (size: number) => doc.push({ kind: 'gap', size });

  middle(shopName, 26, true);
  middle(W.title, 18);
  rule();
  text(formatManila(drawer.openedAt, 'full'), 20, true);
  if (drawer.closedAt)
    pair(W.open, D.between(formatClock(drawer.openedAt), formatClock(drawer.closedAt)));
  pair(W.drawerOf, slipName(drawer.by));
  if (drawer.closedBy)
    pair(drawer.counted === null ? W.closedBy : W.countedBy, slipName(drawer.closedBy));

  const { sums, shouldBe, counted } = drawer;
  rule();
  text(W.cash, 20, true);
  pair(D.opening, formatPeso(drawer.opening));
  if (sums) {
    pair(D.cashIn(sums.cashInTimes), formatPeso(sums.cashIn));
    if (sums.cashBack > 0) pair(D.cashBack, formatPeso(-sums.cashBack));
    if (sums.movedIn > 0) pair(D.movedIn, formatPeso(sums.movedIn));
    if (sums.movedOut > 0) pair(D.movedOut, formatPeso(-sums.movedOut));
  }
  if (shouldBe !== null) pair(D.should, formatPeso(shouldBe), 20, true);
  if (counted !== null) pair(D.wasCounted, formatPeso(counted), 20, true);
  gap(8);
  doc.push({ kind: 'box', text: gapText(drawerGap(drawer)) });
  if (drawer.late) {
    gap(6);
    text(W.late(formatPeso(drawer.late.amount)), 16);
  }

  if (drawer.moves.length > 0) {
    rule();
    text(D.moves, 20, true);
    for (const move of drawer.moves) {
      const out = move.kind === 'out';
      pair(
        move.kind === 'out' ? cashOutFor(move.why, move.note) : cashInFor(move.why, move.note),
        formatPeso(out ? -move.amount : move.amount),
      );
      const yes = move.kind === 'out' && move.yes ? ` · ${D.saidYes(slipName(move.yes))}` : '';
      doc.push({
        kind: 'text',
        text: `${slipName(move.by)}, ${formatClock(move.at)}${yes}`,
        size: 16,
        indent: true,
      });
    }
  }

  // Older days than Sales goes back to are moved inside its year: never another day's sales under this date.
  const day = slipDay(drawer);
  if (sales && sales.from === day && sales.to === day) doc.push(...daySales(sales, day));

  rule();
  for (const who of [W.sign.counted, W.sign.checked]) {
    gap(SIGN_ROOM);
    rule();
    middle(who, 16);
  }
  gap(8);
  middle(W.footer, 16);
  return doc;
}

function daySales(sales: NonNullable<DrawerSlipFacts['sales']>, day: string): PrintBlock[] {
  const W = daySlipWords.sales;
  const { money, numbers, path } = sales;
  const row = (left: string, amount: number, bold = false): PrintBlock => ({
    kind: 'pair',
    left,
    right: formatPeso(amount),
    size: bold ? 20 : 18,
    bold,
  });
  // What came in by where it is, then what did not yet: together they are the total.
  // Printed before the day is over: more can still come in.
  const soFar = manilaDate(sales.asOf) === day;
  return [
    { kind: 'rule' },
    {
      kind: 'text',
      text: soFar ? W.soFar(formatClock(sales.asOf)) : W.title,
      size: 20,
      bold: true,
    },
    ...money.places
      .filter((p) => p.paid > 0)
      .map((p) => {
        const name = p.kind === 'drawer' ? W.cash : placeName(p.kind, p.bank);
        return row(p.ending ? `${name} ...${p.ending}` : name, p.paid);
      }),
    ...(money.toCheck > 0 ? [row(W.toCheck, money.toCheck)] : []),
    ...(money.notPaid > 0 ? [row(W.toCollect, money.notPaid)] : []),
    row(W.total(numbers.orders), numbers.sales, true),
    ...(path.discounts > 0 ? [row(W.discounts, path.discounts)] : []),
    ...(path.givenBack > 0 ? [row(W.givenBack, path.givenBack)] : []),
  ];
}
