import * as React from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import {
  CircleCheckIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  FilePlus2Icon,
  LockIcon,
  RotateCcwIcon,
  SendIcon,
  UtensilsIcon,
  WifiOffIcon,
} from 'lucide-react';
import { aiSetupWords, errorWords, joinReadings } from '@smartapp/core';
import { useOwnerSettings, useStorefrontDraft } from '@smartapp/data';
import { Button, buttonVariants } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { NotFoundPage } from '@/app/not-found';
import { Notice } from '@/app/notice';
import { PageEmpty } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/shop-link';
import { useSupport } from '@/app/support';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { AddStep, PART_ICONS } from './add-step.js';
import {
  isPartEmpty,
  newDraft,
  PARTS,
  useSetupDraft,
  type DraftApi,
  type Part,
  type SetupDraft,
} from './draft.js';
import { MenuPart } from './menu-part.js';
import { DeliveryPart, HoursPart, LookPart, PayPart, ShopPart } from './parts.js';
import { PostDialog } from './post-dialog.js';
import { TABS } from './search.js';
import { useSetupPost } from './use-post.js';

const W = aiSetupWords;
const route = getRouteApi('/shell/setup-ai');

/**
 * Set up with AI (T254): the founder helps a shop, adds what it has, checks one draft and posts it through the
 * owner's own routes. The owner never sees this page, and outside help mode it does not exist.
 */
export function SetupAiScreen() {
  const helping = useSupport() !== null;
  const { slug } = useShop();
  if (!helping) return <NotFoundPage />;
  return <SetupAi key={slug} slug={slug} />;
}

function SetupAi({ slug }: { slug: string }) {
  const api = useSetupDraft(slug);
  const online = useOnlineStatus();
  const [adding, setAdding] = React.useState(false);
  const { draft } = api;

  const offline = online ? null : (
    <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
      {errorWords('offline')}
    </Notice>
  );

  if (!draft || adding)
    return (
      <div className="flex min-h-full flex-col pb-24 md:pb-8">
        <h1 className="sr-only">{W.title}</h1>
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-3 md:px-6">
          {offline}
          <AddStep
            onCancel={draft ? () => setAdding(false) : undefined}
            onRead={(reading) => {
              if (draft) api.edit('menu', (r) => joinReadings(r, reading));
              else api.set(newDraft(reading));
              setAdding(false);
            }}
          />
        </main>
      </div>
    );
  return <Check api={api} draft={draft} offline={offline} onAdd={() => setAdding(true)} />;
}

