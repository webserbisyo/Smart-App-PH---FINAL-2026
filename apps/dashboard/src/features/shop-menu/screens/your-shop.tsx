import type { ReactElement, ReactNode } from 'react';
import { Link, useNavigate, useRouteContext } from '@tanstack/react-router';
import {
  BellIcon,
  ChartNoAxesColumnIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  IdCardIcon,
  LayoutDashboardIcon,
  LockIcon,
  LogOutIcon,
  MoonIcon,
  QrCodeIcon,
  RocketIcon,
  SettingsIcon,
  SmartphoneIcon,
  UserIcon,
} from 'lucide-react';
import { adminWords, ownerAppWords, shopMenuWords, vocab, words } from '@smartapp/core';
import { useOwnerItems, useOwnerProfile, useStorefrontDraft } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Switch } from '@smartapp/ui/components/switch';
import { isItemSoldOut } from '@/app/catalog/sold-out';
import { LookPicker } from '@/app/look-picker';
import { useInstallGuide } from '@/app/install';
import { CATALOG_ICONS } from '@/app/nav';
import { logoutBlocked } from '@/app/offline/unsent-count';
import { BusyMenu } from '@/app/orders/busy-menu';
import { useToggleSound } from '@/app/orders/sound-button';
import { usePro } from '@/app/pro/store';
import { PRO_ON } from '@/app/pro/use-pro';
import { useShareShop } from '@/app/shell/share-shop';
import { ShopMark, ShopStatusLine } from '@/app/shell/shop-status';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/shop-link';

const W = shopMenuWords;

const CARD = 'divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card';
const ROW = 'min-h-16 gap-3.5 rounded-none border-0 px-3.5 py-2.5';

function RowBody({
  icon,
  title,
  line,
  end,
}: {
  icon: ReactNode;
  title: string;
  line?: string | undefined;
  end?: ReactNode;
}) {
  return (
    <>
      <ItemMedia
        variant="icon"
        className="size-10 rounded-xl bg-muted text-muted-foreground *:size-5!"
      >
        {icon}
      </ItemMedia>
      <ItemContent className="gap-0">
        <ItemTitle className="text-base font-bold">{title}</ItemTitle>
        {line ? <ItemDescription className="line-clamp-1">{line}</ItemDescription> : null}
      </ItemContent>
      <ItemActions>
        {end ?? <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />}
      </ItemActions>
    </>
  );
}

function LinkRow({
  link,
  ...body
}: {
  link: ReactElement;
  icon: ReactNode;
  title: string;
  line?: string | undefined;
}) {
  return (
    <Item render={link} className={ROW}>
      <RowBody {...body} />
    </Item>
  );
}

function SwitchRow({
  icon,
  title,
  line,
  checked,
  onChange,
}: {
  icon: ReactNode;
  title: string;
  line: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    // The whole row is the switch's label, so any part of it can be tapped.
    <Item render={<label />} className={ROW}>
      <RowBody
        icon={icon}
        title={title}
        line={line}
        end={<Switch checked={checked} onCheckedChange={onChange} aria-label={title} />}
      />
    </Item>
  );
}

/**
 * Your shop (T192): the phone page behind the owner's picture. What the dock has no room for (the menu, My
 * App, Settings), the shop's link and QR, Busy, the order sound and the look, each one tap away.
 */
