import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_SHOP_SLUGS, words } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { Spinner } from '@smartapp/ui/components/spinner';
import { LoginFlow } from '@/features/rewards/components/login-flow';

interface LoginPageProps {
  params: Promise<{ shop: string }>;
}

export function generateStaticParams() {
  return DEMO_SHOP_SLUGS.map((shop) => ({ shop }));
}

export async function generateMetadata({ params }: LoginPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  return {
    title: words.login.metaTitle(shop.storefront.info.name),
    description: words.login.metaDescription(shop.storefront.info.name),
    robots: { index: false, follow: false },
  };
}

async function LoginPageContent({ params }: LoginPageProps) {
  const { shop: slug } = await params;
  if (!(await getShop(slug))) notFound();
  // Member data lives in the customer's session on this phone, so the screen renders in the browser.
  return <LoginFlow />;
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <LoginPageContent {...props} />
    </Suspense>
  );
}
