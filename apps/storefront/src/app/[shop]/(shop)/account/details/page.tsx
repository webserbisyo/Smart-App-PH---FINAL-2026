import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, myDetailsWords } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { Spinner } from '@smartapp/ui/components/spinner';
import { MyDetailsScreen } from '@/features/rewards/components/my-details-screen';

interface DetailsPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
}

export async function generateMetadata({ params }: DetailsPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  return {
    title: myDetailsWords.metaTitle(shop.storefront.info.name),
    robots: { index: false, follow: false },
  };
}

async function DetailsPageContent({ params }: DetailsPageProps) {
  const { shop: slug } = await params;
  if (!(await getShop(slug))) notFound();
  // Member data lives in the customer's session on this phone, so the screen renders in the browser.
  return <MyDetailsScreen />;
}

export default function DetailsPage(props: DetailsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <DetailsPageContent {...props} />
    </Suspense>
  );
}
