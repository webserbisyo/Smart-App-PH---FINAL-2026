import * as React from 'react';
import {
  BanknoteArrowUpIcon,
  BikeIcon,
  CheckIcon,
  CoinsIcon,
  HandCoinsIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  WalletIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ChoiceChips } from '@/app/choice-chips';
import { AskWait } from '@/app/pro/ask-wait';
import { usePro } from '@/app/pro/store';
import { Track } from '@/app/pro/track';
import { useMe } from '@/app/pro/use-pro';

const AMOUNTS = ['10000', '20000', '50000', '100000'] as const;
const FOR = [
  { id: 'supplies', icon: ShoppingCartIcon, label: 'Buy supplies' },
  { id: 'change', icon: CoinsIcon, label: 'Get change' },
  { id: 'rider', icon: BikeIcon, label: 'Pay a rider' },
  { id: 'safe', icon: WalletIcon, label: 'Put in the safe' },
] as const;
const STEPS = [
  { icon: BanknoteArrowUpIcon, label: 'How much' },
  { icon: ShieldCheckIcon, label: 'Get a yes' },
  { icon: HandCoinsIcon, label: 'Take' },
] as const;

/** Cash that leaves the drawer for the shop's own needs: the same three steps as giving money back. */
export function TakeCash({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const me = useMe();
  const ask = usePro((s) => s.ask);
  const asks = usePro((s) => s.asks);
  const moveCash = usePro((s) => s.moveCash);
  const [amount, setAmount] = React.useState<(typeof AMOUNTS)[number] | null>(null);
  const [why, setWhy] = React.useState<(typeof FOR)[number]['id'] | null>(null);
  const [askId, setAskId] = React.useState<string | null>(null);
  const mine = asks.find((a) => a.id === askId);
  const centavos = Number(amount ?? 0);
  const reason = FOR.find((f) => f.id === why)?.label ?? '';
  const at = !mine ? 0 : mine.state === 'yes' ? 2 : 1;
  const close = () => {
    onOpenChange(false);
    window.setTimeout(() => {
      setAmount(null);
      setWhy(null);
      setAskId(null);
    }, 300);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Take cash out"
      scroll
    >
      <div className="flex flex-col gap-5">
        <Track steps={STEPS} at={at} />
        {!mine ? (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-bold">How much?</h3>
              <ChoiceChips
                label="How much"
                value={amount}
                onChange={setAmount}
                className="grid grid-cols-4"
                itemClassName="h-14 justify-center px-1 text-base font-extrabold tabular-nums"
                choices={AMOUNTS.map((a) => ({ value: a, label: formatPeso(Number(a)) }))}
              />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-bold">What for?</h3>
              <ToggleGroup
                value={why ? [why] : []}
                onValueChange={(v) => setWhy(FOR.find((f) => f.id === v[0])?.id ?? null)}
                aria-label="What for"
                spacing={2}
                className="grid w-full grid-cols-2"
              >
                {FOR.map((f) => (
                  <ToggleGroupItem
                    key={f.id}
                    value={f.id}
                    className="h-14 justify-start gap-3 rounded-2xl border border-border bg-card px-3.5 font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
                  >
                    <f.icon aria-hidden="true" className="size-5" />
                    {f.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </section>
            <ResponsiveDialogFooter>
              <Button
                className="h-12 w-full gap-2 text-base font-bold tabular-nums"
                disabled={!amount || !why}
                onClick={() =>
                  setAskId(
                    ask({
                      kind: 'cash_out',
                      by: me.person.id,
                      amount: centavos,
                      what: reason,
                      photo: null,
                      orderNo: null,
                      customer: null,
                      why: 'From the drawer',
                      how: 'Cash',
                    }),
                  )
                }
              >
                <ShieldCheckIcon aria-hidden="true" />
                {amount ? `Ask for a yes · ${formatPeso(centavos)}` : 'Pick an amount'}
              </Button>
            </ResponsiveDialogFooter>
          </>
        ) : mine.state === 'yes' ? (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            <p className="text-base font-bold text-muted-foreground">Take from the drawer</p>
            <p className="text-6xl leading-none font-extrabold tabular-nums">
              {formatPeso(centavos)}
            </p>
            <p className="text-sm text-muted-foreground">{reason}</p>
            <Button
              className="h-14 w-full gap-2 text-base font-bold"
              onClick={() => {
                moveCash(-centavos);
                notify({ title: `${formatPeso(centavos)} taken out`, tone: 'success' });
                close();
              }}
            >
              <CheckIcon aria-hidden="true" />I took it
            </Button>
          </div>
        ) : (
          <AskWait ask={mine} onStop={close} />
        )}
      </div>
    </ResponsiveDialog>
  );
}
