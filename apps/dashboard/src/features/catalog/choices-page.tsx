import * as React from 'react';
import { PlusIcon, WifiOffIcon } from 'lucide-react';
import {
  catalogWords,
  choiceWords,
  errorWords,
  type DeletedSet,
  type OwnerItem,
} from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { Tiles, type Tile } from '@/app/number-tiles';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { PhoneAddButton } from './phone-add-button.js';
import { useCatalogTabs } from './tabs.js';
import { ChoiceDock, ReadyDock } from './choice-dock.js';
import { ChoiceRow } from './choice-row.js';
import { DeletedList } from './deleted-list.js';
import { ReadyList } from './ready-list.js';
import { isInShop, readyAsSet, type ChoiceSet, type ReadySet } from './sets.js';

export interface ChoicesPageProps<Show extends string> {
  sets: readonly ChoiceSet[];
  items: readonly OwnerItem[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  // The page's own words.
  addLabel: string;
  introTitle: string;
  introLine: string;
  putHint: React.ReactNode;
  rule: boolean;
  tiles: readonly Tile<Show>[];
  inTile: (set: ChoiceSet, tile: Show) => boolean;
  first: Show;
  ready: readonly ReadySet[];
  // Deleted in the last 30 days.
  gone: readonly DeletedSet[];
  busy: boolean;
  // Open and light up this one (just made or copied).
  freshId: string | null;
  onNew: () => void;
  onEdit: (id: string) => void;
  onCopy: (set: ChoiceSet) => void;
  onDelete: (set: ChoiceSet) => void;
  onAddReady: (ready: ReadySet) => void;
  onPutBack: (deleted: DeletedSet) => void;
}

/**
 * Menu › Add-ons and Variants, one design for both: the sets as a list with the photos of the items they are
 * on, and beside it the picked one exactly as customers meet it, live. Below the list wait the ready-made
 * sets and what was deleted lately, so nobody starts from a blank page and nothing is lost by one wrong tap.
 */
export function ChoicesPage<Show extends string>({
  sets,
  items,
  loading,
  error,
  onRetry,
  addLabel,
  introTitle,
  introLine,
  putHint,
  rule,
  tiles,
  inTile,
  first,
  ready: allReady,
  gone,
  busy,
  freshId,
  onNew,
  onEdit,
  onCopy,
  onDelete,
  onAddReady,
  onPutBack,
}: ChoicesPageProps<Show>) {
  const { kind } = useShop();
  const tabs = useCatalogTabs();
  const online = useOnlineStatus();
  const wide = useMediaQuery('(min-width: 1024px)');
  const [show, setShow] = React.useState<Show>(first);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [lit, setLit] = React.useState(freshId);
  if (freshId !== lit) {
    setLit(freshId);
    if (freshId) {
      setPicked(wide ? freshId : null);
      setShow(first);
    }
  }
  React.useEffect(() => {
    if (!freshId) return;
    document
      .getElementById(`set-${freshId}`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [freshId, sets.length]);

  const ready = allReady.filter((r) => !isInShop(r, sets));
  const rows = sets.filter((s) => inTile(s, show));
  const none = sets.length === 0;
  const pickedReady = ready.find((r) => r.key === picked) ?? (none && wide ? ready[0] : undefined);
  const pickedSet = pickedReady
    ? undefined
    : (sets.find((s) => s.id === picked) ?? (wide ? rows[0] : undefined));
  const sample = items.find((i) => i.status === 'active' && i.photos.length > 0) ?? items[0];

  const detail = pickedReady ? (
    <ReadyDock
      key={pickedReady.key}
      ready={pickedReady}
      set={readyAsSet(pickedReady)}
      sample={sample}
      busy={busy}
      onAdd={() => {
        setPicked(null);
        onAddReady(pickedReady);
      }}
    />
  ) : pickedSet ? (
    <ChoiceDock
      key={pickedSet.id}
      set={pickedSet}
      sample={sample}
      putHint={putHint}
      onEdit={() => onEdit(pickedSet.id)}
      onCopy={() => onCopy(pickedSet)}
      onDelete={() => {
        if (!wide) setPicked(null);
        onDelete(pickedSet);
      }}
    />
  ) : null;

  const addButton = (
    <Button className="h-11 gap-2 font-bold max-md:hidden md:h-10" onClick={onNew}>
      <PlusIcon aria-hidden="true" />
      {addLabel}
    </Button>
  );

  let body: React.ReactNode;
  if (loading) {
    body = (
      <>
        <Skeleton className="h-18 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </>
    );
  } else if (error) {
    body = (
      <PageError
        title={catalogWords.loadFailed}
        message={errorWords(errorCodeOf(error))}
        retryLabel={catalogWords.tryAgain}
        onRetry={onRetry}
      />
    );
  } else {
    body = (
      <>
        {none ? (
          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-extrabold text-balance">{introTitle}</h2>
              <p className="pt-1 text-sm text-muted-foreground">{introLine}</p>
            </div>
            <Button variant="outline" className="h-11 shrink-0 gap-2 font-bold" onClick={onNew}>
              <PlusIcon aria-hidden="true" />
              {choiceWords.makeOwn}
            </Button>
          </section>
        ) : (
          <>
            <Tiles tiles={tiles} value={show} onChange={setShow} label={choiceWords.show} />
            <section
              aria-label={addLabel}
              className="overflow-hidden rounded-2xl border bg-card shadow-xs"
            >
              {rows.length === 0 ? (
                <p className="p-6 text-center text-sm font-semibold text-muted-foreground">
                  {choiceWords.nothingHere}
                </p>
              ) : (
                <ul className="divide-y">
                  {rows.map((s) => (
                    <li key={s.id}>
                      <ChoiceRow
                        set={s}
                        on={wide && pickedSet?.id === s.id}
                        fresh={freshId === s.id}
                        rule={rule}
                        onPick={() => setPicked(s.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <ReadyList
          ready={ready}
          picked={pickedReady?.key ?? null}
          title={none ? choiceWords.ready.titleFirst : choiceWords.ready.title}
          busy={busy}
          onPick={setPicked}
          onAdd={onAddReady}
        />
        <DeletedList gone={gone} items={items} busy={busy} onPutBack={onPutBack} />
      </>
    );
  }

  const list = (
    <>
      {online ? null : (
        <Notice tone="warning" icon={<WifiOffIcon />}>
          {catalogWords.offlineNotice}
        </Notice>
      )}
      {body}
    </>
  );

  return (
    <div className={cn('flex flex-col', wide ? 'h-pane' : 'min-h-full pb-24')}>
      <PageHead title={catalogWords.title(kind)} tabs={tabs} actions={addButton} />
      <main className={cn('flex flex-1 gap-4 px-4 pt-3 md:px-6', wide && 'min-h-0')}>
        <div className="flex min-w-0 flex-1 flex-col">
          {wide ? (
            <ScrollHint className="p-px pb-6">
              <div className="flex flex-col gap-4">{list}</div>
            </ScrollHint>
          ) : (
            <div className="flex flex-1 flex-col gap-4 p-px">{list}</div>
          )}
        </div>
        {wide ? (
          <aside
            aria-label={choiceWords.pickedOne}
            className="mb-4 flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
          >
            {loading ? <Skeleton className="m-4 flex-1 rounded-2xl" /> : detail}
          </aside>
        ) : null}
      </main>
      {wide ? null : (
        <ResponsiveSheet
          open={picked !== null && detail !== null}
          onOpenChange={(o) => (o ? undefined : setPicked(null))}
          title={pickedReady?.name ?? pickedSet?.name ?? addLabel}
        >
          {detail}
        </ResponsiveSheet>
      )}
      <PhoneAddButton label={addLabel} onClick={onNew} />
    </div>
  );
}
