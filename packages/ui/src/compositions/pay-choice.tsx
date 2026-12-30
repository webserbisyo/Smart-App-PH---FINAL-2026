'use client';

import { AlertTriangleIcon, HandCoinsIcon } from 'lucide-react';
import { words, type PaymentOption } from '@smartapp/core';
import { Field, FieldLabel, FieldTitle } from '@smartapp/ui/components/field';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { PayMethodBadge } from './pay-method-icon';

// Checkout's payment step, shared with the dashboard's Settings › Payments preview (T229). The options come
// from core `resolvePaymentOptions` in both, so what an owner sees there is what checkout offers.

/** The ways to pay as cards: icon, name, Recommended, and why one can't be picked. */
export function PayChoice({
  options,
  selected,
  onSelect,
  paidAhead,
  idPrefix = 'pay',
}: {
  options: readonly PaymentOption[];
  // The picked account's id (T84): each way to pay, and each bank, is its own option.
  selected: string | null;
  onSelect: (option: PaymentOption) => void;
  // An order booked ahead that asks for a downpayment (T195): says so above the ways to send it.
  paidAhead: boolean;
  // Two pickers on one page need their own ids.
  idPrefix?: string | undefined;
}) {
  return (
    <>
      {paidAhead ? (
        <Alert variant="info">
          <HandCoinsIcon aria-hidden="true" />
          <AlertDescription>{words.shop.downpayment.note}</AlertDescription>
        </Alert>
      ) : null}
      <RadioGroup
        value={selected ?? ''}
        onValueChange={(value) => {
          const option = options.find((o) => o.accountId === value);
          if (option) onSelect(option);
        }}
        className="gap-2"
      >
        {options.map((option) => {
          const id = `${idPrefix}-${option.accountId}`;
          return (
            <FieldLabel
              key={option.accountId}
              htmlFor={id}
              className={`rounded-2xl ${option.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <Field
                orientation="horizontal"
                data-disabled={option.disabled ? 'true' : undefined}
                className="min-h-14 items-center gap-3 px-3.5"
              >
                <PayMethodBadge method={option.method} />
                <FieldTitle className="min-w-0 flex-1 flex-wrap gap-x-2 gap-y-1 text-base">
                  <span>{option.label}</span>
                  {option.isRecommended ? (
                    <Badge variant="secondary" size="lg" radius="full">
                      {words.checkout.recommended}
                    </Badge>
                  ) : null}
                </FieldTitle>
                <RadioGroupItem value={option.accountId} id={id} disabled={option.disabled} />
              </Field>
              {option.disabled && option.disabledReason ? (
                <div className="px-3.5 pb-3">
                  <Alert variant="warning" className="py-2">
                    <AlertTriangleIcon aria-hidden="true" />
                    <AlertDescription>{option.disabledReason}</AlertDescription>
                  </Alert>
                </div>
              ) : null}
            </FieldLabel>
          );
        })}
      </RadioGroup>
    </>
  );
}
