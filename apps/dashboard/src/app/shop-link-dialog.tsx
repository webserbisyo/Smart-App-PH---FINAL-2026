import * as React from 'react';
import { CalendarClockIcon, CheckIcon, LinkIcon, QrCodeIcon } from 'lucide-react';
import { errorWords, formatManila, shopLinkWords, type ShopLink } from '@smartapp/core';
import { errorCodeOf, useChangeShopLink, useShopLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FieldError } from '@smartapp/ui/components/field';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { env } from './env.js';
import { ShopLinkField, useSlugTry } from './shop-link-field.js';
import { LinkText } from './shop-link-line.js';
import { storefrontUrl } from './shop-link.js';
import { useOnlineStatus } from './use-online-status.js';

const W = shopLinkWords;
const BUTTON = 'h-11 font-semibold';

/**
 * Change your shop link (T263): one window for sign-up, Home, Share my shop and Settings. The name is checked
 * while it is typed; the old link keeps opening the shop, so a printed QR code never breaks. A live shop waits
 * 30 days between two changes, and then this window says until when.
 */
export function ShopLinkDialog({
  open,
  onOpenChange,
  onChanged,
  onQr,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The link just changed: the page reads the shop again. */
  onChanged: (link: ShopLink) => void;
  /** Opens the new QR code; left out where there is none yet (sign-up). */
  onQr?: (() => void) | undefined;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={W.title}
      description={W.line}
      scroll
    >
      {open ? <Body onClose={() => onOpenChange(false)} onChanged={onChanged} onQr={onQr} /> : null}
    </ResponsiveDialog>
  );
}

function Body({
  onClose,
  onChanged,
  onQr,
}: {
  onClose: () => void;
  onChanged: (link: ShopLink) => void;
  onQr?: (() => void) | undefined;
}) {
  const link = useShopLink();
  const [saved, setSaved] = React.useState<ShopLink | null>(null);
  if (saved) return <Saved link={saved} onClose={onClose} onQr={onQr} />;
  if (link.isError)
    return (
      <div className="flex flex-col gap-3">
        <FieldError>{errorWords(errorCodeOf(link.error))}</FieldError>
        <Button
          type="button"
          variant="outline"
          className={BUTTON}
          onClick={() => void link.refetch()}
        >
          {W.tryAgain}
        </Button>
      </div>
    );
  if (!link.data) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (link.data.fixed) return <p className="text-base text-muted-foreground">{W.sample}</p>;
  if (link.data.changeFrom) return <NotYet link={link.data} from={link.data.changeFrom} />;
  return (
    <ChangeForm
      link={link.data}
      onClose={onClose}
      onSaved={(next) => {
        setSaved(next);
        onChanged(next);
      }}
    />
  );
}

function ChangeForm({
  link,
  onClose,
  onSaved,
}: {
  link: ShopLink;
  onClose: () => void;
  onSaved: (link: ShopLink) => void;
}) {
  const use = useSlugTry(link.slug, link.oldSlugs);
  const change = useChangeShopLink();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!use.ready || !online || action.busy) return;
        setError(null);
        void action
          .run(() => change.mutateAsync({ slug: use.slug }))
          .then(onSaved)
          .catch((err: unknown) => setError(errorWords(errorCodeOf(err))));
      }}
    >
      <div className="flex flex-col gap-4">
        <ShopLinkField id="shop-link" label={W.field} use={use} />
        <ul className="flex flex-col gap-2.5 rounded-xl bg-muted p-3 text-sm text-foreground">
          <Note icon={<QrCodeIcon />}>{W.keeps}</Note>
          <Note icon={<CalendarClockIcon />}>{link.wentLive ? W.waitNote : W.freeNote}</Note>
        </ul>
        <OldLinks slugs={link.oldSlugs} />
        {error ? <FieldError>{error}</FieldError> : null}
      </div>
      <ResponsiveDialogFooter>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button type="button" variant="outline" className={BUTTON} onClick={onClose}>
            {W.cancel}
          </Button>
          <AsyncButton
            type="submit"
            status={action.status}
            busyLabel={W.saving}
            doneLabel={W.save}
            disabled={!online || !use.ready}
            className={BUTTON}
          >
            {W.save}
          </AsyncButton>
        </div>
      </ResponsiveDialogFooter>
    </form>
  );
}

function Note({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground [&>svg]:size-4">
        {icon}
      </span>
      {children}
    </li>
  );
}

/** The links it had before: proof that the printed ones still work. */
function OldLinks({ slugs }: { slugs: readonly string[] }) {
  if (slugs.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-semibold text-foreground">{W.oldLinks}</p>
      <ul className="flex flex-col gap-1 text-sm break-all text-muted-foreground">
        {slugs.map((slug) => (
          <li key={slug}>
            <LinkText slug={slug} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NotYet({ link, from }: { link: ShopLink; from: string }) {
  return (
    <div className="flex flex-col gap-4">
      <LinkBox slug={link.slug} />
      <div className="flex flex-col gap-1">
        <p className="text-base font-bold text-foreground">
          {W.waitTitle(formatManila(from, 'date'))}
        </p>
        <p className="text-sm text-muted-foreground">{W.waitLine}</p>
      </div>
      <OldLinks slugs={link.oldSlugs} />
      <Button
        variant="outline"
        className={BUTTON}
        nativeButton={false}
        render={<a href={env.VITE_MESSENGER_URL} target="_blank" rel="noopener noreferrer" />}
      >
        {W.message}
      </Button>
    </div>
  );
}

function LinkBox({ slug }: { slug: string }) {
  return (
    <p className="flex min-h-12 items-center gap-2 rounded-xl bg-muted px-3 py-2 text-base font-semibold break-all text-foreground">
      <LinkIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <LinkText slug={slug} />
    </p>
  );
}

function Saved({
  link,
  onClose,
  onQr,
}: {
  link: ShopLink;
  onClose: () => void;
  onQr?: (() => void) | undefined;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
          <CheckIcon className="size-5" strokeWidth={3} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-0.5">
          <p className="text-base font-bold text-foreground">{W.doneTitle}</p>
          <p className="text-sm text-muted-foreground">{W.doneLine}</p>
        </div>
      </div>
      <LinkBox slug={link.slug} />
      <div className={cn('grid gap-2', onQr && 'sm:grid-cols-2')}>
        <CopyButton value={storefrontUrl(link.slug)} label={W.copy} className="h-11" />
        {onQr ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              onClose();
              onQr();
            }}
          >
            <QrCodeIcon aria-hidden="true" />
            {W.newQr}
          </Button>
        ) : null}
      </div>
      <Button type="button" className={BUTTON} onClick={onClose}>
        {W.done}
      </Button>
    </div>
  );
}
