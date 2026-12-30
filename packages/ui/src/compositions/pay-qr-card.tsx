'use client';

import { useState } from 'react';
import { DownloadIcon, ImageOffIcon, Maximize2Icon, RotateCwIcon } from 'lucide-react';
import { payQrWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { saveQr } from '../lib/save-qr';
import { notify } from './notify';

const Q = payQrWords;

export interface PayQrCardProps {
  // The picture's address, or null when the shop's file can't be read.
  readonly src: string | null;
  // "GCash", "QR Ph", "BPI".
  readonly method: string;
  readonly accountName: string | null;
  // "₱450", for the steps.
  readonly amount: string;
  readonly shopName: string;
  readonly sample: boolean;
  // Tapping the QR shows it bigger.
  readonly onZoom: () => void;
  // Always a phone's layout and steps, whatever the screen (the Settings preview).
  readonly phone?: boolean | undefined;
}

/**
 * The QR to pay with, on checkout, on the receipt (T107) and in the Settings › Payments preview (T229).
 * Always dark on white with a white border (many scanners fail on a QR over the shop's colour). Phone: Save
 * QR and three steps, since a phone can't scan its own screen. Desktop: scan it with a phone.
 */
export function PayQrCard({
  src,
  method,
  accountName,
  amount,
  shopName,
  sample,
  onZoom,
  phone = false,
}: PayQrCardProps) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const failed = state === 'failed' || src === null;

  const onSave = async () => {
    if (!src) return;
    setSaving(true);
    try {
      if ((await saveQr(src, Q.fileName(shopName))) === 'saved') {
        notify({ title: Q.saved, tone: 'success' });
      }
    } catch {
      notify({ title: Q.saveFailed, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label={Q.title(method)}
      className={cn(
        'flex flex-col items-center gap-4 rounded-2xl bg-paper p-4 text-paper-foreground ring-1 ring-foreground/8',
        !phone && 'sm:flex-row sm:items-start',
      )}
    >
      <div className={cn('relative size-56 shrink-0', !phone && 'sm:size-44')}>
        {failed ? (
          <div
            role="alert"
            className="flex size-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-paper-foreground/30 p-3 text-center text-sm"
          >
            <ImageOffIcon aria-hidden="true" className="size-6" />
            <span>{Q.failed}</span>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-full border-paper-foreground/20 bg-paper text-paper-foreground hover:bg-paper-foreground/5 hover:text-paper-foreground dark:border-paper-foreground/20 dark:bg-paper dark:hover:bg-paper-foreground/5"
              onClick={() => {
                setState('loading');
                setAttempt((n) => n + 1);
              }}
            >
              <RotateCwIcon aria-hidden="true" />
              {Q.tryAgain}
            </Button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={Q.bigger}
            onClick={onZoom}
            className="group relative block size-full overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {state === 'loading' ? <Skeleton className="absolute inset-0 rounded-xl" /> : null}
            <img
              key={attempt}
              ref={(el) => {
                // A QR already in the cache can finish before React listens for onLoad.
                if (el?.complete && el.naturalWidth > 0) setState('ready');
              }}
              src={src}
              alt={Q.alt(method)}
              width={640}
              height={640}
              decoding="async"
              onLoad={() => setState('ready')}
              onError={() => setState('failed')}
              className={cn('size-full object-contain', state === 'loading' && 'opacity-0')}
            />
            <span className="absolute right-1.5 bottom-1.5 flex size-8 items-center justify-center rounded-full bg-paper text-paper-foreground shadow-xs ring-1 ring-foreground/10">
              <Maximize2Icon aria-hidden="true" className="size-4" />
            </span>
          </button>
        )}
      </div>

      <div className="flex w-full min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-semibold">{Q.title(method)}</h4>
          </div>
          {accountName ? <p className="text-sm break-words">{accountName}</p> : null}
          {sample ? <p className="text-xs opacity-70">{Q.sample}</p> : null}
        </div>

        <ol className={cn('flex list-decimal flex-col gap-1 ps-5 text-sm', !phone && 'md:hidden')}>
          {Q.phoneSteps(amount).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {phone ? null : <p className="hidden text-sm md:block">{Q.desktopLine}</p>}

        {/* The outline button turns its text to the page's foreground on hover, which is near white in a
            dark shop: on the white paper card both buttons keep the paper's ink (T127). */}
        <Button
          type="button"
          variant="outline"
          disabled={failed || saving}
          onClick={() => void onSave()}
          className={cn(
            'h-11 w-full gap-2 rounded-full border-paper-foreground/20 bg-paper text-paper-foreground hover:bg-paper-foreground/5 hover:text-paper-foreground dark:border-paper-foreground/20 dark:bg-paper dark:hover:bg-paper-foreground/5',
            !phone && 'sm:w-auto sm:self-start',
          )}
        >
          <DownloadIcon aria-hidden="true" />
          {Q.save}
        </Button>
      </div>
    </section>
  );
}
