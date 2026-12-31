import * as React from 'react';
import { CheckIcon, CircleDashedIcon, ExternalLinkIcon, RocketIcon } from 'lucide-react';
import { adminDeskWords, adminWords, goLiveWords, type AdminShopDetail } from '@smartapp/core';
import { newRequestKey, useAdminShop, useApproveGoLive, usePlatformSetup } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { env } from '@/app/env';
import { useOnlineStatus } from '@/app/use-online-status';
import { failed } from './failed.js';

const A = adminWords;
const G = adminDeskWords.today.goLive;

/** The owner's 3 steps and the shop's 4 (T249), in the order they are done. */
export function stepsOf(shop: AdminShopDetail): { id: string; title: string; done: boolean }[] {
  return [
    ...shop.ownerSteps.map((s) => ({
      id: s.step,
      title: goLiveWords.ownerSteps[s.step],
      done: s.done,
    })),
    ...shop.steps.map((s) => ({ id: s.step, title: goLiveWords.steps[s.step], done: s.done })),
  ];
}

export function SetupChecks({
  shop,
  className,
}: {
  shop: AdminShopDetail;
  className?: string | undefined;
}) {
  return (
    <ul className={cn('grid gap-1.5 text-sm sm:grid-cols-2', className)}>
      {stepsOf(shop).map((s) => (
        <li key={s.id} className="flex items-center gap-2">
          {s.done ? (
            <CheckIcon className="size-4 shrink-0 text-success-text" aria-hidden="true" />
          ) : (
            <CircleDashedIcon className="size-4 shrink-0 text-warning-text" aria-hidden="true" />
          )}
          <span className={s.done ? 'text-muted-foreground' : 'font-medium text-foreground'}>
            {s.title}
          </span>
          <span className="sr-only">{s.done ? goLiveWords.doneAria : goLiveWords.todoAria}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Before a shop goes live (T253): what the owner finished, a look at the shop, then Approve. One tap on a
 * list used to turn a shop on, with no way back.
 */
export function GoLiveDialog({
  shopId,
  shopName,
  open,
  onOpenChange,
}: {
  shopId: string;
  shopName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const shop = useAdminShop(open ? shopId : null).data;
  const setup = usePlatformSetup();
  const online = useOnlineStatus();
  const approve = useApproveGoLive();
  const action = useAsyncAction();
  // One key per opening (T134, audit S6): a double tap or a retry approves once.
  const [requestKey] = React.useState(newRequestKey);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={G.title(shopName)}
      description={G.line(setup.data?.trialDays ?? 0)}
    >
      <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
        <h3 className="text-sm font-semibold">{G.checks}</h3>
        {shop ? (
          <SetupChecks shop={shop} />
        ) : (
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-52" />
            <Skeleton className="h-4 w-32" />
          </div>
        )}
      </section>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          className="h-11 md:h-10"
          nativeButton={false}
          disabled={!shop}
          render={
            <a
              href={`${env.VITE_STOREFRONT_URL}/${shop?.slug ?? ''}`}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
        >
          <ExternalLinkIcon aria-hidden="true" />
          {G.look}
        </Button>
        <AsyncButton
          status={action.status}
          busyLabel={A.panel.approving}
          doneLabel={A.shops.stage.live}
          disabled={!online || !shop}
          className="h-11 font-semibold md:h-10"
          onClick={() =>
            void action
              .run(async () => {
                await approve.mutateAsync({ shopId, requestKey });
                notify({ title: A.panel.approved(shopName), tone: 'success' });
                onOpenChange(false);
              })
              .catch(failed)
          }
        >
          <RocketIcon aria-hidden="true" />
          {G.confirm}
        </AsyncButton>
      </div>
    </ResponsiveDialog>
  );
}
