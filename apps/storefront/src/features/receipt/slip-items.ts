// The paper slip's rows (T154): one list for the slip on the receipt page, the printed slip and the saved
// picture, so all three show the same lines. Size and add-ons sit under the item, then the line's note,
// and the delivery fee is a row above the subtotal, so the rows add up to it.
import { formatPeso, words, type OrderReceipt } from '@smartapp/core';

export interface SlipItem {
  readonly key: string;
  readonly name: string;
  readonly price: string;
  readonly details: readonly string[];
}

export function slipItems(order: Pick<OrderReceipt, 'lines' | 'totals'>): SlipItem[] {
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
  if (order.totals.deliveryFee > 0) {
    rows.push({
      key: 'delivery-fee',
      name: words.basket.deliveryFee,
      price: formatPeso(order.totals.deliveryFee),
      details: [],
    });
  }
  return rows;
}
