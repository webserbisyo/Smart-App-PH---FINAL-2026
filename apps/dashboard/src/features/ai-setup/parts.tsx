import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CircleAlertIcon,
  CopyIcon,
  LockIcon,
  PlusIcon,
  RocketIcon,
  Trash2Icon,
  TruckIcon,
  XIcon,
} from 'lucide-react';
import {
  aiSetupWords,
  formatPeso,
  type AiDelivery,
  type AiHours,
  type AiLook,
  type AiShop,
  type OwnerSettings,
  type StorefrontDraftState,
  type Weekday,
} from '@smartapp/core';
import { Button, buttonVariants } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Label } from '@smartapp/ui/components/label';
import { Switch } from '@smartapp/ui/components/switch';
import { Textarea } from '@smartapp/ui/components/textarea';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { cn } from 'cn';
import { TimeField } from '@/app/hours/time-field';
import { WEEK, dayName, timesText } from '@/app/hours/week';
import { ImageUploadRow } from '@/app/image-upload-row';
import { Notice } from '@/app/notice';
import { PesoInput } from '@/app/peso-input';
import { shopDraftOf, shopProblems } from '@/app/shop-facts';
import type { DraftApi, SetupDraft } from './draft.js';
import { PartFrame } from './part-frame.js';
import { MAX_AREAS, MAX_BANNERS, partHasProblem, shopWith } from './part-values.js';

const W = aiSetupWords;

interface PartProps {
  draft: SetupDraft;
  api: DraftApi;
  settings: OwnerSettings;
  onSave: () => void;
}

