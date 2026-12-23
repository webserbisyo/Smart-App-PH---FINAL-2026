'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import dynamic from 'next/dynamic';
import {
  applyContent,
  applyLive,
  BANNER_TEXT_MAX,
  EditorSectionEnum,
  editorPreviewWords,
  imageSources,
  srcsetUrls,
  vocab,
  type Banner,
  type BannerTextField,
  type EditorLive,
  type EditorSection,
  PreviewPageEnum,
  type PreviewPage,
  type PublicShop,
  type StorefrontContent,
  type WithExamples,
} from '@smartapp/core';
import { StorefrontDataProvider } from '@smartapp/data';
import { shopAdapters } from '@/features/shell/shop-adapters';
import { useFavourites, useNow } from '@smartapp/data';
import type { DataSource } from '@smartapp/data/env';
import { withExamples } from '@smartapp/core/demo/examples.js';
import { AppToaster } from '@smartapp/ui/compositions/app-toaster';
import { ShopTheme } from '@smartapp/ui/compositions/shop-theme';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { SparklesIcon } from 'lucide-react';
import type { ExamplePart } from '@smartapp/core/demo/examples.js';
import type { BannerTextSlots } from '../../home/components/home-banners';
import { HomeSections } from '../../home/components/home-sections';
import { SplashScreen } from '../../install/components/app-splash';
import { ShopProvider, useShop, type PartWrap } from '../../shell/components/shop-context';
import { ShopShell } from '../../shell/components/shop-shell';
import { editorChannel, readEditorMessage, tellEditor } from '../preview-messages';
import { InlineText } from './inline-text';
import { PreviewPart } from './preview-part';

const W = editorPreviewWords;

// The other pages load only when the owner opens them, so the preview's first JavaScript stays Home's.
function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}
const MenuContent = dynamic(
  () => import('../../menu/components/menu-content').then((m) => m.MenuContent),
  { ssr: false, loading: PageSkeleton },
);
const RewardsScreen = dynamic(
  () => import('../../rewards/components/rewards-screen').then((m) => m.RewardsScreen),
  { ssr: false, loading: PageSkeleton },
);
const AccountScreen = dynamic(
  () => import('../../rewards/components/account-screen').then((m) => m.AccountScreen),
  { ssr: false, loading: PageSkeleton },
);

// The top bar is part of the shop frame, not a Home section, so its outline is set on the element itself.
const BRAND_OUTLINE = ['outline-3', '-outline-offset-3', 'outline-info'] as const;

// Under this height the Editor's phone sheet is open, and the part being edited needs all the room.
const BARE_BELOW = '(max-height: 30rem)';

// Which parts of the page an example fills.
const EXAMPLE_SECTIONS: Readonly<Record<ExamplePart, readonly EditorSection[]>> = {
  banners: ['banners'],
  announcement: ['announcement'],
  catalog: ['categories', 'bestSellers'],
  stampCard: ['rewards'],
};

function sectionOf(target: Element): EditorSection | null {
  const part = target.closest('[data-editor-section]');
  const parsed = EditorSectionEnum.safeParse(part?.getAttribute('data-editor-section'));
  return parsed.success ? parsed.data : null;
}

// A link in the page (the dock, the top bar, a banner's button) opens that page in the preview.
function pageOfLink(target: Element, slug: string): PreviewPage | null {
  const href = target.closest('a[href]')?.getAttribute('href');
  if (!href) return null;
  const path = new URL(href, window.location.origin).pathname;
  const base = `/${slug}`;
  if (path === base) return 'home';
  if (path.startsWith(`${base}/menu`)) return 'menu';
  if (path.startsWith(`${base}/rewards`)) return 'rewards';
  if (path.startsWith(`${base}/account`) || path.startsWith(`${base}/join`)) return 'account';
  return null;
}

type Tap = { kind: 'section'; section: EditorSection } | { kind: 'page'; page: PreviewPage };

/**
 * What a tap in the preview does: a way into another page opens it (See all shop info); on Home a part picks
 * that part; a link opens its page; the account button opens Account; the rest of the top bar (logo and name)
 * picks the shop's logo and name.
 */
