import * as React from 'react';
import { BanknoteIcon, PercentIcon } from 'lucide-react';
import {
  DOWNPAYMENT_PERCENT,
  DOWNPAYMENT_PICKS,
  DownpaymentSchema,
  settingsWords,
  type Downpayment,
} from '@smartapp/core';
import { Card, CardContent } from '@smartapp/ui/components/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { PesoInput } from '@/app/peso-input';
import { SwitchRow } from './settings-ui.js';

const W = settingsWords.payments.downpayment;
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';
const PICK = cn('h-11 flex-1 rounded-xl px-2 font-semibold tabular-nums', PRESSED);
const OTHER = 'other';
const START: Downpayment = { kind: 'percent', value: 50 };
const KINDS = ['percent', 'amount'] as const;

export const downpaymentReady = (rule: Downpayment | null): boolean =>
  rule === null || DownpaymentSchema.safeParse(rule).success;

const isPick = (rule: Downpayment): boolean =>
  rule.kind === 'percent' && DOWNPAYMENT_PICKS.some((pick) => pick === rule.value);

/**
 * Ask for a downpayment (T195): off until the owner turns it on, then 30%, 50% or their own percent or peso
 * amount. It needs a way to pay online, because customers send it before the order is made.
 */
export function DownpaymentCard({
  rule,
  onChange,
  canSend,
  hasCash,
}: {
  rule: Downpayment | null;
  onChange: (rule: Downpayment | null) => void;
  // The shop has a way customers can send money ahead.
  canSend: boolean;
  // Cash or cash on delivery is on: booked orders stop offering it.
  hasCash: boolean;
}) {
  const [other, setOther] = React.useState(rule !== null && !isPick(rule));
  // Turning it off and on again brings back what was set.
  const last = React.useRef<Downpayment>(rule ?? START);
  const set = (next: Downpayment) => {
    last.current = next;
    onChange(next);
  };
  const picked = rule === null ? null : other || !isPick(rule) ? OTHER : String(rule.value);
  const ready = downpaymentReady(rule);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <SwitchRow
          id="downpayment"
          icon={<PercentIcon />}
          label={W.title}
          help={!canSend ? W.needsTransfer : rule === null ? W.off : W.on}
          checked={rule !== null}
          disabled={!canSend && rule === null}
          onCheckedChange={(on) => onChange(on ? last.current : null)}
        />
        {rule !== null ? (
          <div className="flex flex-col gap-4 sm:pl-12">
            <ToggleGroup
              value={picked === null ? [] : [picked]}
              onValueChange={(next) => {
                const [key] = next;
                if (key === undefined) return;
                setOther(key === OTHER);
                if (key !== OTHER) set({ kind: 'percent', value: Number(key) });
              }}
              aria-label={W.howMuch}
              spacing={2}
              className="flex w-full"
            >
              {DOWNPAYMENT_PICKS.map((pick) => (
                <ToggleGroupItem key={pick} value={String(pick)} variant="outline" className={PICK}>
                  {W.percent(pick)}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value={OTHER} variant="outline" className={PICK}>
                {W.other}
              </ToggleGroupItem>
            </ToggleGroup>
            {picked === OTHER ? (
              <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
                <ToggleGroup
                  value={[rule.kind]}
                  onValueChange={(next) => {
                    const kind = KINDS.find((k) => k === next[0]);
                    if (kind && kind !== rule.kind)
                      set(kind === 'percent' ? START : { kind, value: 100_000 });
                  }}
                  aria-label={W.kind}
                  spacing={2}
                  className="grid w-full grid-cols-2"
                >
                  <ToggleGroupItem value="percent" variant="outline" className={PICK}>
                    <PercentIcon aria-hidden="true" />
                    {W.byPercent}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="amount" variant="outline" className={PICK}>
                    <BanknoteIcon aria-hidden="true" />
                    {W.byAmount}
                  </ToggleGroupItem>
                </ToggleGroup>
                {rule.kind === 'percent' ? (
                  <Field data-invalid={!ready || undefined}>
                    <FieldLabel htmlFor="downpayment-percent">{W.percentLabel}</FieldLabel>
                    <InputGroup className="h-11 bg-card sm:w-40 md:h-9">
                      <InputGroupInput
                        id="downpayment-percent"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={2}
                        className="tabular"
                        aria-invalid={!ready || undefined}
                        value={rule.value === 0 ? '' : String(rule.value)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          set({ kind: 'percent', value: Number(digits) });
                        }}
                      />
                      <InputGroupAddon align="inline-end">%</InputGroupAddon>
                    </InputGroup>
                    <PercentHelp ready={ready} />
                  </Field>
                ) : (
                  <Field data-invalid={!ready || undefined}>
                    <FieldLabel htmlFor="downpayment-amount">{W.amountLabel}</FieldLabel>
                    <PesoInput
                      id="downpayment-amount"
                      className="sm:w-40"
                      value={rule.value}
                      invalid={!ready}
                      onChange={(value) => set({ kind: 'amount', value })}
                    />
                    <FieldDescription>{W.amountHelp}</FieldDescription>
                  </Field>
                )}
              </div>
            ) : null}
            {hasCash ? <p className="text-xs text-muted-foreground">{W.cashNote}</p> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PercentHelp({ ready }: { ready: boolean }) {
  const text = W.percentHelp(DOWNPAYMENT_PERCENT.min, DOWNPAYMENT_PERCENT.max);
  return ready ? <FieldDescription>{text}</FieldDescription> : <FieldError>{text}</FieldError>;
}
