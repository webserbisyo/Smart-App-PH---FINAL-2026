import { BanknoteIcon, CircleAlertIcon, HandCoinsIcon, InfoIcon } from 'lucide-react';
import { formatPeso, newOrderWords, paymentLabel, type Storefront } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Switch } from '@smartapp/ui/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { NoDrawer } from '@/app/drawers/no-drawer';
import { Notice } from '@/app/notice';
import { PesoInput, pesoText } from '@/app/peso-input';
import { cashPresets, partValid, type Draft } from './draft.js';
import { choiceKey, isTransfer, MethodTiles, payChoices } from './pay-fields.js';

const W = newOrderWords;
const PRESSED = 'aria-pressed:bg-primary aria-pressed:text-primary-foreground';

/**
 * Charge (T185): a walk-in paid at the counter. Paid with, then for cash the amount handed over (quick
 * amounts, or typed) and the change to give; for a transfer, a reminder to check the phone. Already
 * handed over marks it Done at once. Customer pays later saves it as not paid, or part paid.
 * The cash received stays on this screen and the finish screen only (no database change).
 */
export function ChargeFields({
  draft,
  onChange,
  storefront,
  total,
  received,
  onReceived,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  storefront: Storefront;
  total: number;
  // Cash handed over, in centavos; 0 while not typed.
  received: number;
  onReceived: (centavos: number) => void;
}) {
  const later = draft.paidKind !== 'paid';
  const cash = draft.paymentMethod === 'cash';
  const change = received - total;
  const method =
    payChoices(storefront, draft.type).find((c) => c.key === choiceKey(draft))?.label ??
    paymentLabel({ method: draft.paymentMethod, bank: null });
  const badPart = draft.paidKind === 'part' && draft.partAmount > 0 && !partValid(draft, total);

  return (
    <div className="flex flex-col gap-5">
      <MethodTiles draft={draft} onChange={onChange} storefront={storefront} />

      {!later && cash && total > 0 ? (
        <div className="flex flex-col gap-2">
          <Field>
            <FieldLabel htmlFor="new-order-received">{W.charge.received}</FieldLabel>
            <PesoInput
              id="new-order-received"
              value={received}
              onChange={onReceived}
              placeholder={pesoText(total)}
              enterKeyHint="done"
            />
          </Field>
          <ToggleGroup
            value={received > 0 ? [String(received)] : []}
            onValueChange={(next) => {
              const picked = Number(next[0]);
              if (Number.isFinite(picked) && picked > 0) onReceived(picked);
            }}
            aria-label={W.charge.received}
            spacing={2}
            className="grid w-full grid-cols-4"
          >
            {cashPresets(total).map((amount, i) => (
              <ToggleGroupItem
                key={amount}
                value={String(amount)}
                variant="outline"
                className={`h-11 px-1 text-sm font-semibold tabular-nums md:h-9 ${PRESSED}`}
              >
                {i === 0 ? W.charge.exact : formatPeso(amount)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {received > 0 ? (
            change >= 0 ? (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-success-text"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <HandCoinsIcon aria-hidden="true" className="size-5" />
                  {W.charge.change}
                </span>
                <span className="text-2xl font-bold tabular-nums">{formatPeso(change)}</span>
              </div>
            ) : (
              <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
                {W.charge.short(formatPeso(-change))}
              </Notice>
            )
          ) : null}
          <NoDrawer />
        </div>
      ) : null}

      {!later && isTransfer(draft.paymentMethod) && total > 0 ? (
        <Notice tone="info" icon={<InfoIcon className="size-4" />}>
          {W.charge.checkTransfer(method, formatPeso(total))}
        </Notice>
      ) : null}

      {later ? (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed p-3">
          <ToggleGroup
            value={[draft.paidKind]}
            onValueChange={(next) => {
              const kind = (['unpaid', 'part'] as const).find((k) => k === next[0]);
              if (kind) onChange({ paidKind: kind, handedOver: false });
            }}
            aria-label={W.charge.later}
            spacing={2}
            className="grid w-full grid-cols-2"
          >
            <ToggleGroupItem
              value="unpaid"
              variant="outline"
              className={`h-11 px-2 text-sm font-semibold md:h-9 ${PRESSED}`}
            >
              {W.charge.noPart}
            </ToggleGroupItem>
            <ToggleGroupItem
              value="part"
              variant="outline"
              className={`h-11 px-2 text-sm font-semibold md:h-9 ${PRESSED}`}
            >
              {W.charge.partNow}
            </ToggleGroupItem>
          </ToggleGroup>
          {draft.paidKind === 'part' ? (
            <Field data-invalid={badPart || undefined}>
              <FieldLabel htmlFor="new-order-part">{W.pay.partAmount}</FieldLabel>
              <PesoInput
                id="new-order-part"
                value={draft.partAmount}
                onChange={(amount) => onChange({ partAmount: amount })}
                className="sm:max-w-48"
              />
              <FieldDescription className={cn(badPart && 'text-destructive')}>
                {badPart ? W.pay.partInvalid(formatPeso(total)) : W.pay.partHint(formatPeso(total))}
              </FieldDescription>
            </Field>
          ) : null}
          <p className="text-sm text-muted-foreground">{W.charge.laterNote}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11 gap-2 md:h-9"
            onClick={() => onChange({ paidKind: 'paid', partAmount: 0 })}
          >
            <BanknoteIcon aria-hidden="true" />
            {W.charge.payNow}
          </Button>
        </div>
      ) : (
        <>
          <Field orientation="horizontal" className="rounded-xl border p-3">
            <FieldContent>
              <FieldLabel htmlFor="new-order-handed">{W.pay.handedOver}</FieldLabel>
              <FieldDescription>{W.pay.handedOverHint}</FieldDescription>
            </FieldContent>
            <Switch
              id="new-order-handed"
              checked={draft.handedOver}
              onCheckedChange={(on) => onChange({ handedOver: on })}
            />
          </Field>
          <Button
            type="button"
            variant="link"
            className="h-11 self-center text-muted-foreground"
            onClick={() => {
              onReceived(0);
              onChange({ paidKind: 'unpaid', handedOver: false });
            }}
          >
            {W.charge.later}
          </Button>
        </>
      )}
    </div>
  );
}