function tapOf(target: EventTarget | null, page: PreviewPage, slug: string): Tap | null {
  if (!(target instanceof Element)) return null;
  const opens = PreviewPageEnum.safeParse(
    target.closest('[data-preview-page]')?.getAttribute('data-preview-page'),
  );
  if (opens.success) return { kind: 'page', page: opens.data };
  const section = page === 'home' || page === 'about' ? sectionOf(target) : null;
  if (section) return { kind: 'section', section };
  const linked = pageOfLink(target, slug);
  if (linked) return { kind: 'page', page: linked };
  const header = target.closest('header');
  if (header && target.closest('[aria-haspopup="menu"]')) return { kind: 'page', page: 'account' };
  return header ? { kind: 'section', section: 'brand' } : null;
}

// The splash draws the logo's biggest picture.
function logoUrl(ref: string | null): string | null {
  const sources = imageSources(ref);
  return sources ? (srcsetUrls(sources.webp).at(-1) ?? null) : null;
}

/**
 * The opening screen while the owner works on it (T94): it holds, replaying the logo's motion whenever a
 * choice changes; "Watch it open" plays it into the page, as customers see it on a fast phone.
 */
function OpeningPreview({ shop, run }: { shop: PublicShop; run: number }) {
  const { info, look } = shop.storefront;
  const icon = logoUrl(info.logo);
  const key = JSON.stringify([
    look.opening,
    look.brandColor,
    look.surface,
    look.pageColor,
    info,
    icon,
  ]);
  // The look and run last held; a change holds again, a new run plays into the page.
  const [held, setHeld] = useState({ key, run });
  if (held.key !== key) setHeld({ key, run });
  const play: 'hold' | 'open' = held.key === key && held.run !== run ? 'open' : 'hold';
  return (
    <SplashScreen
      key={`${key}:${play === 'open' ? run : 'hold'}`}
      name={info.name}
      tagline={info.tagline}
      icon={icon}
      look={look}
      className="splash-preview"
      play={play}
    />
  );
}

