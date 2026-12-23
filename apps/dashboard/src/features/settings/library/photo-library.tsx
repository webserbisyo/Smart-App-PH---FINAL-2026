import * as React from 'react';
import { ImagesIcon, LayoutGridIcon, ListIcon, SearchXIcon } from 'lucide-react';
import {
  STORAGE_FOLDERS,
  groupFilesByDay,
  manilaDate,
  settingsWords,
  type FileGroup,
  type StorageFolder,
  type StoredFile,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@smartapp/ui/components/empty';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { PhotoTiles } from './photo-grid.js';
import { PhotoList } from './photo-list.js';
import { KIND_DOT } from './storage-side.js';

const W = settingsWords.storage.library;
// Photos show a page at a time; the next page is added as the owner nears the end.
export const PHOTO_PAGE = 60;

export type LibraryLook = 'grid' | 'list';

/** The kinds as chips with their counts; each dot is that kind's colour in the storage bar. */
export function KindChips({
  counts,
  total,
  value,
  onChange,
}: {
  counts: ReadonlyMap<StorageFolder, number>;
  total: number;
  value: StorageFolder | null;
  onChange: (value: StorageFolder | null) => void;
}) {
  // Faces are rare: that chip shows only when there is one.
  const kinds = STORAGE_FOLDERS.filter((f) => f !== 'profile' || (counts.get(f) ?? 0) > 0);
  const chip = (key: string, label: string, count: number, dot: string | null) => (
    <ToggleGroupItem key={key} value={key} className={cn(CHOICE_CHIP, 'gap-2')}>
      {dot ? <span aria-hidden="true" className={cn('size-2.5 rounded-full', dot)} /> : null}
      {label}
      <span className="font-medium text-muted-foreground tabular-nums">
        {count.toLocaleString('en-PH')}
      </span>
    </ToggleGroupItem>
  );
  return (
    <Scroller orientation="horizontal" hideScrollbar className="-mx-4 px-4 md:mx-0 md:px-0">
      <ToggleGroup
        aria-label={W.kindsLabel}
        value={[value ?? 'all']}
        onValueChange={(next) => {
          const key = next[0];
          if (key === undefined) return;
          onChange(STORAGE_FOLDERS.find((f) => f === key) ?? null);
        }}
        spacing={2}
        className="w-max gap-2 py-0.5"
      >
        {chip('all', W.kinds.all, total, null)}
        {kinds.map((f) => chip(f, W.kinds[f], counts.get(f) ?? 0, KIND_DOT[f]))}
      </ToggleGroup>
    </Scroller>
  );
}

/** Pictures or rows. */
export function LookSwitch({
  value,
  onChange,
}: {
  value: LibraryLook;
  onChange: (value: LibraryLook) => void;
}) {
  const looks: [LibraryLook, React.ReactNode][] = [
    ['grid', <LayoutGridIcon key="grid" />],
    ['list', <ListIcon key="list" />],
  ];
  return (
    <ToggleGroup
      aria-label={W.viewLabel}
      value={[value]}
      onValueChange={(next) => {
        const look = looks.find(([key]) => key === next[0]);
        if (look) onChange(look[0]);
      }}
      spacing={1}
      className="shrink-0 rounded-xl border border-border/60 bg-muted/60 p-1"
    >
      {looks.map(([key, icon]) => (
        <ToggleGroupItem
          key={key}
          value={key}
          aria-label={W.views[key]}
          className="size-9 rounded-lg text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs dark:aria-pressed:bg-accent pointer-coarse:size-11"
        >
          {icon}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function groupTitle(group: FileGroup, now: Date): string {
  if (group.key !== 'month') return W.days[group.key];
  const [year = ''] = group.day.split('-');
  const noon = new Date(`${group.day}T04:00:00Z`);
  const month = new Intl.DateTimeFormat('en-PH', { month: 'long', timeZone: 'Asia/Manila' }).format(
    noon,
  );
  return W.month(month, year === manilaDate(now).slice(0, 4) ? null : year);
}

interface PhotoGroup {
  id: string;
  title: string | null;
  files: StoredFile[];
  // The ones drawn so far.
  page: StoredFile[];
}

/** The groups with only their first photos drawn, `limit` in all; a group past that waits. */
function firstPhotos(groups: readonly PhotoGroup[], limit: number): PhotoGroup[] {
  const drawn: PhotoGroup[] = [];
  let left = limit;
  for (const group of groups) {
    if (left <= 0) break;
    const page = group.files.slice(0, left);
    left -= page.length;
    drawn.push({ ...group, page });
  }
  return drawn;
}

/** The photos themselves: by day with Pick all while sorted by date, or in one run when sorted by size. */
export function PhotoResults({
  files,
  total,
  byDay,
  look,
  now,
  limit,
  onMore,
  picked,
  onPick,
  openId,
  ticks,
  tapPicks,
  onToggle,
  onOpen,
  onShowAll,
}: {
  files: StoredFile[];
  // Every photo the shop keeps, to tell "none yet" from "none match".
  total: number;
  byDay: boolean;
  look: LibraryLook;
  now: Date;
  limit: number;
  onMore: () => void;
  picked: ReadonlySet<string>;
  // Picks or unpicks a whole day.
  onPick: (ids: readonly string[], on: boolean) => void;
  openId: string | null;
  ticks: boolean;
  tapPicks: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
  onShowAll: () => void;
}) {
  const groups = React.useMemo<PhotoGroup[]>(
    () =>
      firstPhotos(
        byDay
          ? groupFilesByDay(files, now).map((group) => ({
              id: group.id,
              title: groupTitle(group, now),
              files: group.files,
              page: [],
            }))
          : [{ id: 'all', title: null, files, page: [] }],
        limit,
      ),
    [byDay, files, now, limit],
  );

  if (files.length === 0)
    return (
      <Empty className="border border-dashed py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {total === 0 ? <ImagesIcon aria-hidden="true" /> : <SearchXIcon aria-hidden="true" />}
          </EmptyMedia>
          <EmptyTitle>{total === 0 ? W.emptyTitle : W.noneTitle}</EmptyTitle>
          <EmptyDescription>{total === 0 ? W.emptyLine : W.noneLine}</EmptyDescription>
        </EmptyHeader>
        {total > 0 ? (
          <Button type="button" variant="outline" className="h-11" onClick={onShowAll}>
            {W.showAll}
          </Button>
        ) : null}
      </Empty>
    );

  return (
    <div className="@container flex flex-col gap-6">
      {groups.map((group) => {
        const allPicked = group.files.every((file) => picked.has(file.id));
        return (
          <section key={group.id} aria-label={group.title ?? undefined} className="flex flex-col">
            <div className="flex min-h-11 items-center gap-2">
              {group.title ? <h3 className="text-base font-bold">{group.title}</h3> : null}
              <span className="flex-1 text-sm text-muted-foreground tabular-nums">
                {W.photos(group.files.length)}
              </span>
              {ticks ? (
                <Button
                  type="button"
                  variant="link"
                  className="h-11 px-1 font-semibold"
                  onClick={() =>
                    onPick(
                      group.files.map((file) => file.id),
                      !allPicked,
                    )
                  }
                >
                  {allPicked ? W.clearGroup : W.pickAll}
                </Button>
              ) : null}
            </div>
            {look === 'grid' ? (
              <PhotoTiles
                files={group.page}
                picked={picked}
                openId={openId}
                ticks={ticks}
                tapPicks={tapPicks}
                onToggle={onToggle}
                onOpen={onOpen}
              />
            ) : (
              <PhotoList files={group.page} picked={picked} onToggle={onToggle} onOpen={onOpen} />
            )}
          </section>
        );
      })}
      {files.length > limit ? (
        <MoreButton count={Math.min(PHOTO_PAGE, files.length - limit)} onMore={onMore} />
      ) : null}
    </div>
  );
}

/** Adds the next page by itself when it comes near the screen; the button is there for a keyboard. */
function MoreButton({ count, onMore }: { count: number; onMore: () => void }) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const more = React.useEffectEvent(onMore);
  React.useEffect(() => {
    const button = ref.current;
    if (!button || typeof IntersectionObserver === 'undefined') return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) more();
      },
      { rootMargin: '600px 0px' },
    );
    seen.observe(button);
    return () => seen.disconnect();
    // A new count means a new page was added: watch again, in case the button is still near.
  }, [count]);
  return (
    <Button ref={ref} type="button" variant="outline" className="h-11 self-center" onClick={onMore}>
      {W.showMore(count)}
    </Button>
  );
}
