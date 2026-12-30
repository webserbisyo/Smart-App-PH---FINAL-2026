'use client';

import Link from 'next/link';
import { formatPeso, imageSources, voucherWords } from '@smartapp/core';
import { useMyVouchers } from '@smartapp/data';
import { VoucherTicket } from '@smartapp/ui/compositions/voucher-ticket';

const W = voucherWords;

/** Rewards: the vouchers this member can use now (T241). Tap one and it waits at checkout. */
export function MyVouchers({ slug }: { slug: string }) {
  const list = useMyVouchers(slug, { enabled: true }).data ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="vouchers-title" className="flex flex-col gap-3">
      <h2 id="vouchers-title" className="text-lg font-bold">
        {W.rewardsTitle}
      </h2>
      <ul className="flex flex-col gap-3">
        {list.map((v) => (
          <li key={v.id}>
            <Link
              href={`/${slug}/v/${v.code}`}
              className="block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <VoucherTicket
                kind={v.gives.kind}
                gives={v.title}
                photo={v.photo ? imageSources(v.photo) : null}
                code={v.code}
                rule={v.minOrder > 0 ? W.from(formatPeso(v.minOrder)) : W.anyOrder}
                ends={v.lastDay ? W.until(v.lastDay) : W.noEnd}
                action={<span className="text-primary-text pt-1 text-sm font-bold">{W.useIt}</span>}
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
