import * as React from 'react';
import {
  Building2Icon,
  ExternalLinkIcon,
  EyeIcon,
  LinkIcon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  QrCodeIcon,
  ShoppingBagIcon,
} from 'lucide-react';
import {
  facebookPageUrl,
  formatPhPhone,
  googleReviewUrl,
  messengerHandle,
  normalisePhPhone,
  settingsWords,
  shopLinkWords,
  type OwnerSettings,
} from '@smartapp/core';
import { useSaveShopFacts } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Switch } from '@smartapp/ui/components/switch';
import { Textarea } from '@smartapp/ui/components/textarea';
import { BrandMark, type BrandMarkName } from '@smartapp/ui/compositions/brand-mark';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import type { ShopInfoPart } from '@smartapp/ui/compositions/shop-info-view';
import { cn } from 'cn';
import { useShop } from '@/app/shop';
import { ShopMark } from '@/app/shell/shop-status';
import { shopDraftOf, shopFactsOf, shopProblems, type ShopDraft } from '@/app/shop-facts';
import { useChangeLink } from '@/app/shell/change-link';
import { useShareShop } from '@/app/shell/share-shop';
import { LinkText, useMayChangeLink } from '@/app/shop-link-line';
import { storefrontUrl } from '@/app/use-nav-items';
import { PinField } from '../pin-field.js';
import { PostersCard } from '../posters-card.js';
import { ShopPreview } from '../shop-preview.js';
import { EditButton, RowsCard, SettingsRow } from '../settings-row.js';
import {
  SaveBar,
  SettingsPage,
  WithSettings,
  serverError,
  useDraft,
  useSectionSave,
} from '../settings-ui.js';
import { shortLink } from '../use-status.js';

const W = settingsWords.shop;

type RowId =
  | 'name'
  | 'city'
  | 'phone'
  | 'messenger'
  | 'facebook'
  | 'review'
  | 'address'
  | 'pin'
  | 'pickup-note';

/** Where each row shows in the Shop info sheet, so the preview can go there while it is edited (T229). */
const PART_OF: Record<RowId, ShopInfoPart | null> = {
  name: 'name',
  phone: 'contact',
  messenger: 'contact',
  facebook: 'contact',
  // Its own card under the sheet.
  review: null,
  // Not on the sheet: only the founder's check reads it.
  city: null,
  address: 'address',
  pin: 'address',
  'pickup-note': 'address',
};

export function ShopSettingsScreen() {
  return <WithSettings>{(settings) => <ShopForm settings={settings} />}</WithSettings>;
}

function ShopForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  const saved = React.useMemo(() => shopDraftOf(settings.shop), [settings]);
  const { draft, setDraft, dirty, reset } = useDraft(saved);
  const saveShop = useSaveShopFacts();
  const section = useSectionSave(settingsWords.sectionTitles.shop);
  const set = (patch: Partial<ShopDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const link = storefrontUrl(shop.slug);
  const share = useShareShop();
  const changeLink = useChangeLink();
  const mayChange = useMayChangeLink();
  // The one row whose fields are open; a row with a problem stays open until it is fixed.
  const [editing, setEditing] = React.useState<RowId | null>(null);
  const flip = (row: RowId) => setEditing((now) => (now === row ? null : row));

  const problems = shopProblems(draft);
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

  const nameOpen = editing === 'name' || problems.name !== undefined;
  const messengerUrl = chat?.ok ? `https://m.me/${encodeURIComponent(chat.value)}` : null;
  const review = googleReviewUrl(draft.review);
  const save = () => void section.save(() => saveShop.mutateAsync(shopFactsOf(draft)));

  return (
    <SettingsPage
      id="shop"
      preview={
        <ShopPreview
          facts={shopFactsOf(draft)}
          slug={shop.slug}
          editing={editing ? PART_OF[editing] : null}
        />
      }
      aside={<PostersCard slug={shop.slug} name={settings.shop.name} />}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty && valid) save();
        }}
      >
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3.5">
              <ShopMark shop={shop} size="lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-lg leading-snug font-bold break-words text-foreground">
                  {draft.name.trim() || W.name}
                </p>
                <p className="text-sm text-muted-foreground">{W.kindLine[settings.kind]}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                className="size-11 shrink-0 font-semibold text-primary hover:text-primary md:w-auto md:px-2.5"
                aria-label={settingsWords.row.aria(W.rename, W.name)}
                aria-expanded={nameOpen}
                aria-controls={nameOpen ? 'shop-row-name' : undefined}
                onClick={() => flip('name')}
              >
                <PencilIcon aria-hidden="true" className="md:hidden" />
                <span className="hidden md:inline">
                  {nameOpen ? settingsWords.row.done : W.rename}
                </span>
              </Button>
            </div>
            {nameOpen ? (
              <Field id="shop-row-name" data-invalid={problems.name ? true : undefined}>
                <FieldLabel htmlFor="shop-name">{W.name}</FieldLabel>
                <Input
                  className={INPUT}
                  id="shop-name"
                  value={draft.name}
                  maxLength={60}
                  autoComplete="organization"
                  aria-invalid={problems.name ? true : undefined}
                  onChange={(e) => set({ name: e.target.value })}
                />
                {problems.name ? <FieldError>{problems.name}</FieldError> : null}
              </Field>
            ) : null}
          </div>
          <div className="@container flex flex-col gap-2 border-t border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-w-0 basis-full items-center gap-2 @lg:flex-1 @lg:basis-0">
                <p className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-foreground">
                  <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <LinkText slug={shop.slug} />
                </p>
                {mayChange ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 shrink-0 px-3 font-semibold md:h-9"
                    aria-label={shopLinkWords.change}
                    onClick={changeLink}
                  >
                    <PencilIcon aria-hidden="true" />
                    {shopLinkWords.short}
                  </Button>
                ) : null}
              </div>
              <CopyButton value={link} label={W.copy} variant="secondary" className={LINK_BUTTON} />
              <Button
                variant="secondary"
                className={LINK_BUTTON}
                nativeButton={false}
                render={<a href={link} target="_blank" rel="noopener noreferrer" />}
              >
                <ExternalLinkIcon aria-hidden="true" />
                {W.open}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className={LINK_BUTTON}
                onClick={() => share('shop')}
              >
                <QrCodeIcon aria-hidden="true" />
                {W.qr}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {mayChange ? shopLinkWords.help : shopLinkWords.sample}
            </p>
          </div>
        </Card>

        <RowsCard title={W.reachCard}>
          <TextRow
            id="phone"
            icon={<PhoneIcon />}
            title={W.phone}
            value={draft.phone}
            empty={W.phoneEmpty}
            open={editing === 'phone' || phoneError !== undefined}
            onFlip={() => flip('phone')}
            error={phoneError}
            help={W.phoneHelp}
          >
            <Input
              className={INPUT}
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
          </TextRow>
          <TextRow
            id="messenger"
            brand="messenger"
            title={W.messenger}
            value={chat?.ok ? `m.me/${chat.value}` : draft.messenger}
            empty={W.messengerEmpty}
            testUrl={messengerUrl}
            open={editing === 'messenger' || messengerError !== undefined}
            onFlip={() => flip('messenger')}
            error={messengerError}
            help={chat?.ok ? W.messengerOpens(chat.value) : W.messengerHelp}
            extra={
              fromPage ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 self-start md:h-9"
                  onClick={() => set({ messenger: fromPage })}
                >
                  {W.messengerFromFacebook}
                </Button>
              ) : null
            }
          >
            <Input
              className={INPUT}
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
          </TextRow>
          <TextRow
            id="facebook"
            brand="facebook"
            title={W.facebook}
            value={shortLink(draft.facebook)}
            empty={W.facebookEmpty}
            testUrl={page?.ok ? page.value : null}
            open={editing === 'facebook' || facebookError !== undefined}
            onFlip={() => flip('facebook')}
            error={facebookError}
            help={W.facebookHelp}
          >
            <Input
              className={INPUT}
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
          </TextRow>
          <TextRow
            id="review"
            brand="google"
            title={W.review}
            value={shortLink(draft.review)}
            empty={W.reviewEmpty}
            testUrl={review?.ok ? review.value : null}
            open={editing === 'review' || reviewError !== undefined}
            onFlip={() => flip('review')}
            error={reviewError}
            help={W.reviewHelp}
          >
            <Input
              className={INPUT}
              id="shop-review"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={draft.review}
              placeholder="g.page/r/…"
              aria-invalid={reviewError ? true : undefined}
              onChange={(e) => set({ review: e.target.value })}
              onBlur={() => {
                if (review?.ok && review.value !== draft.review) set({ review: review.value });
              }}
            />
          </TextRow>
        </RowsCard>

        <RowsCard title={W.whereCard}>
          <TextRow
            id="city"
            icon={<Building2Icon />}
            title={W.city}
            value={draft.city}
            empty={W.cityEmpty}
            open={editing === 'city' || problems.city !== undefined}
            onFlip={() => flip('city')}
            error={problems.city ?? serverError(section.fieldErrors, 'city', W.cityBad)}
          >
            <Input
              id="shop-city"
              className={INPUT}
              value={draft.city}
              maxLength={60}
              autoComplete="address-level2"
              placeholder={W.cityPlaceholder}
              aria-invalid={problems.city ? true : undefined}
              onChange={(e) => set({ city: e.target.value })}
            />
          </TextRow>
          <TextRow
            id="address"
            icon={<MapPinIcon />}
            title={W.address}
            value={draft.address}
            empty={W.addressEmpty}
            open={editing === 'address'}
            onFlip={() => flip('address')}
          >
            <Textarea
              id="shop-address"
              rows={2}
              maxLength={200}
              value={draft.address}
              autoComplete="street-address"
              onChange={(e) => set({ address: e.target.value })}
            />
          </TextRow>
          <SettingsRow
            icon={<BrandMark name="google-maps" className="size-6" />}
            tone="brand"
            title={W.pin}
            line={draft.pin ? W.pinRow : W.pinEmpty}
            action={
              <EditButton
                name={W.pin}
                label={W.pinMove}
                empty={draft.pin === null}
                open={editing === 'pin'}
                controls="shop-row-pin"
                onClick={() => flip('pin')}
              />
            }
          >
            {editing === 'pin' ? (
              <div id="shop-row-pin">
                <PinField pin={draft.pin} onChange={(pin) => set({ pin })} />
              </div>
            ) : null}
          </SettingsRow>
          <SettingsRow
            icon={<EyeIcon />}
            title={W.showAddress}
            titleFor="shop-show-address"
            line={W.showAddressHelp}
            action={
              <Switch
                id="shop-show-address"
                checked={draft.showAddress}
                onCheckedChange={(showAddress) => set({ showAddress })}
              />
            }
          />
          <TextRow
            id="pickup-note"
            icon={<ShoppingBagIcon />}
            title={W.pickupNote}
            value={draft.pickupNote}
            empty={W.pickupNoteEmpty}
            open={editing === 'pickup-note'}
            onFlip={() => flip('pickup-note')}
            help={W.pickupNoteHelp}
          >
            <Textarea
              id="shop-pickup-note"
              rows={2}
              maxLength={200}
              value={draft.pickupNote}
              onChange={(e) => set({ pickupNote: e.target.value })}
            />
          </TextRow>
        </RowsCard>
      </form>
      <SaveBar
        dirty={dirty}
        valid={valid}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
          setEditing(null);
        }}
        onSave={save}
      />
    </SettingsPage>
  );
}

