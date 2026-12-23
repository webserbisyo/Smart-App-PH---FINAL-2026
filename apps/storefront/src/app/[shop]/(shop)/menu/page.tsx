import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, vocab, words } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { MenuContent } from '@/features/menu/components/menu-content';
import { MenuSkeleton } from '@/features/menu/components/menu-skeleton';
import { shopShareMeta } from '@/features/seo/shop-meta';

interface MenuPageProps {
  params: Promise<{ shop: string }>;
}

const menuTitle = (catalog: string, shop: string) => `${catalog} · ${shop}`;

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
}

export async function generateMetadata({ params }: MenuPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  const kind = vocab(shop.storefront.info.kind);
  const title = menuTitle(kind.catalog, shop.storefront.info.name);
  const description = words.storefrontShell.menu.metaDescription(
    kind.catalog,
    shop.storefront.info.name,
  );
  return {
    title,
    description,
    ...shopShareMeta(slug, shop, { title, description, path: '/menu' }),
  };
}

async function CachedMenu({ slug }: { slug: string }) {
  'use cache';
  const shop = await getShop(slug);
  if (!shop) notFound();

  const kind = vocab(shop.storefront.info.kind);
  return <MenuContent catalog={shop.catalog} catalogTitle={kind.catalog} />;
}

async function MenuPageContent({ params }: MenuPageProps) {
  const { shop: slug } = await params;
  return <CachedMenu slug={slug} />;
}

export default function MenuPage(props: MenuPageProps) {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <MenuPageContent {...props} />
    </Suspense>
  );
}
