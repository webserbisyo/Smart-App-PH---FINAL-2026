import {
  PiggyBankIcon,
  ReceiptTextIcon,
  ShoppingBasketIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, formatPesoShort, salesWords } from '@smartapp/core';
import { aboutPeso, type Metric } from './numbers.js';

export interface MetricLook {
  label: string;
  icon: LucideIcon;
  tile: string;
  text: string;
  bar: string;
  full: (n: number) => string;
  short: (n: number) => string;
}

const count = (n: number) => String(n);
const W = salesWords.metrics;

// One chart colour per number (T84), so the bars change colour with the tile you tap. Status colours stay out.
export const METRIC_LOOK: Readonly<Record<Metric, MetricLook>> = {
  sales: {
    label: W.sales,
    icon: WalletIcon,
    tile: 'bg-chart-1/15 text-chart-1',
    text: 'text-chart-1',
    bar: 'bg-chart-1',
    full: formatPeso,
    short: formatPesoShort,
  },
  orders: {
    label: W.orders,
    icon: ReceiptTextIcon,
    tile: 'bg-chart-4/15 text-chart-4',
    text: 'text-chart-4',
    bar: 'bg-chart-4',
    full: count,
    short: count,
  },
  average: {
    label: W.average,
    icon: ShoppingBasketIcon,
    tile: 'bg-chart-3/15 text-chart-3',
    text: 'text-chart-3',
    bar: 'bg-chart-3',
    full: aboutPeso,
    short: formatPesoShort,
  },
  left: {
    label: W.left,
    icon: PiggyBankIcon,
    tile: 'bg-chart-2/15 text-chart-2',
    text: 'text-chart-2',
    bar: 'bg-chart-2',
    full: aboutPeso,
    short: formatPesoShort,
  },
};
