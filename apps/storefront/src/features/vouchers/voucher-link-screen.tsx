'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { TicketPercentIcon } from 'lucide-react';
import { voucherWords } from '@smartapp/core';
import { getDeviceStorage } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { useShop } from '../shell/components/shop-context';

const W = voucherWords;
const BLANK = {
  name: '',
  phone: '',
  email: '',
  rememberMe: true,
  paymentMethod: null,
  note: '',
  scheduledAt: null,
  useReward: false,
};

/** Keeps the code for checkout, however the customer goes on from here. */
export function VoucherLinkScreen({ code }: { code: string }) {
  const { slug, shop } = useShop();
  useEffect(() => {
    const drafts = getDeviceStorage().checkoutDraft;
    const draft = drafts.read(slug).value;
    drafts.write(slug, {
      ...(draft ?? BLANK),
      useReward: false,
      prizeId: null,
      voucherCode: code,
    });
  }, [slug, code]);
  return (
    <section
      aria-labelledby="voucher-title"
      className="mx-auto flex w-full max-w-md flex-col items-center gap-6 px-2 py-10 text-center"
    >
      <span
        aria-hidden="true"
        className="motion-safe:animate-in motion-safe:zoom-in-75 flex size-20 items-center justify-center rounded-full bg-member text-member-foreground"
      >
        <TicketPercentIcon className="size-10" />
      </span>
      <div className="flex flex-col gap-2">
        <h1 id="voucher-title" className="text-2xl font-extrabold">
          {W.linkTitle}
        </h1>
        <p className="text-balance text-muted-foreground">
          {W.linkLine(shop.storefront.info.name)}
        </p>
      </div>
      <p className="w-full rounded-2xl border-2 border-dashed border-member bg-member-soft px-4 py-6 text-3xl font-extrabold tracking-widest text-member-soft-foreground">
        {code}
      </p>
      <Button
        nativeButton={false}
        render={<Link href={`/${slug}/menu`} />}
        size="lg"
        className="h-12 w-full rounded-full text-base font-bold"
      >
        {W.linkMenu}
      </Button>
    </section>
  );
}
