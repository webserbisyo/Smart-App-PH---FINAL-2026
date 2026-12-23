import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, vocab } from '@smartapp/core';
import { seoWords, shopJsonLd } from '@smartapp/core/seo.js';
import { getShop } from '@/server/shop-read';
import { AspectRatio } from '@smartapp/ui/components/aspect-ratio';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { HomeSections } from '@/features/home/components/home-sections';
import { JsonLd } from '@/features/seo/json-ld';
import { shopShareMeta } from '@/features/seo/shop-meta';
import { LIVE_SITE_URL, shopUrl } from '@/features/seo/site';

interface ShopPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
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
          url: shopUrl(slug, '/'),
          catalogUrl: shopUrl(slug, '/menu'),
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

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <AspectRatio ratio={21 / 9} className="w-full overflow-hidden rounded-2xl">
        <Skeleton className="size-full" />
      </AspectRatio>
      <Skeleton className="h-60 w-full rounded-2xl" />
      <Skeleton className="h-12 w-full rounded-full" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="size-14 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="flex gap-3 overflow-hidden">
        <Skeleton className="h-56 w-48 shrink-0 rounded-xl" />
        <Skeleton className="h-56 w-48 shrink-0 rounded-xl" />
      </div>
    </div>
  );
}

async function ShopHomeContent({ params }: ShopPageProps) {
  const { shop: slug } = await params;
  return <CachedShopHome slug={slug} />;
}

export default function ShopHomePage(props: ShopPageProps) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <ShopHomeContent {...props} />
    </Suspense>
  );
}
