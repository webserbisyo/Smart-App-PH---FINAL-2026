import { settingsWords, words, type HoursSettings } from '@smartapp/core';
import { Card } from '@smartapp/ui/components/card';
import { HoursList } from '@smartapp/ui/compositions/hours-list';
import { OpenStateChip } from '@smartapp/ui/compositions/open-state-chip';
import { EyeIcon } from 'lucide-react';
import { ShopPreviewFrame } from './preview-frame.js';

/**
 * Open or closed right now and the week, as the Shop info sheet shows them (T229: the storefront's own
 * parts), from the hours and days off on this page and Busy or Pause from Orders.
 */
export function HoursPreview({
  slug,
  hours,
  now,
}: {
  slug: string;
  hours: HoursSettings;
  now: string;
}) {
  return (
    <aside aria-label={settingsWords.customersSee} className="flex flex-col gap-2.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <EyeIcon className="size-4" aria-hidden="true" />
        {settingsWords.customersSee}
      </p>
      <ShopPreviewFrame slug={slug}>
        {(sf) => {
          const shop = { ...sf, ...hours };
          return (
            <Card className="gap-2 p-4 text-foreground">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-base font-semibold">
                  {words.storefrontShell.info.hours}
                </h3>
                <div aria-live="polite" className="min-w-0">
                  <OpenStateChip storefront={shop} now={now} />
                </div>
              </div>
              <HoursList storefront={shop} now={now} />
            </Card>
          );
        }}
      </ShopPreviewFrame>
      <p className="text-sm text-muted-foreground">{settingsWords.hours.seeLine}</p>
    </aside>
  );
}
