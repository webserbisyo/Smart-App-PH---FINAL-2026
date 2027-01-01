import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { vocab } from '@smartapp/core';
import { seoWords, shopJsonLd } from '@smartapp/core/seo.js';
import { builtAheadShops, getShop } from '@/server/shop-read';
import { HomeSections } from '@/features/home/components/home-sections';
import { JsonLd } from '@/features/seo/json-ld';
import { shopShareMeta } from '@/features/seo/shop-meta';
import { PageSkeleton } from '@/features/shell/components/frame-skeleton';
import { LIVE_SITE_URL, shopUrl } from '@/features/seo/site';

interface ShopPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return builtAheadShops();
}

// Search and link previews (T213): "Kanto Smash · Order online", a description from the tagline, the
// canonical link to the shop's own address.
export async function generateMetadata({ params }: ShopPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  const { name, tagline, kind } = shop.storefront.info;
  const title = seoWords.shopTitle(name);
  const description = seoWords.shopDescription(name, tagline, vocab(kind).catalog);
  return {
    title,
    description,
    ...shopShareMeta(slug, shop, { title, description, path: '/' }),
  };
}

// Home: the sections live in HomeSections, shared with the Editor's preview (decision T72).
async function CachedShopHome({ slug }: { slug: string }) {
  'use cache';
  const shop = await getShop(slug);
  if (!shop) notFound();

  // When this page was made. Client parts (chips, info card, the announcement's last day) follow the
  // live clock via useNow().
  const referenceTime = new Date();
  return (
    <>
      {/* The page's one heading for search and screen readers (T213); the top bar shows the name. */}
      <h1 className="sr-only">{shop.storefront.info.name}</h1>
      <JsonLd
        data={shopJsonLd({
          storefront: shop.storefront,
          catalog: shop.catalog,
          url: shopUrl(shop.storefront.movedTo ?? slug, '/'),
          catalogUrl: shopUrl(shop.storefront.movedTo ?? slug, '/menu'),
          origin: LIVE_SITE_URL,
        })}
      />
      <HomeSections
        storefront={shop.storefront}
        catalog={shop.catalog}
        referenceTime={referenceTime}
      />
    </>
  );
}

async function ShopHomeContent({ params }: ShopPageProps) {
  const { shop: slug } = await params;
  return <CachedShopHome slug={slug} />;
}

export default function ShopHomePage(props: ShopPageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ShopHomeContent {...props} />
    </Suspense>
  );
}
