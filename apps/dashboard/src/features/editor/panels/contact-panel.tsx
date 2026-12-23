import * as React from 'react';
import { ExternalLinkIcon, MapPinIcon, PhoneIcon, ShoppingBagIcon } from 'lucide-react';
import {
  editorWords,
  facebookPageUrl,
  formatPhPhone,
  googleReviewUrl,
  messengerHandle,
  normalisePhPhone,
  settingsWords,
  type ShopFacts,
} from '@smartapp/core';
import { useOwnerSettings, useSaveShopFacts } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupTextarea,
} from '@smartapp/ui/components/input-group';
import { Switch } from '@smartapp/ui/components/switch';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { shopDraftOf, shopFactsOf, shopProblems, type ShopDraft } from '@/app/shop-facts';
import { PanelBody } from './panel-body.js';
import { MoreLink, PanelSaveButton, PanelWaiting, usePanelSave } from './panel-save.js';
import type { LiveHost, PanelProps } from '../panel-types.js';
import { useLiveEdit } from './use-live-edit.js';

const W = editorWords.contact;
const S = settingsWords.shop;

/** A link without its https://, which the checks add back: the part that matters fits in the box. */
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '');

/** How customers reach the shop and where it is (T208): the same boxes and checks as Settings, live on Save. */
export function ContactPanel({ phone, live }: PanelProps) {
  const settings = useOwnerSettings();
  if (!settings.data)
    return <PanelWaiting failed={settings.isError} onRetry={() => void settings.refetch()} />;
  return <ContactFields saved={settings.data.shop} phone={phone} live={live} />;
}

function ContactFields({
  saved,
  phone,
  live,
}: {
  saved: ShopFacts;
  phone: boolean;
  live: LiveHost;
}) {
  const start = React.useMemo(() => shopDraftOf(saved), [saved]);
  // Only what the owner typed; the rest follows what is saved.
  const [typed, setTyped] = React.useState<Partial<ShopDraft>>({});
  const draft = { ...start, ...typed };
  const set = (patch: Partial<ShopDraft>) => setTyped((t) => ({ ...t, ...patch }));
  const facts = shopFactsOf(draft);
  const problems = shopProblems(draft);
  const valid = Object.values(problems).every((p) => p === undefined);
  const dirty =
    !valid || JSON.stringify(facts.contact) !== JSON.stringify(shopFactsOf(start).contact);
  const saveShop = useSaveShopFacts();
  const panel = usePanelSave('contact');

  const save = async () => {
    if (!valid) return false;
    const ok = await panel.save(() => saveShop.mutateAsync(facts));
    if (ok) {
      live.saved({ contact: facts.contact });
      setTyped({});
    }
    return ok;
  };
  useLiveEdit(live, {
    part: 'contact',
    dirty,
    live: valid ? { contact: facts.contact } : null,
    save,
  });

  const server = (key: string, text: string) =>
    Object.keys(panel.fieldErrors).some((k) => k.toLowerCase().includes(key)) ? text : undefined;
  const chat = messengerHandle(draft.messenger);
  const page = facebookPageUrl(draft.facebook);
  const review = googleReviewUrl(draft.review);
  const pageHandle = page?.ok ? messengerHandle(page.value) : null;
  // One tap fills Messenger from the Facebook page, when the page can open a chat and differs.
  const fromPage =
    pageHandle?.ok && !(chat?.ok && chat.value === pageHandle.value) ? pageHandle.value : null;

  return (
    <PanelBody
      footer={
        <>
          {phone ? null : <MoreLink to="/settings/shop">{W.pin}</MoreLink>}
          <PanelSaveButton
            status={panel.status}
            disabled={!dirty || !valid}
            wide={phone}
            onSave={() => void save()}
          >
            {W.save}
          </PanelSaveButton>
        </>
      }
    >
      <TextBox
        id="phone"
        label={S.phone}
        icon={<PhoneIcon aria-hidden />}
        value={draft.phone}
        error={problems.phone ?? server('phone', S.phoneBad)}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder={W.phonePlaceholder}
        onType={(text) => set({ phone: text })}
        onBlur={() => {
          const p = normalisePhPhone(draft.phone);
          if (p.ok) set({ phone: formatPhPhone(p.e164) });
        }}
      />
      <TextBox
        id="messenger"
        label={S.messenger}
        icon={<BrandMark name="messenger" className="size-5" />}
        value={draft.messenger}
        error={problems.messenger ?? server('messenger', S.messengerBad)}
        testUrl={chat?.ok ? `https://m.me/${encodeURIComponent(chat.value)}` : null}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="facebook.com/yourshop"
        onType={(text) => set({ messenger: text })}
        onBlur={() => {
          if (chat?.ok && chat.value !== draft.messenger) set({ messenger: chat.value });
        }}
      >
        {fromPage ? (
          <Button
            variant="outline"
            className="h-11 self-start md:h-9"
            onClick={() => set({ messenger: fromPage })}
          >
            {S.messengerFromFacebook}
          </Button>
        ) : null}
      </TextBox>
      <TextBox
        id="facebook"
        label={S.facebook}
        icon={<BrandMark name="facebook" className="size-5" />}
        value={short(draft.facebook)}
        error={problems.facebook ?? server('facebook', S.facebookBad)}
        testUrl={page?.ok ? page.value : null}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="facebook.com/yourshop"
        onType={(text) => set({ facebook: text })}
        onBlur={() => {
          if (page?.ok && page.value !== draft.facebook) set({ facebook: page.value });
        }}
      />
      <TextBox
        id="review"
        label={S.review}
        icon={<BrandMark name="google" className="size-5" />}
        value={short(draft.review)}
        error={problems.review ?? server('review', S.reviewBad)}
        testUrl={review?.ok ? review.value : null}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="g.page/r/…"
        onType={(text) => set({ review: text })}
        onBlur={() => {
          if (review?.ok && review.value !== draft.review) set({ review: review.value });
        }}
      />
      <div className="flex flex-col gap-5 border-t pt-5">
        <LongBox
          id="address"
          label={S.address}
          icon={<MapPinIcon aria-hidden />}
          value={draft.address}
          autoComplete="street-address"
          onType={(text) => set({ address: text })}
        />
        <LongBox
          id="pickup-note"
          label={S.pickupNote}
          icon={<ShoppingBagIcon aria-hidden />}
          value={draft.pickupNote}
          placeholder={S.pickupNoteEmpty}
          onType={(text) => set({ pickupNote: text })}
        />
        <div className="flex items-center gap-3">
          <label htmlFor="editor-show-address" className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{W.showAddress}</span>
            <span className="block text-sm text-muted-foreground">{W.showAddressHelp}</span>
          </label>
          <Switch
            id="editor-show-address"
            checked={draft.showAddress}
            onCheckedChange={(showAddress) => set({ showAddress })}
          />
        </div>
      </div>
      {phone ? <MoreLink to="/settings/shop">{W.pin}</MoreLink> : null}
    </PanelBody>
  );
}

