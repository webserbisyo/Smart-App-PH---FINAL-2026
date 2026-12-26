import Link from 'next/link';
import { words } from '@smartapp/core';
import { cn } from '@smartapp/ui/lib/utils';

/** "Already a member? Log in" under every Join button (T144): a returning member's way back in. */
export function LoginLink({
  slug,
  className,
  text = words.login.haveCard,
  toCheckout = false,
}: {
  slug: string;
  className?: string;
  text?: string;
  /** Comes back to checkout once logged in (T215). */
  toCheckout?: boolean;
}) {
  return (
    <p className={cn('flex items-center justify-center gap-1 text-sm', className)}>
      <span>{text}</span>
      <Link
        href={`/${slug}/login${toCheckout ? '?next=checkout' : ''}`}
        className="inline-flex min-h-11 shrink-0 items-center px-1 font-semibold whitespace-nowrap underline underline-offset-4"
      >
        {words.login.link}
      </Link>
    </p>
  );
}
