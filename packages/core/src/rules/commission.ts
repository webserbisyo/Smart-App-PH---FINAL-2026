// What a delivery app's commission costs a shop in a month, next to our flat fee (the landing page's sliders,
// T214). Money in centavos, like everywhere else. The fee is an argument: these lines run in the browser, and the
// plan catalog would come with them.

const DAYS_IN_MONTH = 30;

export interface CommissionInput {
  ordersPerDay: number;
  /** Average order, in centavos. */
  averageOrder: number;
  /** Commission rate in percent, 0 to 100. */
  rate: number;
  /** Our flat fee for a month. */
  fee: number;
}

export interface CommissionMonth {
  sales: number;
  commission: number;
  /** What stays with the shop when those orders move to its own app; 0 when commission costs less. */
  keep: number;
  /** Moving one order in five already pays for the plan. */
  oneInFivePays: boolean;
}

export function commissionMonth({
  ordersPerDay,
  averageOrder,
  rate,
  fee,
}: CommissionInput): CommissionMonth {
  const sales = ordersPerDay * averageOrder * DAYS_IN_MONTH;
  // Whole pesos: this is an example, not a bill.
  const commission = Math.round((sales * rate) / 100 / 100) * 100;
  return {
    sales,
    commission,
    keep: Math.max(0, commission - fee),
    oneInFivePays: commission / 5 > fee,
  };
}
