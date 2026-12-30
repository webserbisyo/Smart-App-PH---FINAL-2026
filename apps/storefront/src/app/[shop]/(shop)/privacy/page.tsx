import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, privacyWords } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PrivacyNotice } from '@/features/legal/components/privacy-notice';

interface PrivacyPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
}

export async function generateMetadata({ params }: PrivacyPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  const name = shop.storefront.info.name;
  return {
    title: privacyWords.metaTitle(name),
    description: privacyWords.intro(name),
    // The same notice in every shop: kept out of search so it never crowds out the shop's real pages (T213).
    robots: { index: false, follow: true },
  };
}

// Static per shop (T14): the same notice for everyone, cached with the shop.
async function CachedPrivacy({ slug }: { slug: string }) {
  'use cache';
  const shop = await getShop(slug);
  if (!shop) notFound();
  return <PrivacyNotice storefront={shop.storefront} />;
}

async function PrivacyContent({ params }: PrivacyPageProps) {
  const { shop: slug } = await params;
  return <CachedPrivacy slug={slug} />;
}

export default function PrivacyPage(props: PrivacyPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6" aria-hidden="true">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <PrivacyContent {...props} />
    </Suspense>
  );
}
