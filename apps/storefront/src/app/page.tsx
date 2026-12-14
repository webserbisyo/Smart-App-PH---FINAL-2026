import { StoreIcon } from 'lucide-react';
import { SAMPLES_PATH, samplesWords, words } from '@smartapp/core';
import {
  PLATFORM_PRIVACY_PATH,
  PLATFORM_TERMS_PATH,
  legalWords,
} from '@smartapp/core/legal-words.js';
import { PLANS_PATH, planWords } from '@smartapp/core/plan-words.js';
import { Button } from '@smartapp/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@smartapp/ui/components/card';

const DASHBOARD_URL = 'https://app.webserbisyo.com';

// The platform root: what Smart App PH is, and one link for shop owners. Static.
export default function PlatformPage() {
  const w = words.storefrontShell.platform;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col gap-3">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <StoreIcon aria-hidden="true" />
        </span>
        <h1 className="text-3xl font-bold tracking-tight">{w.title}</h1>
        <p className="text-base text-muted-foreground">{w.intro}</p>
        <p className="text-base text-muted-foreground">{w.shopHint}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{w.ownerTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" nativeButton={false} render={<a href={DASHBOARD_URL} />}>
              {w.ownerLink}
            </Button>
            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              render={<a href={SAMPLES_PATH} />}
            >
              {samplesWords.platformLink}
            </Button>
            <Button size="lg" variant="ghost" nativeButton={false} render={<a href={PLANS_PATH} />}>
              {planWords.seePlan}
            </Button>
          </div>
        </CardContent>
      </Card>
      <nav
        aria-label={legalWords.brand}
        className="flex flex-wrap gap-x-4 text-sm text-muted-foreground"
      >
        <a
          href={PLATFORM_TERMS_PATH}
          className="inline-flex min-h-11 items-center underline-offset-2 hover:text-foreground hover:underline"
        >
          {legalWords.otherTerms}
        </a>
        <a
          href={PLATFORM_PRIVACY_PATH}
          className="inline-flex min-h-11 items-center underline-offset-2 hover:text-foreground hover:underline"
        >
          {legalWords.otherPrivacy}
        </a>
      </nav>
    </main>
  );
}