export function YourShopScreen() {
  const shop = useShop();
  const navigate = useNavigate();
  const share = useShareShop();
  const sound = useToggleSound();
  const installGuide = useInstallGuide();
  const { claims } = useRouteContext({ from: '/shell' });
  const ownerName = useOwnerProfile().data?.name ?? claims.fullName ?? claims.email;
  const items = (useOwnerItems().data ?? []).filter((i) => i.status !== 'archived');
  const hasDraft = (useStorefrontDraft().data?.savedAt ?? null) !== null;
  const shopVocab = vocab(shop.kind);
  const CatalogIcon = CATALOG_ICONS[shopVocab.catalogIcon];
  const lock = usePro((state) => state.lock);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 p-4 md:p-6">
      <h1 className="sr-only">{words.nav.yourShop}</h1>

      <section className="rounded-2xl border border-border bg-card p-3.5">
        <div className="flex items-center gap-3.5">
          <ShopMark shop={shop} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-lg leading-snug font-extrabold">{shop.name}</p>
            <ShopStatusLine slug={shop.slug} className="text-sm font-semibold" />
          </div>
          <BusyMenu slug={shop.slug} showLabel className="px-3 text-sm md:h-11" />
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={<a href={storefrontUrl(shop.slug)} target="_blank" rel="noopener noreferrer" />}
            className="h-11 gap-2 font-bold"
          >
            <ExternalLinkIcon aria-hidden="true" />
            {W.viewShop}
          </Button>
          <Button variant="outline" onClick={() => share()} className="h-11 gap-2 font-bold">
            <QrCodeIcon aria-hidden="true" />
            {W.shareQr}
          </Button>
        </div>
      </section>

      <nav aria-label={words.nav.yourShop} className={CARD}>
        <LinkRow
          link={<Link to="/catalog" preload="intent" />}
          icon={<CatalogIcon />}
          title={shopVocab.catalog}
          line={
            items.length > 0 ? W.items(items.length, items.filter(isItemSoldOut).length) : undefined
          }
        />
        {/* PROTOTYPE of Pro. */}
        {PRO_ON ? (
          <>
            <LinkRow
              link={<Link to="/sales" preload="intent" />}
              icon={<ChartNoAxesColumnIcon />}
              title="Sales"
              line="Best sellers, busy hours, money in"
            />
            <LinkRow
              link={<Link to="/team" preload="intent" />}
              icon={<IdCardIcon />}
              title="Team"
              line="Who is on, activity, cash drawers"
            />
          </>
        ) : null}
        <LinkRow
          link={<Link to="/editor" preload="intent" />}
          icon={<RocketIcon />}
          title={words.nav.editor}
          line={hasDraft ? W.appDraft : W.appLine}
        />
        <LinkRow
          link={<Link to="/settings" preload="intent" />}
          icon={<SettingsIcon />}
          title={words.nav.settings}
          line={W.settingsLine}
        />
      </nav>

      <section className={CARD}>
        <SwitchRow
          icon={<BellIcon />}
          title={W.sound}
          line={W.soundLine}
          checked={sound.on}
          onChange={sound.toggle}
        />
        <div className="flex flex-col gap-1 pb-3.5">
          <Item className={ROW}>
            <RowBody icon={<MoonIcon />} title={W.look} line={W.lookLine} end={<></>} />
          </Item>
          <div className="px-3.5">
            <LookPicker />
          </div>
        </div>
        {installGuide === 'installed' ? null : (
          <LinkRow
            link={<Link to="/settings/app" />}
            icon={<SmartphoneIcon />}
            title={ownerAppWords.menu}
          />
        )}
        <LinkRow
          link={<Link to="/settings/account" />}
          icon={<UserIcon />}
          title={W.account}
          line={W.accountLine}
        />
        {PRO_ON ? (
          <LinkRow
            link={<button type="button" className="w-full text-left" onClick={lock} />}
            icon={<LockIcon />}
            title="Lock for staff"
            line="Each person opens it with their own PIN"
          />
        ) : null}
        {claims.isAdmin ? (
          <LinkRow
            link={<Link to="/admin" />}
            icon={<LayoutDashboardIcon />}
            title={adminWords.area}
          />
        ) : null}
        <LinkRow
          link={
            <button
              type="button"
              className="w-full text-left"
              onClick={() => {
                // Sales still on this phone hold Log out (decision 11A); the dialog says why.
                if (!logoutBlocked()) void navigate({ to: '/logout' });
              }}
            />
          }
          icon={<LogOutIcon />}
          title={words.auth.logout}
          line={ownerName}
        />
      </section>
    </div>
  );
}