function subscribeShort(onChange: () => void) {
  const media = window.matchMedia(BARE_BELOW);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function HomeWithParts({
  shop,
  wrap,
  show,
  bannerText,
  exampleFavourites,
}: {
  shop: PublicShop;
  wrap: PartWrap;
  exampleFavourites: boolean;
  show: { index: number; at: number } | undefined;
  bannerText: BannerTextSlots | undefined;
}) {
  const now = useNow();
  return (
    <HomeSections
      storefront={shop.storefront}
      catalog={shop.catalog}
      referenceTime={now ?? new Date(0)}
      wrap={wrap}
      show={show}
      bannerText={bannerText}
      exampleFavourites={exampleFavourites}
    />
  );
}

// The About page is Home with the Shop info sheet open; closing the sheet goes back to Home.
function InfoSheetSync({ open, onClosed }: { open: boolean; onClosed: () => void }) {
  const { infoOpen, setInfoOpen } = useShop();
  const wasOpen = useRef(infoOpen);
  useEffect(() => {
    setInfoOpen(open);
  }, [open, setInfoOpen]);
  useEffect(() => {
    if (wasOpen.current && !infoOpen && open) onClosed();
    wasOpen.current = infoOpen;
  }, [infoOpen, open, onClosed]);
  return null;
}

function PreviewPageBody({
  page,
  shop,
  home,
}: {
  page: PreviewPage;
  shop: PublicShop;
  home: ReactNode;
}) {
  switch (page) {
    case 'menu':
      return (
        <MenuContent
          catalog={shop.catalog}
          catalogTitle={vocab(shop.storefront.info.kind).catalog}
        />
      );
    case 'rewards':
      return <RewardsScreen />;
    case 'account':
      return <AccountScreen />;
    default:
      return home;
  }
}

/**
 * The storefront's Editor preview (decision T72): the real Home and shop frame, drawn from the draft the
 * Editor sends. It never takes orders: a tap picks a part for the Editor or opens another page (Menu,
 * Rewards, Account, Shop info; T78), and banner words can be typed straight onto Home.
 */
export function PreviewApp({
  initialShop,
  dashboardOrigin,
  source,
}: {
  initialShop: PublicShop;
  dashboardOrigin: string;
  source: DataSource;
}) {
  const [content, setContent] = useState<StorefrontContent | null>(null);
  // What the owner has in a part that goes live on its own Save (T208).
  const [live, setLive] = useState<EditorLive>({});
  const [selected, setSelected] = useState<EditorSection | null>(null);
  const [hovered, setHovered] = useState<EditorSection | null>(null);
  const [show, setShow] = useState<{ index: number; at: number } | undefined>(undefined);
  const [page, setPage] = useState<PreviewPage>('home');
  // Goes up each time the owner taps Watch it open (T94).
  const [openingRun, setOpeningRun] = useState(0);
  const scrollTo = useRef<EditorSection | null>(null);
  // Goes up on every select from the Editor, so the same part scrolls into view again (the frame resized).
  const [scrollTick, setScrollTick] = useState(0);
  // Example content in the empty parts (T166): on unless the Editor says off. Imported here and nowhere
  // else, so only this page (opened inside the Editor, never by customers) carries the two sample shops.
  // A lazy import() regrouped every shop page's first JavaScript past the 300 KB budget (T31).
  const [examplesOn, setExamplesOn] = useState(true);

  const drafted = useMemo<PublicShop>(
    () =>
      applyLive(
        content
          ? { ...initialShop, storefront: applyContent(initialShop.storefront, content) }
          : initialShop,
        live,
      ),
    [content, initialShop, live],
  );
  const filled = useMemo<WithExamples>(
    () => (examplesOn ? withExamples(drafted) : { shop: drafted, parts: [] }),
    [drafted, examplesOn],
  );
  const shop = filled.shop;
  const look = shop.storefront.look;

  // Messages from the Editor; then say we are ready, so it sends the draft.
  useEffect(() => {
    const parent = window.parent === window ? null : window.parent;
    const onMessage = (event: MessageEvent) => {
      const message = readEditorMessage(event, dashboardOrigin, parent);
      if (!message) return;
      switch (message.type) {
        case 'draft':
          setContent(message.content);
          break;
        case 'select':
          scrollTo.current = message.section;
          setSelected(message.section);
          setScrollTick((n) => n + 1);
          break;
        case 'hover':
          setHovered(message.section);
          break;
        case 'banner':
          setShow({ index: message.index, at: Date.now() });
          break;
        case 'page':
          setPage(message.page);
          window.scrollTo({ top: 0 });
          break;
        case 'opening':
          setOpeningRun(message.run);
          break;
        case 'live':
          setLive(message.live);
          break;
        case 'examples':
          setExamplesOn(message.on);
          break;
      }
    };
    window.addEventListener('message', onMessage);
    tellEditor({ channel: editorChannel, type: 'ready' }, dashboardOrigin);
    return () => window.removeEventListener('message', onMessage);
  }, [dashboardOrigin]);

  const slug = initialShop.storefront.slug;
  const openPage = useCallback(
    (next: PreviewPage) => {
      setPage(next);
      window.scrollTo({ top: 0 });
      tellEditor({ channel: editorChannel, type: 'page', page: next }, dashboardOrigin);
    },
    [dashboardOrigin],
  );
  const backHome = useCallback(() => openPage('home'), [openPage]);

  // A tap picks a part or opens a page instead of following a link, a sheet or the basket. Inside the Shop
  // info sheet buttons still work (Close, Copy), but links never leave the preview.
  useEffect(() => {
    const pick = (section: EditorSection) => {
      setSelected(section);
      tellEditor({ channel: editorChannel, type: 'select', section }, dashboardOrigin);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[role="dialog"]')) {
        if (target.closest('a[href]')) event.preventDefault();
        const part = sectionOf(target);
        if (part) pick(part);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const tap = tapOf(target, page, slug);
      if (!tap) return;
      if (tap.kind === 'page') {
        openPage(tap.page);
        return;
      }
      pick(tap.section);
    };
    // Menus open on press, before the click: the account menu never opens here, its tap opens Account.
    const onPress = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('header [aria-haspopup="menu"]')) {
        event.stopPropagation();
      }
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('mousedown', onPress, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('mousedown', onPress, true);
    };
  }, [dashboardOrigin, page, slug, openPage]);

  // While the owner works on banners, each banner's words can be typed straight onto the page.
  const bannerText = useMemo<BannerTextSlots | undefined>(() => {
    if (selected !== 'banners') return undefined;
    const send = (index: number, field: BannerTextField, value: string) =>
      tellEditor({ channel: editorChannel, type: 'text', index, field, value }, dashboardOrigin);
    return (index: number, banner: Banner) => ({
      title: (
        <InlineText
          value={banner.title ?? ''}
          placeholder={W.bannerTitle}
          label={W.bannerTitleAria(index + 1)}
          max={BANNER_TEXT_MAX.title}
          onText={(value) => send(index, 'title', value)}
        />
      ),
      description: (
        <InlineText
          value={banner.description ?? ''}
          placeholder={W.bannerDescription}
          label={W.bannerDescriptionAria(index + 1)}
          max={BANNER_TEXT_MAX.description}
          onText={(value) => send(index, 'description', value)}
        />
      ),
    });
  }, [selected, dashboardOrigin]);

  // The top bar's outline, and the part the Editor picked scrolled into view.
  useEffect(() => {
    const header = document.querySelector('header');
    if (header) {
      for (const name of BRAND_OUTLINE) header.classList.toggle(name, selected === 'brand');
    }
    const target = scrollTo.current;
    if (!target || (page !== 'home' && page !== 'about')) return;
    // The Shop info sheet loads when it first opens, so its parts can come a moment later.
    let tries = 0;
    let timer: number | undefined;
    const look = () => {
      const part = document.querySelector(`[data-editor-section="${target}"]`);
      if (part) {
        scrollTo.current = null;
        // A part taller than what shows starts at its top, not in its middle.
        const tall = part.getBoundingClientRect().height > window.innerHeight * 0.8;
        part.scrollIntoView({
          block: tall ? 'start' : 'center',
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
        return;
      }
      tries += 1;
      if (tries < 15) timer = window.setTimeout(look, 100);
    };
    look();
    return () => window.clearTimeout(timer);
  }, [selected, scrollTick, page]);

  const examples = useMemo(
    () => new Set<EditorSection>(filled.parts.flatMap((part) => EXAMPLE_SECTIONS[part])),
    [filled.parts],
  );
  const hearts = useFavourites(slug);
  const exampleFavourites = examplesOn && hearts.ids.length === 0;
  // The owner's own cover can be dragged while it is being edited (T206); a banner standing in for it can't.
  const coverY = look.cover?.y ?? null;
  const sendCover = useCallback(
    (y: number) => tellEditor({ channel: editorChannel, type: 'cover', y }, dashboardOrigin),
    [dashboardOrigin],
  );
  const wrap = useCallback<PartWrap>(
    (section, node) => (
      <PreviewPart
        section={section}
        selected={selected === section}
        hovered={hovered === section}
        example={examples.has(section) || (section === 'favourites' && exampleFavourites)}
        cover={section === 'cover' && selected === 'cover' ? coverY : null}
        onCover={sendCover}
      >
        {node}
      </PreviewPart>
    ),
    [selected, hovered, examples, exampleFavourites, coverY, sendCover],
  );
  const short = useSyncExternalStore(
    subscribeShort,
    () => window.matchMedia(BARE_BELOW).matches,
    () => false,
  );

  return (
    <ShopTheme
      brandColor={look.brandColor}
      surface={look.surface}
      pageColor={look.pageColor}
      cardColor={look.cardColor}
      fontPair={look.fontPair}
      withPortals
    >
      <StorefrontDataProvider
        slug={shop.storefront.slug}
        source={source}
        adapters={shopAdapters}
        initialShop={shop}
      >
        <AppToaster>
          <ShopProvider
            initialShop={shop}
            preview
            previewPage={page}
            previewBare={short && selected !== 'brand'}
            wrapPart={wrap}
          >
            <InfoSheetSync open={page === 'about'} onClosed={backHome} />
            {selected === 'opening' ? <OpeningPreview shop={shop} run={openingRun} /> : null}
            <ShopShell>
              <PreviewPageBody
                page={page}
                shop={shop}
                home={
                  <HomeWithParts
                    shop={shop}
                    wrap={wrap}
                    exampleFavourites={exampleFavourites}
                    show={show}
                    bannerText={bannerText}
                  />
                }
              />
            </ShopShell>
            {page === 'menu' && filled.parts.includes('catalog') ? (
              <p
                role="note"
                className="pointer-events-none fixed inset-x-4 bottom-28 z-40 mx-auto flex max-w-sm items-center justify-center gap-1.5 rounded-full bg-foreground/85 px-3 py-1.5 text-center text-xs font-medium text-background shadow-md"
              >
                <SparklesIcon className="size-3.5 shrink-0" aria-hidden="true" />
                {W.exampleItems}
              </p>
            ) : null}
          </ShopProvider>
        </AppToaster>
      </StorefrontDataProvider>
    </ShopTheme>
  );
}
