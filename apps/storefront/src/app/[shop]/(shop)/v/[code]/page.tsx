import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VoucherCodeSchema, voucherWords } from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import { Spinner } from '@smartapp/ui/components/spinner';
import { VoucherLinkScreen } from '@/features/vouchers/voucher-link-screen';

interface VoucherPageProps {
  params: Promise<{ shop: string; code: string }>;
}

export async function generateMetadata({ params }: VoucherPageProps): Promise<Metadata> {
  const { shop: slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return {};
  return {
    title: voucherWords.linkMeta(shop.storefront.info.name),
    robots: { index: false, follow: false },
  };
}

/** A voucher's shared link or QR (T241). Checkout says if the code still works, so this page tells nobody which codes exist. */
async function VoucherContent({ params }: VoucherPageProps) {
  const { shop: slug, code } = await params;
  const clean = VoucherCodeSchema.safeParse(code);
  if (!clean.success || !(await getShop(slug))) notFound();
  return <VoucherLinkScreen code={clean.data} />;
}

export default function VoucherPage(props: VoucherPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <VoucherContent {...props} />
    </Suspense>
  );
}