function TextBox({
  id,
  label,
  icon,
  error,
  testUrl = null,
  onType,
  children,
  ...input
}: Omit<React.ComponentProps<typeof InputGroupInput>, 'id' | 'onChange'> & {
  id: string;
  label: string;
  icon: React.ReactNode;
  error: string | undefined;
  /** Opens the link as a customer would: only the owner can tell if it is the right page (T204). */
  testUrl?: string | null;
  onType: (text: string) => void;
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={`editor-${id}`}>{label}</FieldLabel>
      <InputGroup className="h-11">
        <InputGroupAddon>{icon}</InputGroupAddon>
        <InputGroupInput
          id={`editor-${id}`}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onType(e.target.value)}
          {...input}
        />
        {testUrl ? (
          <InputGroupAddon align="inline-end">
            <a
              href={testUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={S.testAria(label)}
              className="relative inline-flex h-8 items-center gap-1 rounded-full bg-success-soft px-2.5 text-xs font-semibold text-success-text outline-none after:absolute after:inset-x-0 after:-inset-y-1.5 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {S.test}
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {error ? <FieldError>{error}</FieldError> : null}
      {children}
    </Field>
  );
}

/** One line until the words need more. */
function LongBox({
  id,
  label,
  icon,
  onType,
  ...input
}: Omit<React.ComponentProps<typeof InputGroupTextarea>, 'id' | 'onChange'> & {
  id: string;
  label: string;
  icon: React.ReactNode;
  onType: (text: string) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={`editor-${id}`}>{label}</FieldLabel>
      <InputGroup className="min-h-11">
        <InputGroupAddon>{icon}</InputGroupAddon>
        <InputGroupTextarea
          id={`editor-${id}`}
          rows={1}
          maxLength={200}
          className="min-h-11 py-2.5"
          onChange={(e) => onType(e.target.value)}
          {...input}
        />
      </InputGroup>
    </Field>
  );
}
