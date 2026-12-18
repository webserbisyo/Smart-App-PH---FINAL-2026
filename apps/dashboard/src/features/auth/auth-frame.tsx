import * as React from 'react';
import { words } from '@smartapp/core';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { BrandLockup } from '@smartapp/ui/compositions/brand-lockup';
import { useMediaQuery } from '@/app/use-media-query';

/** Laptops and up get the stage beside the form. */
export function useWide(): boolean {
  return useMediaQuery('(min-width: 1024px)');
}

/**
 * The right half on laptops, shared by Log in and Sign up: the side-nav grey, pinned to the window while the
 * form beside it scrolls, so the phone is never cut off.
 */
export function AuthAside({ children }: { children: React.ReactNode }) {
  return (
    <aside className="sticky top-0 flex h-dvh min-w-0 flex-col items-center justify-center self-start overflow-hidden bg-sidebar px-8 py-6">
      <div className="flex w-full max-w-xl flex-col items-center">{children}</div>
    </aside>
  );
}

/** What shows while the stage loads: the gradient panel's place. */
export function StageSkeleton() {
  return <Skeleton className="h-136.5 w-full max-w-xl rounded-3xl" />;
}

/**
 * Log in and Forgot password frame (T108, T184). One calm column on every screen: the logo gradient as a
 * thin top band, the logo (mark above the name, centred), then the card. The phone tour moved to the public
 * landing page and stays on Sign up (T184), so returning owners load only the form.
 */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-col bg-background pt-safe">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 brand-gradient" />
      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-4 md:p-8">
        <BrandLockup name={words.appName} size="lg" stacked />
        <div className="w-full max-w-sm md:max-w-md">{children}</div>
      </div>
    </main>
  );
}
