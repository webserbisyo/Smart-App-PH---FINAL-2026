import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, getAppWords } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { Spinner } from '@smartapp/ui/components/spinner';
import { GetAppScreen } from '@/features/install/components/get-app-screen';

interface GetAppPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
}

export async function generateMetadata({ params }: GetAppPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  return {
    title: getAppWords.metaTitle(shop.storefront.info.name),
    description: getAppWords.metaDescription(shop.storefront.info.name),
    robots: { index: false, follow: false },
  };
}

async function GetAppContent({ params }: GetAppPageProps) {
  const { shop: slug } = await params;
  if (!(await getShop(slug))) notFound();
  // The steps depend on this phone and its browser, so they render in the browser (T141).
  return <GetAppScreen />;
}

export default function GetAppPage(props: GetAppPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <GetAppContent {...props} />
    </Suspense>
  );
}
