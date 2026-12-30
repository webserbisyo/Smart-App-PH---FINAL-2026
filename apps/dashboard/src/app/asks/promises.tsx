import * as React from 'react';
import { SendIcon, SmartphoneIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import {
  askWords,
  errorWords,
  formatPeso,
  formatPhPhone,
  giveLaterWords,
  type PaymentMethod,
} from '@smartapp/core';
import { errorCodeOf, useAnswerAsk, useMoneySent } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import { cn } from 'cn';
import { ChoiceChips } from '../choice-chips.js';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';
import { sinceText } from '../team/when.js';
import { useIsMe } from '../me.js';
import { useOnlineStatus } from '../use-online-status.js';
import { firstName, whyText } from './ask-card.js';
import { itemsText, type MoneyAsk } from './money-look.js';

const W = giveLaterWords;
// Sent to a mobile number, or handed over when they come by.
const WAYS: readonly PaymentMethod[] = ['gcash', 'maya', 'cash'];

/**
 * Money that was promised while nobody could answer (T230), on the owner's and the manager's side. It stays here
 * until it is sent or refused, with the number to send it to and a warning when that is not the one on the order.
 */
export function PromiseCard({ ask, now }: { ask: MoneyAsk; now: Date }) {
  const sent = useMoneySent();
  const answer = useAnswerAsk();
  const online = useOnlineStatus();
  const isMe = useIsMe();
  const [how, setHow] = React.useState<PaymentMethod>(
    ask.method === 'maya' || ask.order.paymentMethod === 'maya' ? 'maya' : 'gcash',
  );
  const [refusing, setRefusing] = React.useState(false);
  const busy = sent.isPending || answer.isPending;
  const amount = formatPeso(ask.amount);
  const failed = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
  const phone = ask.sendTo ? formatPhPhone(ask.sendTo) : null;
  const same = ask.sendToIs === 'same';
  const story = [itemsText(ask.items), whyText(ask)].filter(Boolean).join(' · ');
  return (
    <section
      aria-label={W.send(customerTitle(ask.order))}
      className="flex flex-col gap-3 rounded-2xl border border-warning/50 bg-card p-3.5"
    >
      <div className="flex items-center gap-3">
        <CustomerAvatar order={ask.order} withType />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-sm font-bold wrap-anywhere">
            {W.send(customerTitle(ask.order))}
          </span>
          <OrderMeta order={ask.order} />
        </span>
        <span className="shrink-0 text-2xl font-extrabold tabular-nums">{amount}</span>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
        {phone ? (
          <span className="flex items-center gap-2">
            <SmartphoneIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="flex-1 font-bold tabular-nums">{phone}</span>
            <CopyButton value={phone} label={W.copy} className="h-11 md:h-9" />
          </span>
        ) : null}
        <span
          className={cn(
            'flex items-start gap-1.5 text-xs',
            same ? 'text-muted-foreground' : 'font-semibold text-warning-text',
          )}
        >
          {same ? null : (
            <TriangleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          )}
          {same ? W.sameNumber : ask.sendToIs === 'other' ? W.otherNumber : W.noNumber}
        </span>
        <span className="text-xs wrap-anywhere text-muted-foreground">
          {story} · {firstName(ask.by)}, {sinceText(ask.promisedAt ?? ask.askedAt, now)}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-xs font-semibold text-muted-foreground">{W.how}</h3>
        <ChoiceChips
          label={W.how}
          look="segments"
          value={how}
          onChange={setHow}
          disabled={busy}
          choices={WAYS.map((m) => ({
            value: m,
            label: (
              <>
                <PayMethodIcon method={m} />
                {askWords.by(m)}
              </>
            ),
          }))}
        />
      </div>
      <div className="grid grid-cols-5 gap-2">
        <Button
          variant="outline"
          disabled={busy || !online}
          className="col-span-2 h-11 gap-1.5 font-bold"
          onClick={() => setRefusing(true)}
        >
          <XIcon aria-hidden="true" />
          {W.notThis}
        </Button>
        <Button
          disabled={busy || !online}
          className="col-span-3 h-11 gap-1.5 font-bold"
          onClick={() =>
            sent
              .mutateAsync({ id: ask.id, method: how })
              .then((after) => {
                const other = after.answer && !isMe(after.answer.by) ? after.answer.by : null;
                // Somebody was faster: say who, before the money goes out twice.
                if (other)
                  notify({
                    title:
                      after.status === 'sent'
                        ? W.sentBy(firstName(other))
                        : W.refusedBy(firstName(other)),
                    tone: 'warning',
                  });
                else notify({ title: W.sent(amount), tone: 'success' });
              })
              .catch(failed)
          }
        >
          <SendIcon aria-hidden="true" />
          {W.sentIt}
        </Button>
      </div>
      <AlertDialog open={refusing} onOpenChange={setRefusing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.refuse.title}</AlertDialogTitle>
            <AlertDialogDescription>{W.refuse.line}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{askWords.back}</AlertDialogCancel>
            <Button
              variant="destructive"
              className="h-11 md:h-9"
              disabled={busy}
              onClick={() =>
                answer
                  .mutateAsync({ id: ask.id, yes: false, reply: null })
                  .then((after) => {
                    setRefusing(false);
                    notify(
                      after.status === 'sent' && after.answer
                        ? { title: W.sentBy(firstName(after.answer.by)), tone: 'warning' }
                        : { title: W.refused, tone: 'info' },
                    );
                  })
                  .catch(failed)
              }
            >
              {W.refuse.button}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
