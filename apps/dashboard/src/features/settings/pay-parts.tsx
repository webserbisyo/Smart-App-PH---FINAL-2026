import * as React from 'react';
import { DownloadIcon } from 'lucide-react';
import {
  PLAN_PAY_METHODS,
  billingWords,
  payQrWords,
  settingsWords,
  words,
  type Plan,
  type PlanPayMethod,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { saveQr } from '@smartapp/ui/lib/save-qr';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { ImageUploadRow, type UploadedImage } from '@/app/image-upload-row';
import { orderPhotoSrc } from '@/app/orders/order-photo';

// The parts of a plan payment, shared by Pay your plan (T203) and Move to Pro (T225).
const W = settingsWords.plan;
// A receipt screenshot is kept readable (T65).
const PROOF_SIDE = 1600;
const REFERENCE_MIN = 6;

/** GCash or Maya. */
export function PayMethodPick({
  method,
  onMethod,
}: {
  method: PlanPayMethod;
  onMethod: (method: PlanPayMethod) => void;
}) {
  return (
    <ToggleGroup
      aria-label={W.method}
      value={[method]}
      onValueChange={(value) => {
        const next = PLAN_PAY_METHODS.find((m) => m === value[0]);
        if (next) onMethod(next);
      }}
      spacing={2}
      className="grid w-full grid-cols-2"
    >
      {PLAN_PAY_METHODS.map((m) => (
        <ToggleGroupItem key={m} value={m} className={cn(CHOICE_CHIP, 'h-13 gap-2.5')}>
          <PayMethodBadge method={m} className="size-9 rounded-lg" />
          {words.shop.paymentMethod[m]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The screenshot and the reference number, with what is still missing once Send was tried. */
export function useProof() {
  const [photo, setPhoto] = React.useState<UploadedImage | null>(null);
  const [reference, setReference] = React.useState('');
  const [tried, setTried] = React.useState(false);
  // Needed again since T134 (audit S12): the founder checks it, and the same number is refused twice.
  const referenceBad = reference.trim().length < REFERENCE_MIN;
  return {
    photo,
    setPhoto,
    reference,
    setReference,
    referenceProblem: tried && referenceBad ? W.referenceBad : null,
    photoProblem: tried && !photo ? W.proofRequired : null,
    /** The proof when it is complete; marks what is missing when it is not. */
    check: (): { proofPath: string; reference: string } | null => {
      setTried(true);
      return photo && !referenceBad ? { proofPath: photo.ref, reference: reference.trim() } : null;
    },
  };
}

export function ProofFields({ id, proof }: { id: string; proof: ReturnType<typeof useProof> }) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <ImageUploadRow
          id={`${id}-proof`}
          kind="plan_proof"
          maxSide={PROOF_SIDE}
          label={billingWords.photo}
          pickLabel={W.addProof}
          src={proof.photo?.preview ?? null}
          onUploaded={proof.setPhoto}
          onRemove={() => proof.setPhoto(null)}
          cover
        />
        {proof.photoProblem ? (
          <p role="alert" className="text-sm font-medium text-destructive-text">
            {proof.photoProblem}
          </p>
        ) : null}
      </div>
      <Field data-invalid={proof.referenceProblem ? true : undefined}>
        <FieldLabel htmlFor={`${id}-reference`}>{W.reference}</FieldLabel>
        <Input
          id={`${id}-reference`}
          className="h-11"
          autoComplete="off"
          maxLength={40}
          placeholder={W.referencePlaceholder}
          value={proof.reference}
          aria-invalid={proof.referenceProblem ? true : undefined}
          onChange={(e) => proof.setReference(e.target.value)}
        />
        {proof.referenceProblem ? <FieldError>{proof.referenceProblem}</FieldError> : null}
      </Field>
    </>
  );
}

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
