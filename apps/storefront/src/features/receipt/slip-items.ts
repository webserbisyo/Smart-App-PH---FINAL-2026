// The paper slip's rows (T154): one list for the slip on the receipt page, the printed slip and the saved
// picture, so all three show the same lines. Size and add-ons sit under the item, then the line's note,
// then (only when the order also has a delivery fee) the discount, so the rows add up to Subtotal. The
// fee or the discount follows Subtotal, like checkout (slipTotals, 12-08).
import { formatPeso, words, type OrderReceipt } from '@smartapp/core';
import { slipTotals } from '@smartapp/core/rules/order-summary';

export interface SlipItem {
  readonly key: string;
  readonly name: string;
  readonly price: string;
  readonly details: readonly string[];
}

export function slipItems(
  order: Pick<OrderReceipt, 'lines' | 'totals' | 'discountLabel'>,
): SlipItem[] {
  const rows: SlipItem[] = order.lines.map((line, idx) => {
    const details: string[] = [];
    if (line.variantLabel) details.push(line.variantLabel);
    if (line.optionLabels.length > 0) details.push(`+ ${line.optionLabels.join(', ')}`);
    if (line.note.trim()) details.push(`“${line.note.trim()}”`);
    return {
      key: `${line.itemId}-${line.variantId}-${idx}`,
      name: `${line.qty}x ${line.name}`,
      price: formatPeso(line.lineTotal),
      details,
    };
  });
  const { discountRow } = slipTotals(order.totals);
  if (discountRow > 0) {
    rows.push({
      key: 'discount',
      name: order.discountLabel ?? words.basket.discount,
      price: formatPeso(-discountRow),
      details: [],
    });
  }
  return rows;
}
