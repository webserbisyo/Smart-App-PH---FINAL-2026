import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { HouseIcon, RefreshCwIcon } from 'lucide-react';
import { pageErrorWords } from '@smartapp/core';
import { Button, buttonVariants } from '@smartapp/ui/components/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@smartapp/ui/components/empty';
import { Spinner } from '@smartapp/ui/components/spinner';
import { isMissingFileError, reloadByItself, serverAnswers } from './new-version.js';
import { offlineShellSaved } from './offline-shell.js';

// How often a page that couldn't download asks again whether the internet is back.
const ASK_MS = 5000;

/**
 * Every dashboard page's error screen (the router's defaultErrorComponent), in place of the router's own
 * "Something went wrong! Show Error". It sits inside the shell, so the side nav and dock stay. A part that
 * couldn't download (an older deploy, or the internet dropped) reloads the page by itself as soon as the server
 * answers (T237); anything else shows what to do: Try again, or Home. Never shows the error's text or code.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const missingFile = isMissingFileError(error);
  // 'opening' while it asks the server the first time, or reloads; then Try again, still asking behind it.
  const [phase, setPhase] = useState<'opening' | 'failed'>(() =>
    missingFile && navigator.onLine ? 'opening' : 'failed',
  );

  useEffect(() => {
    if (phase === 'failed') console.error(error);
  }, [error, phase]);

  useEffect(() => {
    if (!missingFile) return;
    let stopped = false;
    let asking = false;
    const ask = async () => {
      if (asking || stopped || document.visibilityState !== 'visible') return;
      asking = true;
      const ok = await serverAnswers();
      asking = false;
      if (stopped) return;
      if (!ok) {
        setPhase('failed');
        return;
      }
      // The server answers. After several reloads that didn't help, only the button reloads again.
      stopped = true;
      setPhase(reloadByItself() ? 'opening' : 'failed');
    };
    const onBack = () => void ask();
    onBack();
    const timer = window.setInterval(onBack, ASK_MS);
    window.addEventListener('online', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('online', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [missingFile]);

  // The tap: reload when the server answers, or when this phone keeps the app's files. With neither, a reload
  // would only lose the page.
  const openAgain = useCallback(async () => {
    setPhase('opening');
    if ((await serverAnswers()) || (await offlineShellSaved().catch(() => false))) {
      window.location.reload();
      return;
    }
    setPhase('failed');
  }, []);

  if (phase === 'opening') {
    return (
      <Empty className="flex-1 py-12 md:py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Spinner className="size-6" aria-label={pageErrorWords.opening} />
          </EmptyMedia>
          <EmptyDescription>{pageErrorWords.opening}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const tryAgain = () => {
    // A part that failed to download stays failed until the page loads again.
    if (missingFile) {
      void openAgain();
      return;
    }
    reset();
    void router.invalidate();
  };

  return (
    <Empty className="flex-1 py-12 md:py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-destructive/10 text-destructive">
          <RefreshCwIcon />
        </EmptyMedia>
        <EmptyTitle>{pageErrorWords.title}</EmptyTitle>
        <EmptyDescription>
          {missingFile ? pageErrorWords.offlineBody : pageErrorWords.body}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">
        <Button className="h-11 gap-1.5 md:h-9" onClick={tryAgain}>
          <RefreshCwIcon className="size-4" aria-hidden="true" />
          {pageErrorWords.tryAgain}
        </Button>
        <Link
          to="/"
          className={buttonVariants({ variant: 'outline', className: 'h-11 gap-1.5 md:h-9' })}
        >
          <HouseIcon className="size-4" aria-hidden="true" />
          {pageErrorWords.goHome}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
