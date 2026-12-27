import * as React from 'react';
import { DownloadIcon } from 'lucide-react';
import { payQrWords, settingsWords, words, type Plan, type PlanPayMethod } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { saveQr } from '@smartapp/ui/lib/save-qr';
import { orderPhotoSrc } from '@/app/orders/order-photo';

const W = settingsWords.plan;

/** Where the money goes: our QR (T156), the exact amount and the number to copy. */
export function SendTo({
  plan,
  method,
  amount,
}: {
  plan: Plan;
  method: PlanPayMethod;
  amount: string;
}) {
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const name = words.shop.paymentMethod[method];
  const number = method === 'gcash' ? plan.payTo.gcash : plan.payTo.maya;
  const src = orderPhotoSrc(method === 'gcash' ? plan.payTo.gcashQr : plan.payTo.mayaQr, 640);
  const qr = src !== null && src !== failed ? src : null;

  const save = (from: string) => {
    setSaving(true);
    saveQr(from, payQrWords.fileName(`Smart App PH ${name}`))
      .then((result) => {
        if (result === 'saved') notify({ title: payQrWords.saved, tone: 'success' });
      })
      .catch(() => notify({ title: payQrWords.saveFailed, tone: 'error' }))
      .finally(() => setSaving(false));
  };

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-muted p-4">
      {qr ? (
        <span className="shrink-0 rounded-xl bg-paper p-2 ring-1 ring-foreground/8">
          <img
            src={qr}
            alt={payQrWords.alt(name)}
            className="size-24 object-contain sm:size-30"
            onError={() => setFailed(qr)}
          />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">{W.sendExactly}</span>
        <span className="text-2xl font-extrabold tabular-nums">{amount}</span>
        <span className="text-base font-bold tabular-nums">{number ?? W.numberNotSet}</span>
        <span className="text-xs text-muted-foreground">{plan.payTo.accountName}</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {number ? (
            <CopyButton
              value={number.replace(/\s/g, '')}
              label={W.copyNumber}
              className="h-11 md:h-10"
            />
          ) : null}
          {qr ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5 md:h-10"
              disabled={saving}
              onClick={() => save(qr)}
            >
              <DownloadIcon aria-hidden="true" />
              {payQrWords.save}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