const INPUT = 'h-11 md:h-10';
const LINK_BUTTON = 'h-11 flex-1 gap-1.5 rounded-xl px-3.5 text-sm font-semibold sm:flex-none';

/** One fact of the shop: what is saved in a line, and its field under it once Edit or Add is tapped. */
function TextRow({
  id,
  icon,
  brand,
  title,
  value,
  empty,
  testUrl = null,
  open,
  onFlip,
  error,
  help,
  extra,
  children,
}: {
  id: RowId;
  icon?: React.ReactNode;
  brand?: BrandMarkName | undefined;
  title: string;
  value: string;
  // What it is for, while there is nothing in it.
  empty: string;
  // Opens the link as a customer would, so the owner sees if it is the right page.
  testUrl?: string | null;
  open: boolean;
  onFlip: () => void;
  error?: string | undefined;
  help?: string | undefined;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const filled = value.trim() !== '';
  const row = `shop-row-${id}`;
  return (
    <SettingsRow
      icon={brand ? <BrandMark name={brand} className="size-6" /> : icon}
      tone={brand ? 'brand' : 'plain'}
      title={title}
      line={filled ? value : empty}
      // An address on the web is cut at its end, never in the middle of a word.
      wrapLine={!brand || !filled}
      action={
        <>
          {testUrl && !open ? (
            <TestLink url={testUrl} name={title} className="hidden sm:flex" />
          ) : null}
          <EditButton name={title} open={open} empty={!filled} controls={row} onClick={onFlip} />
        </>
      }
    >
      {open ? (
        <Field id={row} data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor={`shop-${id}`} className="sr-only">
            {title}
          </FieldLabel>
          {children}
          {error ? (
            <FieldError>{error}</FieldError>
          ) : help ? (
            <FieldDescription>{help}</FieldDescription>
          ) : null}
          {testUrl ? <TestLink url={testUrl} name={title} className="self-start" /> : null}
          {extra}
        </Field>
      ) : null}
    </SettingsRow>
  );
}

function TestLink({ url, name, className }: { url: string; name: string; className: string }) {
  return (
    <Button
      variant="ghost"
      nativeButton={false}
      render={<a href={url} target="_blank" rel="noopener noreferrer" />}
      aria-label={W.testAria(name)}
      className={cn('h-11 gap-1.5 px-2.5 text-sm font-semibold text-muted-foreground', className)}
    >
      <ExternalLinkIcon aria-hidden="true" />
      {W.test}
    </Button>
  );
}