function Check({
  api,
  draft,
  offline,
  onAdd,
}: {
  api: DraftApi;
  draft: SetupDraft;
  offline: React.ReactNode;
  onAdd: () => void;
}) {
  const shop = useShop();
  const { part } = route.useSearch();
  const settings = useOwnerSettings();
  const storefront = useStorefrontDraft();
  const poster = useSetupPost(api);
  const online = useOnlineStatus();
  const wide = useMediaQuery('(min-width: 1024px)');
  const [asking, setAsking] = React.useState<readonly Part[] | null>(null);
  const [clearing, setClearing] = React.useState(false);
  const tab = part ?? 'menu';

  const plan = poster.planMenu(draft);
  const pending = poster.ready ? poster.pending(draft) : [];
  // Nothing is left to post and something went in: the page says so instead of an empty list.
  const finished =
    draft.reading.items.length === 0 &&
    draft.posted > 0 &&
    PARTS.every(
      (p) =>
        p === 'menu' ||
        draft.done.includes(p) ||
        draft.left.includes(p) ||
        isPartEmpty(draft.reading, p),
    );

  const postOne = (p: Part) => {
    if (p === 'menu') setAsking(['menu']);
    else void poster.post([p]);
  };

  // A run that went well closes itself; one with problems stays and names them.
  const { run } = poster;
  const [seen, setSeen] = React.useState(run);
  if (run !== seen) {
    setSeen(run);
    if (run && !run.finished) setAsking((now) => now ?? []);
    if (run?.finished && run.failed.length === 0) {
      setAsking(null);
      poster.close();
      notify({ title: W.part.posted, tone: 'success' });
    }
  }

  const tabs = TABS.map((id) => {
    const Icon = id === 'pay' ? LockIcon : PART_ICONS[id];
    const done = id !== 'pay' && draft.done.includes(id);
    return {
      id,
      label: W.tabs[id],
      icon: done ? <CircleCheckIcon className="text-success-text" /> : <Icon />,
      active: tab === id,
      count: id === 'menu' && plan.waiting > 0 ? plan.waiting : undefined,
      link: (
        <Link to="/setup-ai" search={id === 'menu' ? {} : { part: id }} replace preload={false} />
      ),
    };
  });

  const menuPane = tab === 'menu' && wide && !finished;
  const loading = (
    <div className="grid gap-4 lg:grid-cols-3">
      <Skeleton className="h-96 rounded-2xl lg:col-span-2" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );

  return (
    <div className={cn('flex flex-col', menuPane ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={W.title}
        tabs={tabs}
        tabsLabel={W.tabsLabel}
        actions={
          <>
            <Button
              variant="outline"
              className="hidden h-10 bg-card 2xl:inline-flex"
              onClick={onAdd}
            >
              <FilePlus2Icon aria-hidden="true" />
              {W.addMore}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 bg-card md:size-10"
                    aria-label={W.more}
                  />
                }
              >
                <EllipsisIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem className="min-h-11 2xl:hidden" onClick={onAdd}>
                  <FilePlus2Icon aria-hidden="true" />
                  {W.addMore}
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" onClick={() => setClearing(true)}>
                  <RotateCcwIcon aria-hidden="true" />
                  {W.startOver}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              className="h-11 flex-1 px-5 font-bold md:h-10 md:flex-none"
              disabled={pending.length === 0 || !online}
              onClick={() => setAsking(pending)}
            >
              <SendIcon aria-hidden="true" />
              {W.postAll}
            </Button>
          </>
        }
      />
      <main
        className={cn(
          'flex w-full flex-1 flex-col gap-3 px-4 pt-3 md:px-6',
          menuPane && 'min-h-0 pb-4',
        )}
      >
        {offline}
        {finished ? (
          <Done posted={draft.posted} slug={shop.slug} onAdd={onAdd} />
        ) : tab === 'pay' ? (
          <PayPart saw={draft.reading.sawPayment} shopName={shop.name} />
        ) : !poster.ready || !settings.data || !storefront.data ? (
          loading
        ) : tab === 'menu' ? (
          draft.reading.items.length === 0 ? (
            <MenuGone posted={draft.posted} onAdd={onAdd} />
          ) : (
            <MenuPart draft={draft} api={api} />
          )
        ) : tab === 'shop' ? (
          <ShopPart
            draft={draft}
            api={api}
            settings={settings.data}
            onSave={() => postOne('shop')}
          />
        ) : tab === 'hours' ? (
          <HoursPart
            draft={draft}
            api={api}
            settings={settings.data}
            onSave={() => postOne('hours')}
          />
        ) : tab === 'delivery' ? (
          <DeliveryPart
            draft={draft}
            api={api}
            settings={settings.data}
            onSave={() => postOne('delivery')}
          />
        ) : (
          <LookPart
            draft={draft}
            api={api}
            settings={settings.data}
            storefront={storefront.data}
            onSave={() => postOne('look')}
          />
        )}
      </main>

      <PostDialog
        parts={asking}
        draft={draft}
        poster={poster}
        onClose={() => {
          setAsking(null);
          poster.close();
        }}
      />
      <ResponsiveDialog
        open={clearing}
        onOpenChange={setClearing}
        title={W.startOverTitle}
        description={W.startOverLine}
      >
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12 md:h-10" onClick={() => setClearing(false)}>
            {W.reading.cancel}
          </Button>
          <Button
            variant="destructive"
            className="h-12 font-bold md:h-10"
            onClick={() => {
              setClearing(false);
              api.set(null);
            }}
          >
            {W.startOver}
          </Button>
        </div>
      </ResponsiveDialog>
    </div>
  );
}

/** The menu tab once its items are in the shop, or when the files had none. */
function MenuGone({ posted, onAdd }: { posted: number; onAdd: () => void }) {
  return (
    <PageEmpty
      variant="box"
      icon={
        posted > 0 ? (
          <CircleCheckIcon className="size-8 text-success-text" />
        ) : (
          <UtensilsIcon className="size-8 text-muted-foreground" />
        )
      }
      title={posted > 0 ? W.done.posted(posted) : W.part.notFound}
      description={posted > 0 ? W.done.otherTabs : W.done.noItems}
      action={
        <Button variant="outline" className="h-11 md:h-9" onClick={onAdd}>
          <FilePlus2Icon aria-hidden="true" />
          {W.addMore}
        </Button>
      }
    />
  );
}

function Done({ posted, slug, onAdd }: { posted: number; slug: string; onAdd: () => void }) {
  return (
    <PageEmpty
      variant="box"
      icon={<CircleCheckIcon className="size-8 text-success-text" />}
      title={W.done.title}
      description={`${W.done.posted(posted)}. ${W.done.line}`}
      action={
        <>
          <a
            href={storefrontUrl(slug)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ className: 'h-11 font-bold md:h-10' })}
          >
            <ExternalLinkIcon aria-hidden="true" />
            {W.done.view}
          </a>
          <Link
            to="/catalog"
            className={buttonVariants({ variant: 'outline', className: 'h-11 md:h-10' })}
          >
            <UtensilsIcon aria-hidden="true" />
            {W.done.menu}
          </Link>
          <Button variant="outline" className="h-11 md:h-10" onClick={onAdd}>
            <FilePlus2Icon aria-hidden="true" />
            {W.done.more}
          </Button>
        </>
      }
    />
  );
}
