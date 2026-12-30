import * as React from 'react';
import { ImageDownIcon } from 'lucide-react';
import {
  daySlipWords,
  errorWords,
  manilaDate,
  settingsWords,
  teamDrawerWords,
} from '@smartapp/core';
import { errorCodeOf, useDrawer, useSales } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { useTicketPaper } from '../orders/ticket-paper.js';
import { useNow } from '../orders/use-now.js';
import { PageError } from '../page-state.js';
import { drawerDoc, slipDay } from '../print/drawer-doc.js';
import { PrintButton } from '../print/print-button.js';
import { PrintPaper } from '../print/print-paper.js';
import { rollOf } from '../print/printer.js';
import { usePaperPrinter } from '../print/use-paper.js';
import { useShop } from '../shop.js';

const W = daySlipWords;

/**
 * The end-of-day slip of one closed drawer (T247), as it comes out of the printer, for the owner and the managers. Without
 * a printer it is still a picture to send or keep.
 */
export function DaySlip({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const shop = useShop();
  const roll = rollOf(useTicketPaper());
  const { print, save, printer, node } = usePaperPrinter();
  const [saving, setSaving] = React.useState(false);
  const query = useDrawer(open ? id : null);
  const drawer = query.data;
  const today = manilaDate(useNow(60_000));
  const day = drawer ? slipDay(drawer) : today;
  const sales = useSales({ from: day, to: day }, today, { enabled: open && drawer !== undefined });
  // The day's sales come a moment later than the drawer; one that can't be read leaves a slip with the drawer alone.
  const read = sales.isError ? null : sales.isPlaceholderData ? undefined : sales.data;
  const doc =
    drawer && read !== undefined ? drawerDoc({ drawer, sales: read, shopName: shop.name }) : null;
  const key = `drawer:${id}`;
  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => (next ? undefined : onClose())}
        title={W.title}
        description={W.hint}
        scroll
      >
        {query.isError ? (
          <PageError
            title={teamDrawerWords.errorTitle}
            message={errorWords(errorCodeOf(query.error))}
            retryLabel={settingsWords.tryAgain}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border bg-muted/50 px-3 py-6">
              {doc ? (
                <PrintPaper doc={doc} paper={roll} />
              ) : (
                <Skeleton className="mx-auto h-96 w-64 max-w-full rounded-lg" />
              )}
            </div>
            {doc ? (
              <ResponsiveDialogFooter>
                <div className="flex flex-col gap-2">
                  <PrintButton
                    primary
                    label={W.print}
                    jobKey={key}
                    printer={printer}
                    onPrint={() => void print(key, () => Promise.resolve(doc))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full gap-2 font-semibold"
                    disabled={saving}
                    onClick={() => {
                      setSaving(true);
                      void save(() => Promise.resolve({ doc, name: `drawer-${day}` })).then(() =>
                        setSaving(false),
                      );
                    }}
                  >
                    <ImageDownIcon aria-hidden="true" />
                    {W.save}
                  </Button>
                </div>
              </ResponsiveDialogFooter>
            ) : null}
          </div>
        )}
      </ResponsiveDialog>
      {node}
    </>
  );
}
