import * as React from 'react';
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PrinterIcon,
  XIcon,
} from 'lucide-react';
import {
  facebookPageUrl,
  formatPhPhone,
  googleReviewUrl,
  isShortMapsLink,
  messengerHandle,
  normalisePhPhone,
  parseMapsLink,
  settingsWords,
  shareWords,
  welcomeStampOffered,
  type LatLng,
  type OwnerSettings,
  type ShopFacts,
} from '@smartapp/core';
import { useResolveMapsLink, useSaveShopFacts, useStampCard } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Spinner } from '@smartapp/ui/components/spinner';
import { Textarea } from '@smartapp/ui/components/textarea';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { useQrPoster } from '@/app/qr-poster';
import { appIconUrl } from '@/app/app-qr';
import { useShop } from '@/app/shop';
import { storefrontAppUrl } from '@/app/shop-link';
import { storefrontUrl } from '@/app/use-nav-items';
import { ShopPreview } from '../previews.js';
import {
  SaveBar,
  SettingsCard,
  SettingsPage,
  SwitchRow,
  WithSettings,
  serverError,
  useDraft,
  useSectionSave,
} from '../settings-ui.js';
import { shortLink } from '../use-status.js';

const W = settingsWords.shop;

interface ShopDraft {
  name: string;
  phone: string;
  messenger: string;
  facebook: string;
  review: string;
  address: string;
  showAddress: boolean;
  pin: LatLng | null;
  pickupNote: string;
}

function draftOf(settings: OwnerSettings): ShopDraft {
  const c = settings.shop.contact;
  return {
    name: settings.shop.name,
    phone: c.phone ? formatPhPhone(c.phone) : '',
    messenger: c.messengerUsername ?? '',
    facebook: c.facebookUrl ?? '',
    review: c.googleReviewUrl ?? '',
    address: c.address ?? '',
    showAddress: c.showAddress,
    pin: c.pin,
    pickupNote: c.pickupNote ?? '',
  };
}

const orNull = (text: string): string | null => (text.trim() ? text.trim() : null);

// What is saved (T156): the tidy form when the box reads well, what was typed otherwise (Save is off then).
const tidy = (result: { ok: true; value: string } | { ok: false } | null, text: string) =>
  result === null ? null : result.ok ? result.value : text.trim();

function factsOf(d: ShopDraft): ShopFacts {
  const phone = normalisePhPhone(d.phone);
  return {
    name: d.name.trim(),
    contact: {
      phone: d.phone.trim() && phone.ok ? phone.e164 : null,
      messengerUsername: tidy(messengerHandle(d.messenger), d.messenger),
      facebookUrl: tidy(facebookPageUrl(d.facebook), d.facebook),
      googleReviewUrl: tidy(googleReviewUrl(d.review), d.review),
      address: orNull(d.address),
      showAddress: d.showAddress,
      pin: d.pin,
      pickupNote: orNull(d.pickupNote),
    },
  };
}

export function ShopSettingsScreen() {
  return <WithSettings>{(settings) => <ShopForm settings={settings} />}</WithSettings>;
}

function ShopForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  const saved = React.useMemo(() => draftOf(settings), [settings]);
  const { draft, setDraft, dirty, reset } = useDraft(saved);
  const saveShop = useSaveShopFacts();
  const section = useSectionSave(settingsWords.sectionTitles.shop);
  const set = (patch: Partial<ShopDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const link = storefrontUrl(shop.slug);
  const poster = useQrPoster(settings.shop.name, link);
  // The app poster (T161) promises the welcome stamp only while the stamp card gives one.
  const stampCard = useStampCard();
  const stamp = stampCard.data ? welcomeStampOffered(stampCard.data) : false;
  const appPoster = useQrPoster(
    settings.shop.name,
    storefrontAppUrl(shop.slug),
    { app: true, stamp },
    appIconUrl(shop.slug),
  );

  const problems = {
    name: draft.name.trim() ? undefined : W.nameRequired,
    phone: draft.phone.trim() && !normalisePhPhone(draft.phone).ok ? W.phoneBad : undefined,
    messenger: messengerHandle(draft.messenger)?.ok === false ? W.messengerBad : undefined,
    facebook: facebookPageUrl(draft.facebook)?.ok === false ? W.facebookBad : undefined,
    review: googleReviewUrl(draft.review)?.ok === false ? W.reviewBad : undefined,
  };
  const chat = messengerHandle(draft.messenger);
  const page = facebookPageUrl(draft.facebook);
  const pageHandle = page?.ok ? messengerHandle(page.value) : null;
  // One tap fills Messenger from the Facebook page, when the page can open a chat and differs.
  const fromPage =
    pageHandle?.ok && !(chat?.ok && chat.value === pageHandle.value) ? pageHandle.value : null;
  const messengerError =
    problems.messenger ?? serverError(section.fieldErrors, 'messenger', W.messengerBad);
  const facebookError =
    problems.facebook ?? serverError(section.fieldErrors, 'facebook', W.facebookBad);
  const reviewError = problems.review ?? serverError(section.fieldErrors, 'review', W.reviewBad);
  const valid = Object.values(problems).every((p) => p === undefined);
  const phoneError = problems.phone ?? serverError(section.fieldErrors, 'phone', W.phoneBad);

  return (
    <SettingsPage id="shop" preview={<ShopPreview facts={factsOf(draft)} slug={shop.slug} />}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void section.save(() => saveShop.mutateAsync(factsOf(draft)));
        }}
      >
        <SettingsCard title={W.nameCard}>
          <Field data-invalid={problems.name ? true : undefined}>
            <FieldLabel htmlFor="shop-name">{W.name}</FieldLabel>
            <Input
              className="h-11 md:h-9"
              id="shop-name"
              value={draft.name}
              maxLength={60}
              autoComplete="organization"
              aria-invalid={problems.name ? true : undefined}
              onChange={(e) => set({ name: e.target.value })}
            />
            {problems.name ? <FieldError>{problems.name}</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="shop-link">{W.link}</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="shop-link"
                value={shortLink(link)}
                readOnly
                className="h-11 min-w-0 flex-1 md:h-9"
              />
              <CopyButton value={link} label={W.copy} className="h-11 shrink-0 md:h-9" />
              <Button
                variant="outline"
                size="icon"
                className="size-11 shrink-0 md:size-9"
                nativeButton={false}
                render={<a href={link} target="_blank" rel="noopener noreferrer" />}
                aria-label={settingsWords.preview}
              >
                <ExternalLinkIcon />
              </Button>
            </div>
            <FieldDescription>{W.linkHelp}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="shop-kind">{W.kind}</FieldLabel>
            <p id="shop-kind" className="text-sm font-medium text-foreground">
              {W.kindName[settings.kind]}
            </p>
            <FieldDescription>{W.kindHelp}</FieldDescription>
          </Field>
        </SettingsCard>

        <SettingsCard title={W.posterTitle}>
          <p className="text-sm text-muted-foreground">{W.posterHelp}</p>
          <div className="flex flex-wrap gap-2">
            {(['a4', 'a6'] as const).map((size) => (
              <Button
                key={size}
                type="button"
                variant="outline"
                className="h-11 gap-1.5 md:h-9"
                disabled={poster.printing}
                onClick={() => poster.print(size)}
              >
                <PrinterIcon aria-hidden="true" />
                {size === 'a4' ? W.posterA4 : W.posterA6}
              </Button>
            ))}
          </div>
          {poster.node}
        </SettingsCard>

        <SettingsCard title={shareWords.appPosterTitle}>
          <p className="text-sm text-muted-foreground">
            {stamp ? shareWords.appPosterStampHelp : shareWords.appPosterHelp}
          </p>
          <div className="flex flex-wrap gap-2">
            {(['a4', 'a6'] as const).map((size) => (
              <Button
                key={size}
                type="button"
                variant="outline"
                className="h-11 gap-1.5 md:h-9"
                disabled={appPoster.printing}
                onClick={() => appPoster.print(size)}
              >
                <PrinterIcon aria-hidden="true" />
                {size === 'a4' ? shareWords.appPosterA4 : shareWords.appPosterA6}
              </Button>
            ))}
          </div>
          {appPoster.node}
        </SettingsCard>

        <SettingsCard title={W.reachCard}>
          <Field data-invalid={phoneError ? true : undefined}>
            <FieldLabel htmlFor="shop-phone">{W.phone}</FieldLabel>
            <Input
              className="h-11 md:h-9"
              id="shop-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={draft.phone}
              aria-invalid={phoneError ? true : undefined}
              onChange={(e) => set({ phone: e.target.value })}
              onBlur={() => {
                const p = normalisePhPhone(draft.phone);
                if (p.ok) set({ phone: formatPhPhone(p.e164) });
              }}
            />
            {phoneError ? (
              <FieldError>{phoneError}</FieldError>
            ) : (
              <FieldDescription>{W.phoneHelp}</FieldDescription>
            )}
          </Field>
          <Field data-invalid={facebookError ? true : undefined}>
            <FieldLabel htmlFor="shop-facebook" className="gap-2">
              <BrandMark name="facebook" className="size-4" />
              {W.facebook}
            </FieldLabel>
            <Input
              className="h-11 md:h-9"
              id="shop-facebook"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={draft.facebook}
              placeholder="facebook.com/yourshop"
              aria-invalid={facebookError ? true : undefined}
              onChange={(e) => set({ facebook: e.target.value })}
              onBlur={() => {
                if (page?.ok && page.value !== draft.facebook) set({ facebook: page.value });
              }}
            />
            {facebookError ? (
              <FieldError>{facebookError}</FieldError>
            ) : (
              <FieldDescription>{W.facebookHelp}</FieldDescription>
            )}
          </Field>
          <Field data-invalid={messengerError ? true : undefined}>
            <FieldLabel htmlFor="shop-messenger" className="gap-2">
              <BrandMark name="messenger" className="size-4" />
              {W.messenger}
            </FieldLabel>
            <Input
              className="h-11 md:h-9"
              id="shop-messenger"
              value={draft.messenger}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="facebook.com/yourshop"
              aria-invalid={messengerError ? true : undefined}
              onChange={(e) => set({ messenger: e.target.value })}
              onBlur={() => {
                if (chat?.ok && chat.value !== draft.messenger) set({ messenger: chat.value });
              }}
            />
            {messengerError ? (
              <FieldError>{messengerError}</FieldError>
            ) : chat?.ok ? (
              <FieldDescription className="flex flex-wrap items-center gap-x-2">
                <CheckCircle2Icon aria-hidden="true" className="size-4 text-success-text" />
                <span className="break-all">{W.messengerOpens(chat.value)}</span>
                <a
                  href={`https://m.me/${encodeURIComponent(chat.value)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {W.messengerTest}
                </a>
              </FieldDescription>
            ) : (
              <FieldDescription>{W.messengerHelp}</FieldDescription>
            )}
            {fromPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 self-start md:h-8"
                onClick={() => set({ messenger: fromPage })}
              >
                {W.messengerFromFacebook}
              </Button>
            ) : null}
          </Field>
          <Field data-invalid={reviewError ? true : undefined}>
            <FieldLabel htmlFor="shop-review" className="gap-2">
              <BrandMark name="google" className="size-4" />
              {W.review}
            </FieldLabel>
            <Input
              className="h-11 md:h-9"
              id="shop-review"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={draft.review}
              placeholder="g.page/r/…"
              aria-invalid={reviewError ? true : undefined}
              onChange={(e) => set({ review: e.target.value })}
              onBlur={() => {
                const r = googleReviewUrl(draft.review);
                if (r?.ok && r.value !== draft.review) set({ review: r.value });
              }}
            />
            {reviewError ? (
              <FieldError>{reviewError}</FieldError>
            ) : (
              <FieldDescription>{W.reviewHelp}</FieldDescription>
            )}
          </Field>
        </SettingsCard>

        <SettingsCard title={W.whereCard}>
          <Field>
            <FieldLabel htmlFor="shop-address">{W.address}</FieldLabel>
            <Textarea
              id="shop-address"
              rows={2}
              maxLength={200}
              value={draft.address}
              autoComplete="street-address"
              onChange={(e) => set({ address: e.target.value })}
            />
          </Field>
          <SwitchRow
            id="shop-show-address"
            label={W.showAddress}
            help={W.showAddressHelp}
            checked={draft.showAddress}
            onCheckedChange={(showAddress) => set({ showAddress })}
          />
          <PinField pin={draft.pin} onChange={(pin) => set({ pin })} />
          <Field>
            <FieldLabel htmlFor="shop-pickup-note">{W.pickupNote}</FieldLabel>
            <Textarea
              id="shop-pickup-note"
              rows={2}
              maxLength={200}
              value={draft.pickupNote}
              onChange={(e) => set({ pickupNote: e.target.value })}
            />
            <FieldDescription>{W.pickupNoteHelp}</FieldDescription>
          </Field>
        </SettingsCard>
      </form>
      <SaveBar
        dirty={dirty}
        valid={valid}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
        }}
        onSave={() => void section.save(() => saveShop.mutateAsync(factsOf(draft)))}
      />
    </SettingsPage>
  );
}

/** Paste a Google Maps link; a short link is read by the server (no Maps API, decision Location A). */
function PinField({
  pin,
  onChange,
}: {
  pin: LatLng | null;
  onChange: (pin: LatLng | null) => void;
}) {
  const [text, setText] = React.useState('');
  const [bad, setBad] = React.useState(false);
  const resolve = useResolveMapsLink();

  const read = async (value: string) => {
    const trimmed = value.trim();
    setBad(false);
    if (!trimmed) return;
    const parsed = parseMapsLink(trimmed);
    if (parsed) {
      onChange(parsed);
      setText('');
      return;
    }
    if (isShortMapsLink(trimmed)) {
      try {
        onChange(await resolve.mutateAsync({ url: trimmed }));
        setText('');
        return;
      } catch {
        // Falls through to the error line.
      }
    }
    setBad(true);
  };

  return (
    <Field data-invalid={bad ? true : undefined}>
      <FieldLabel htmlFor="shop-pin" className="gap-2">
        <BrandMark name="google-maps" className="size-4" />
        {W.pin}
      </FieldLabel>
      {pin ? (
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm text-success-soft-foreground">
          <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {W.pinFound(pin.lat.toFixed(5), pin.lng.toFixed(5))}
            <span className="block text-xs opacity-80">{W.pinSet}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 md:size-9"
            aria-label={W.pinClear}
            onClick={() => onChange(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : null}
      <div className="relative">
        <MapPinIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id="shop-pin"
          type="url"
          inputMode="url"
          value={text}
          placeholder={W.pinPlaceholder}
          className="h-11 pl-9 md:h-9"
          aria-invalid={bad ? true : undefined}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (pasted) {
              e.preventDefault();
              setText(pasted);
              void read(pasted);
            }
          }}
          onBlur={() => void read(text)}
        />
        {resolve.isPending ? (
          <Spinner
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2"
            aria-label={W.pinChecking}
          />
        ) : null}
      </div>
      {bad ? (
        <FieldError className="flex items-start gap-1">
          <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {W.pinBad}
        </FieldError>
      ) : (
        <FieldDescription>{W.pinHelp}</FieldDescription>
      )}
    </Field>
  );
}
