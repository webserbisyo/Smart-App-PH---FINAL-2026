import type * as React from 'react';
import { CheckIcon, HourglassIcon, XIcon } from 'lucide-react';
import {
  formatManila,
  formatPeso,
  proWords,
  settingsWords,
  words,
  type PlanPayment,
  type PlanPaymentStatus,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@smartapp/ui/components/card';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@smartapp/ui/components/table';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { cn } from 'cn';
import { dayLabel } from '../status.js';

const W = settingsWords.plan;
const C = W.columns;

const STATUS: Record<PlanPaymentStatus, { icon: React.ReactNode; chip: string; text: string }> = {
  pending: {
    icon: <HourglassIcon />,
    chip: 'bg-warning-soft text-warning-text',
    text: 'text-warning-text',
  },
  approved: {
    icon: <CheckIcon />,
    chip: 'bg-success-soft text-success-text',
    text: 'text-success-text',
  },
  rejected: {
    icon: <XIcon />,
    chip: 'bg-destructive/10 text-destructive-text',
    text: 'text-destructive-text',
  },
  voided: {
    icon: <XIcon />,
    chip: 'bg-muted text-muted-foreground',
    text: 'text-muted-foreground',
  },
};

/** "1 month, until Fri 22 Jan"; only an approved payment pays up to a day. */
function paidFor(p: PlanPayment): string {
  const length = W.monthsOption(p.months);
  // Starter is what every shop pays for, so only a payment for another plan names it (T225).
  const months = p.tier === 'starter' ? length : proWords.plan.paidFor(W.tier[p.tier], length);
  return p.status === 'approved' ? `${months}, ${W.until(dayLabel(p.coversUntil))}` : months;
}

/** Every payment for the plan (T203): a table on a tablet or laptop, rows on a phone. */
export function PaymentsList({
  payments,
  checking,
  phone,
}: {
  payments: readonly PlanPayment[];
  /** A payment is with us now: it stands on the plan's card, not here yet. */
  checking: boolean;
  phone: boolean;
}) {
  return (
    <Card className="shrink-0 gap-2 pb-1">
      <CardHeader className="md:px-5">
        <CardTitle className="text-base font-bold">{W.historyCard}</CardTitle>
      </CardHeader>
      {payments.length === 0 ? (
        <CardContent className="pb-3 text-sm text-muted-foreground md:px-5">
          {checking ? W.historyChecking : W.noHistory}
        </CardContent>
      ) : phone ? (
        <PaymentRows payments={payments} />
      ) : (
        <PaymentTable payments={payments} />
      )}
    </Card>
  );
}

function PaymentTable({ payments }: { payments: readonly PlanPayment[] }) {
  return (
    // The narrower the card, the fewer columns: what is dropped sits under the date instead.
    <div className="@container px-2">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="text-muted-foreground">{C.date}</TableHead>
            <TableHead className="text-muted-foreground">{C.paidFor}</TableHead>
            <TableHead className="hidden text-muted-foreground @xl:table-cell">
              {C.paidWith}
            </TableHead>
            <TableHead className="hidden text-muted-foreground @2xl:table-cell">
              {C.reference}
            </TableHead>
            <TableHead className="text-right text-muted-foreground">{C.amount}</TableHead>
            <TableHead className="text-muted-foreground">{C.status}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((p) => {
            const status = STATUS[p.status];
            const method = words.shop.paymentMethod[p.method];
            return (
              <TableRow key={p.id}>
                <TableCell className="py-3 tabular-nums">
                  <span className="block font-bold">{formatManila(p.submittedAt, 'date')}</span>
                  <span className="block text-xs text-muted-foreground @2xl:hidden">
                    <span className="@xl:hidden">{method} </span>
                    {p.reference}
                  </span>
                </TableCell>
                <TableCell className="py-3 whitespace-normal tabular-nums">
                  {paidFor(p)}
                  {p.credit > 0 ? (
                    <span className="block text-xs text-muted-foreground">
                      {proWords.plan.less(formatPeso(p.credit))}
                    </span>
                  ) : null}
                  {p.receiptNo ? (
                    <span className="block text-xs text-muted-foreground">
                      {W.receipt(p.receiptNo)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden py-3 @xl:table-cell">
                  <span className="flex items-center gap-2">
                    <PayMethodBadge method={p.method} className="size-9 rounded-lg" />
                    {method}
                  </span>
                </TableCell>
                <TableCell className="hidden py-3 text-muted-foreground tabular-nums @2xl:table-cell">
                  {p.reference}
                </TableCell>
                <TableCell className="py-3 text-right font-extrabold tabular-nums">
                  {formatPeso(p.amount)}
                </TableCell>
                <TableCell className="py-3">
                  <Badge className={cn('gap-1 font-bold [&_svg]:size-3', status.chip)}>
                    {status.icon}
                    {W.paymentStatus[p.status]}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function PaymentRows({ payments }: { payments: readonly PlanPayment[] }) {
  return (
    <ItemGroup className="gap-0 divide-y divide-border">
      {payments.map((p) => (
        <Item key={p.id} role="listitem" className="flex-nowrap rounded-none px-4 py-3">
          <ItemMedia>
            <PayMethodBadge method={p.method} className="rounded-xl" />
          </ItemMedia>
          <ItemContent className="min-w-0 gap-0">
            <ItemTitle className="font-bold tabular-nums">
              {formatManila(p.submittedAt, 'date')}
            </ItemTitle>
            <ItemDescription className="text-xs tabular-nums">{paidFor(p)}</ItemDescription>
            {p.credit > 0 ? (
              <ItemDescription className="text-xs tabular-nums">
                {proWords.plan.less(formatPeso(p.credit))}
              </ItemDescription>
            ) : null}
            {p.receiptNo || p.reference ? (
              <ItemDescription className="text-xs tabular-nums">
                {p.receiptNo ? W.receipt(p.receiptNo) : p.reference}
              </ItemDescription>
            ) : null}
          </ItemContent>
          <ItemActions className="flex-col items-end gap-0.5">
            <span className="text-base font-extrabold tabular-nums">{formatPeso(p.amount)}</span>
            <span className={cn('text-xs font-bold', STATUS[p.status].text)}>
              {W.paymentStatus[p.status]}
            </span>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}
