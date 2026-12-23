import * as React from 'react';
import { BanknoteIcon, PercentIcon } from 'lucide-react';
import {
  DOWNPAYMENT_PERCENT,
  DOWNPAYMENT_PICKS,
  DownpaymentSchema,
  downpaymentAmount,
  formatPeso,
  settingsWords,
  type Downpayment,
} from '@smartapp/core';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { Switch } from '@smartapp/ui/components/switch';
import { ChoiceChips } from '@/app/choice-chips';
import { PesoInput } from '@/app/peso-input';
import { RowsCard, SettingsRow } from './settings-row.js';

const W = settingsWords.payments.downpayment;
const OTHER = 'other';
const START: Downpayment = { kind: 'percent', value: 50 };

export const downpaymentReady = (rule: Downpayment | null): boolean =>
  rule === null || DownpaymentSchema.safeParse(rule).success;

const isPick = (rule: Downpayment): boolean =>
  rule.kind === 'percent' && DOWNPAYMENT_PICKS.some((pick) => pick === rule.value);

/**
 * Ask for a downpayment (T195): off until the owner turns it on, then 20%, 30%, 50% or their own percent or
 * peso amount, with what it does to one order under it (T204). It needs a way to pay online, because customers send it before the order is made.
 */
export function DownpaymentCard({
  rule,
  onChange,
  canSend,
  hasCash,
  sampleTotal,
}: {
  rule: Downpayment | null;
  onChange: (rule: Downpayment | null) => void;
  // The shop has a way customers can send money ahead.
  canSend: boolean;
  // Cash or cash on delivery is on: booked orders stop offering it.
  hasCash: boolean;
  // The order the example counts with, the same as the preview's.
  sampleTotal: number;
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
    <RowsCard>
      <SettingsRow
        icon={<PercentIcon />}
        tone="success"
        title={W.title}
        titleFor="downpayment"
        line={canSend ? W.line : W.needsTransfer}
        action={
          <Switch
            id="downpayment"
            checked={rule !== null}
            disabled={!canSend && rule === null}
            onCheckedChange={(on) => onChange(on ? last.current : null)}
          />
        }
      >
        {rule !== null ? (
          <div className="flex flex-col gap-3 pb-2">
            <ChoiceChips
              label={W.howMuch}
              choices={[
                ...DOWNPAYMENT_PICKS.map((pick) => ({
                  value: String(pick),
                  label: W.percent(pick),
                })),
                { value: OTHER, label: W.other },
              ]}
              value={picked}
              onChange={(key) => {
                setOther(key === OTHER);
                if (key !== OTHER) set({ kind: 'percent', value: Number(key) });
              }}
              itemClassName="tabular-nums"
            />
            {picked === OTHER ? (
              <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
                <ChoiceChips
                  label={W.kind}
                  choices={[
                    {
                      value: 'percent',
                      label: (
                        <>
                          <PercentIcon aria-hidden="true" />
                          {W.byPercent}
                        </>
                      ),
                    },
                    {
                      value: 'amount',
                      label: (
                        <>
                          <BanknoteIcon aria-hidden="true" />
                          {W.byAmount}
                        </>
                      ),
                    },
                  ]}
                  value={rule.kind}
                  onChange={(kind) =>
                    set(kind === 'percent' ? START : { kind: 'amount', value: 100_000 })
                  }
                />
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
            {ready ? <Example rule={rule} total={sampleTotal} /> : null}
            {hasCash ? <p className="text-sm text-muted-foreground">{W.cashNote}</p> : null}
          </div>
        ) : null}
      </SettingsRow>
    </RowsCard>
  );
}

/** "On a ₱1,349 order they pay ₱675 now and ₱674 later." */
function Example({ rule, total }: { rule: Downpayment; total: number }) {
  const now = downpaymentAmount(rule, total);
  const E = W.example;
  return (
    <p className="rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
      {E.before(formatPeso(total))}
      <span className="font-bold text-foreground tabular-nums">
        {now < total ? E.now(formatPeso(now)) : E.all}
      </span>
      {now < total ? (
        <>
          {E.and}
          <span className="font-bold text-foreground tabular-nums">
            {E.later(formatPeso(total - now))}
          </span>
        </>
      ) : null}
      .
    </p>
  );
}

function PercentHelp({ ready }: { ready: boolean }) {
  const text = W.percentHelp(DOWNPAYMENT_PERCENT.min, DOWNPAYMENT_PERCENT.max);
  return ready ? <FieldDescription>{text}</FieldDescription> : <FieldError>{text}</FieldError>;
}