function TextField({
  label,
  hint,
  error,
  value,
  max,
  long = false,
  count = false,
  type,
  placeholder,
  onChange,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  value: string;
  max: number;
  long?: boolean;
  count?: boolean;
  type?: 'tel' | 'url' | undefined;
  placeholder?: string | undefined;
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  const shared = {
    id,
    value,
    maxLength: max,
    placeholder,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? `${id}-hint` : undefined,
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {count ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {W.look.left(value.length, max)}
          </span>
        ) : null}
      </div>
      {long ? (
        <Textarea {...shared} className="min-h-24" onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          {...shared}
          type={type}
          className="h-11 md:h-10"
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error || hint ? (
        <p
          id={`${id}-hint`}
          className={cn('text-sm', error ? 'text-destructive-text' : 'text-muted-foreground')}
        >
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}

const NO_SHOP: AiShop = {
  phone: null,
  messenger: null,
  facebook: null,
  address: null,
  city: null,
  pickupNote: null,
};

export function ShopPart({ draft, api, settings, onSave }: PartProps) {
  const S = W.shop;
  const read = draft.reading.shop ?? NO_SHOP;
  const now = shopDraftOf(settings.shop);
  const wrong = shopProblems(shopWith(read, settings.shop));
  const set = (patch: Partial<AiShop>) =>
    api.edit('shop', (r) => ({ ...r, shop: { ...(r.shop ?? NO_SHOP), ...patch } }));
  const orNull = (text: string) => (text === '' ? null : text);
  return (
    <PartFrame
      part="shop"
      title={S.title}
      line={S.line}
      draft={draft}
      api={api}
      bad={partHasProblem('shop', draft.reading, settings)}
      onSave={onSave}
      onFill={() => set({})}
      now={[
        { label: S.phone, value: now.phone || null },
        { label: S.messenger, value: now.messenger || null },
        { label: S.facebook, value: now.facebook || null },
        { label: S.address, value: now.address || null },
        { label: S.city, value: now.city || null },
        { label: S.pickupNote, value: now.pickupNote || null },
      ]}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={S.phone}
          type="tel"
          value={read.phone ?? ''}
          max={20}
          error={read.phone ? wrong.phone : undefined}
          onChange={(v) => set({ phone: orNull(v) })}
        />
        <TextField
          label={S.city}
          value={read.city ?? ''}
          max={60}
          error={read.city ? wrong.city : undefined}
          onChange={(v) => set({ city: orNull(v) })}
        />
        <TextField
          label={S.messenger}
          hint={S.messengerHint}
          value={read.messenger ?? ''}
          max={100}
          error={read.messenger ? wrong.messenger : undefined}
          onChange={(v) => set({ messenger: orNull(v) })}
        />
        <TextField
          label={S.facebook}
          type="url"
          value={read.facebook ?? ''}
          max={200}
          error={read.facebook ? wrong.facebook : undefined}
          onChange={(v) => set({ facebook: orNull(v) })}
        />
      </div>
      <TextField
        label={S.address}
        value={read.address ?? ''}
        max={200}
        onChange={(v) => set({ address: orNull(v) })}
      />
      <TextField
        label={S.pickupNote}
        value={read.pickupNote ?? ''}
        max={200}
        onChange={(v) => set({ pickupNote: orNull(v) })}
      />
    </PartFrame>
  );
}

export function HoursPart({ draft, api, settings, onSave }: PartProps) {
  const H = W.hours;
  const hours = draft.reading.hours ?? [];
  const setHours = (change: (hours: AiHours) => AiHours) =>
    api.edit('hours', (r) => ({ ...r, hours: change(r.hours ?? []) }));
  const of = (day: Weekday) => hours.filter((h) => h.day === day);
  const first = WEEK.map((d) => of(d)).find((list) => list.length > 0) ?? [];
  const usual = first[0] ?? { open: '10:00', close: '21:00' };
  const nowOf = (day: Weekday) => timesText(settings.hours.hours.filter((h) => h.day === day));
  return (
    <PartFrame
      part="hours"
      title={H.title}
      line={H.line}
      draft={draft}
      api={api}
      bad={partHasProblem('hours', draft.reading, settings)}
      onSave={onSave}
      onFill={() => setHours(() => settings.hours.hours)}
      now={WEEK.map((day) => ({ label: dayName(day), value: nowOf(day) }))}
    >
      <ul className="flex flex-col divide-y">
        {WEEK.map((day) => {
          const list = of(day);
          return (
            <li key={day} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2">
              <Label className="flex min-h-11 w-32 items-center gap-2.5 font-semibold md:min-h-9">
                <Switch
                  checked={list.length > 0}
                  onCheckedChange={(on) =>
                    setHours((now) =>
                      on
                        ? [...now, { day, open: usual.open, close: usual.close }]
                        : now.filter((h) => h.day !== day),
                    )
                  }
                />
                {dayName(day)}
              </Label>
              {list.length === 0 ? (
                <span className="text-sm text-muted-foreground">{H.closed}</span>
              ) : (
                <div className="flex flex-col gap-2">
                  {list.map((range, i) => {
                    const bad = range.close <= range.open;
                    const put = (patch: { open?: string; close?: string }) =>
                      setHours((now) => now.map((h) => (h === range ? { ...h, ...patch } : h)));
                    return (
                      <div key={i} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <TimeField
                            label={H.opens(dayName(day))}
                            value={range.open}
                            invalid={bad}
                            onChange={(open) => put({ open })}
                          />
                          <span aria-hidden="true" className="text-muted-foreground">
                            –
                          </span>
                          <TimeField
                            label={H.closes(dayName(day))}
                            value={range.close}
                            isClose
                            invalid={bad}
                            onChange={(close) => put({ close })}
                          />
                        </div>
                        {bad ? <p className="text-sm text-destructive-text">{H.bad}</p> : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {first.length > 0 ? (
        <Button
          variant="outline"
          className="h-11 self-start md:h-9"
          onClick={() =>
            setHours((now) =>
              WEEK.filter((d) => now.some((h) => h.day === d)).flatMap((day) =>
                first.map((h) => ({ ...h, day })),
              ),
            )
          }
        >
          <CopyIcon aria-hidden="true" />
          {H.copy(dayName(first[0]?.day ?? WEEK[0] ?? 1))}
        </Button>
      ) : null}
    </PartFrame>
  );
}

const NO_DELIVERY: AiDelivery = { areas: [], freeDeliveryFrom: null };

export function DeliveryPart({ draft, api, settings, onSave }: PartProps) {
  const D = W.delivery;
  const read = draft.reading.delivery ?? NO_DELIVERY;
  const set = (patch: Partial<AiDelivery>) =>
    api.edit('delivery', (r) => ({ ...r, delivery: { ...(r.delivery ?? NO_DELIVERY), ...patch } }));
  const setArea = (at: number, patch: Partial<AiDelivery['areas'][number]>) =>
    set({ areas: read.areas.map((a, i) => (i === at ? { ...a, ...patch } : a)) });
  const blank = { name: '', fee: 0, etaText: read.areas[0]?.etaText ?? D.usualEta };
  const off = !settings.ordering.orderTypes.includes('delivery');
  const zones = settings.delivery.zones;
  return (
    <PartFrame
      part="delivery"
      title={D.title}
      line={D.line}
      draft={draft}
      api={api}
      bad={partHasProblem('delivery', draft.reading, settings)}
      onSave={onSave}
      onFill={() => set({ areas: [blank] })}
      notice={
        off ? (
          <Notice tone="info" icon={<TruckIcon className="size-4" />}>
            {D.turnOn}
          </Notice>
        ) : null
      }
      now={[
        ...(zones.length === 0
          ? [{ label: D.title, value: null }]
          : zones.map((z) => ({ label: z.name, value: `${formatPeso(z.fee)}, ${z.etaText}` }))),
        {
          label: D.free,
          value:
            settings.delivery.freeDeliveryFrom === null
              ? null
              : formatPeso(settings.delivery.freeDeliveryFrom),
        },
      ]}
    >
      <div className="flex flex-col gap-3">
        {read.areas.map((area, i) => (
          <div
            key={i}
            className="grid grid-cols-6 items-end gap-2 rounded-2xl border p-3 sm:grid-cols-12 sm:rounded-none sm:border-0 sm:p-0"
          >
            <div className="col-span-5 sm:col-span-5">
              <Input
                aria-label={D.area}
                placeholder={D.area}
                value={area.name}
                maxLength={60}
                className="h-11 md:h-10"
                aria-invalid={area.name.trim() === '' || undefined}
                onChange={(e) => setArea(i, { name: e.target.value })}
              />
            </div>
            <div className="col-span-3 row-start-2 sm:col-span-2 sm:row-start-auto">
              <PesoInput
                aria-label={`${area.name} ${D.fee}`}
                placeholder={D.fee}
                className="md:h-10"
                value={area.fee}
                onChange={(fee) => setArea(i, { fee })}
              />
            </div>
            <div className="col-span-3 row-start-2 sm:col-span-4 sm:row-start-auto">
              <Input
                aria-label={`${area.name} ${D.eta}`}
                placeholder={D.eta}
                value={area.etaText}
                maxLength={40}
                className="h-11 md:h-10"
                aria-invalid={area.etaText.trim() === '' || undefined}
                onChange={(e) => setArea(i, { etaText: e.target.value })}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 justify-self-end text-muted-foreground md:size-10"
              aria-label={D.removeArea(area.name)}
              onClick={() => set({ areas: read.areas.filter((_, at) => at !== i) })}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
        ))}
        {read.areas.length + zones.length < MAX_AREAS ? (
          <Button
            variant="outline"
            className="h-11 self-start md:h-9"
            onClick={() => set({ areas: [...read.areas, blank] })}
          >
            <PlusIcon aria-hidden="true" />
            {D.addArea}
          </Button>
        ) : null}
      </div>
      <div className="flex max-w-60 flex-col gap-1.5">
        <Label htmlFor="setup-free">{D.free}</Label>
        <PesoInput
          id="setup-free"
          value={read.freeDeliveryFrom ?? 0}
          placeholder="0"
          onChange={(v) => set({ freeDeliveryFrom: v > 0 ? v : null })}
        />
        <p className="text-sm text-muted-foreground">{D.freeHint}</p>
      </div>
    </PartFrame>
  );
}

const NO_LOOK: AiLook = { tagline: null, about: null, announcement: null, banners: [] };
const BANNER = { aspect: 16 / 9, side: 1600 };

export function LookPart({
  draft,
  api,
  onSave,
  settings,
  storefront,
}: PartProps & { storefront: StorefrontDraftState }) {
  const L = W.look;
  const read = draft.reading.look ?? NO_LOOK;
  const set = (patch: Partial<AiLook>) =>
    api.edit('look', (r) => ({ ...r, look: { ...(r.look ?? NO_LOOK), ...patch } }));
  const setBanner = (at: number, patch: Partial<AiLook['banners'][number]>) =>
    set({ banners: read.banners.map((b, i) => (i === at ? { ...b, ...patch } : b)) });
  const orNull = (text: string) => (text === '' ? null : text);
  const now = storefront.published;
  const has = now.look.banners.length;
  const waiting = JSON.stringify(storefront.draft) !== JSON.stringify(storefront.published);
  return (
    <PartFrame
      part="look"
      title={L.title}
      line={L.line}
      draft={draft}
      api={api}
      bad={partHasProblem('look', draft.reading, settings)}
      onSave={onSave}
      onFill={() => set({})}
      notice={
        waiting ? (
          <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
            {L.ownerWaits}
          </Notice>
        ) : null
      }
      now={[
        { label: L.tagline, value: now.tagline },
        { label: L.about, value: now.about },
        { label: L.announcement, value: now.look.announcement?.text ?? null },
        { label: L.banners, value: has > 0 ? L.left(has, MAX_BANNERS) : null },
      ]}
    >
      <TextField
        label={L.tagline}
        value={read.tagline ?? ''}
        max={80}
        count
        onChange={(v) => set({ tagline: orNull(v) })}
      />
      <TextField
        label={L.about}
        value={read.about ?? ''}
        max={600}
        long
        count
        onChange={(v) => set({ about: orNull(v) })}
      />
      <TextField
        label={L.announcement}
        hint={L.announcementHint}
        value={read.announcement ?? ''}
        max={200}
        onChange={(v) => set({ announcement: orNull(v) })}
      />
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-bold">{L.banners}</h3>
        {has >= MAX_BANNERS ? (
          <p className="text-sm text-muted-foreground">{L.bannersFull}</p>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          {(has >= MAX_BANNERS ? [] : read.banners).map((banner, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border p-3">
              <ImageUploadRow
                id={`banner-photo-${i}`}
                kind="banner"
                maxSide={BANNER.side}
                label={L.banner(i + 1)}
                help={banner.photo ? undefined : L.bannerNeeds}
                src={banner.photo}
                crop={BANNER}
                cover
                onUploaded={(up) => setBanner(i, { photo: up.sample ? up.preview : up.ref })}
                onRemove={() => setBanner(i, { photo: null })}
              />
              <Input
                aria-label={`${L.banner(i + 1)} ${L.bannerTitle}`}
                placeholder={L.bannerTitle}
                value={banner.title}
                maxLength={40}
                className="h-11 font-semibold md:h-10"
                onChange={(e) => setBanner(i, { title: e.target.value })}
              />
              <Input
                aria-label={`${L.banner(i + 1)} ${L.bannerText}`}
                placeholder={L.bannerText}
                value={banner.description ?? ''}
                maxLength={90}
                className="h-11 md:h-10"
                onChange={(e) => setBanner(i, { description: orNull(e.target.value) })}
              />
              <Button
                variant="ghost"
                className="h-11 self-start text-muted-foreground md:h-9"
                onClick={() => set({ banners: read.banners.filter((_, at) => at !== i) })}
              >
                <Trash2Icon aria-hidden="true" />
                {L.removeBanner}
              </Button>
            </div>
          ))}
        </div>
        {read.banners.length + has < MAX_BANNERS ? (
          <Button
            variant="outline"
            className="h-11 self-start md:h-9"
            onClick={() =>
              set({ banners: [...read.banners, { title: '', description: null, photo: null }] })
            }
          >
            <PlusIcon aria-hidden="true" />
            {L.addBanner}
          </Button>
        ) : null}
      </section>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/50 p-3.5 text-sm">
        <span className="min-w-0 flex-1 basis-60 text-muted-foreground">{L.colours}</span>
        <Link
          to="/editor"
          className={buttonVariants({ variant: 'outline', className: 'h-11 bg-card md:h-9' })}
        >
          <RocketIcon aria-hidden="true" />
          {L.openEditor}
        </Link>
      </div>
    </PartFrame>
  );
}

/** Why there is no Payments part, and what to send the owner instead (T132, T254). */
export function PayPart({ saw, shopName }: { saw: boolean; shopName: string }) {
  const P = W.pay;
  const message = P.message(shopName);
  return (
    <section className="flex max-w-2xl flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs md:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <LockIcon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-bold">{P.title}</h2>
          <p className="text-sm text-muted-foreground">{P.line}</p>
        </div>
      </div>
      {saw ? (
        <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
          {P.saw}
        </Notice>
      ) : null}
      <p className="rounded-2xl bg-muted/60 p-3.5 text-sm">{message}</p>
      <CopyButton value={message} label={P.copy} className="h-11 self-start md:h-10" />
    </section>
  );
}
