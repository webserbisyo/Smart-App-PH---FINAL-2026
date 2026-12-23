import * as React from 'react';
import { createPortal } from 'react-dom';
import { DownloadIcon, WifiOffIcon } from 'lucide-react';
import {
  errorWords,
  fileInRange,
  fileMatches,
  settingsWords,
  sortFiles,
  type StorageFolder,
  type StorageSummary,
  type StoredFile,
} from '@smartapp/core';
import { errorCodeOf, useDownloadStoredFiles, useStorage, useStoredFiles } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { PageHead } from '@/app/shell/page-bar';
import { PhoneActions } from '@/app/shell/phone-title';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { DeletePhotos } from './delete-photos.js';
import { PhotoPanel, PhotoViewer, type PhotoActions } from './photo-details.js';
import {
  KindChips,
  LookSwitch,
  PHOTO_PAGE,
  PhotoResults,
  type LibraryLook,
} from './photo-library.js';
import { PickedBar } from './picked-bar.js';
import { SaveCopyDialog } from './save-copy.js';
import {
  AutoDelete,
  FreeUp,
  FreeUpBanner,
  LevelNotice,
  SaveCopyCard,
  StorageMeter,
  type FreeUpKind,
} from './storage-side.js';
import { HowSmaller } from './try-upload.js';
import { FilterChips, ViewMenu, daysOf, type LibraryView } from './view-menu.js';
import { SaveSlot } from '../save-slot.js';
import { SettingsSkeleton } from '../settings-ui.js';

const S = settingsWords.storage;
const W = S.library;
// The API zips up to 500 photos at a time.
const ZIP_BATCH = 500;
const EVERYTHING: LibraryView = { filter: 'all', sort: 'newest', range: 'all', days: undefined };

/**
 * Settings › Photos and storage (T202): every photo the shop keeps, on one page like a phone's gallery.
 * Pick many to download or delete, tap one to see where it is used; how full the 500 MB is, what is safe to
 * delete, and the saved copy sit beside it.
 */
export function StorageSettingsScreen() {
  const storage = useStorage();
  if (storage.isPending) return <SettingsSkeleton />;
  if (storage.isError || !storage.data)
    return (
      <PageError
        title={S.errorTitle}
        message={errorWords(errorCodeOf(storage.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={() => void storage.refetch()}
      />
    );
  return <Library summary={storage.data} />;
}

function Library({ summary }: { summary: StorageSummary }) {
  const list = useStoredFiles();
  const download = useDownloadStoredFiles();
  const online = useOnlineStatus();
  const formFactor = useFormFactor();
  const phone = formFactor === 'phone';
  // The meter, Free up and the open photo sit beside the library once there is room for both.
  const beside = useMediaQuery('(min-width: 1280px)');
  const slot = React.use(SaveSlot);

  const [folder, setFolder] = React.useState<StorageFolder | null>(null);
  const [view, setView] = React.useState<LibraryView>(EVERYTHING);
  const [search, setSearch] = React.useState('');
  const [look, setLook] = React.useState<LibraryLook>('grid');
  const [limit, setLimit] = React.useState(PHOTO_PAGE);
  const [picking, setPicking] = React.useState(false);
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = React.useState<string | null>(null);
  // The open photo over the whole screen; always so where there is no room beside.
  const [big, setBig] = React.useState(false);
  const [deleting, setDeleting] = React.useState<readonly StoredFile[] | null>(null);
  const [copying, setCopying] = React.useState(false);
  const [now] = React.useState(() => new Date());
  const typed = React.useDeferredValue(search);

  const all = React.useMemo(() => list.data?.files ?? [], [list.data]);
  const counts = React.useMemo(() => {
    const byFolder = new Map<StorageFolder, number>();
    for (const file of all) byFolder.set(file.folder, (byFolder.get(file.folder) ?? 0) + 1);
    return byFolder;
  }, [all]);
  const shown = React.useMemo(() => {
    const days = daysOf(view.days);
    return sortFiles(
      all.filter(
        (file) =>
          fileMatches(file, { folder, filter: view.filter, search: typed }) &&
          fileInRange(file.uploadedAt, view.range, now, days),
      ),
      view.sort,
    );
  }, [all, folder, view, typed, now]);
  // Only photos the owner can see count as picked, so nothing hidden is ever deleted.
  const chosen = React.useMemo(() => shown.filter((file) => picked.has(file.id)), [shown, picked]);
  const open = shown.find((file) => file.id === openId) ?? null;

  // A new kind, search or date starts from its first photos.
  const change = (next: () => void) => {
    next();
    setLimit(PHOTO_PAGE);
    setOpenId(null);
  };
  const showAll = () =>
    change(() => {
      setFolder(null);
      setView(EVERYTHING);
      setSearch('');
    });
  const changeView = (next: LibraryView) => change(() => setView(next));

  const toggle = React.useCallback(
    (id: string) =>
      setPicked((before) => {
        const next = new Set(before);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const pickMany = (ids: readonly string[], on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const stopPicking = () => {
    setPicked(new Set());
    setPicking(false);
  };
  const openPhoto = React.useCallback((id: string) => setOpenId(id), []);

  /** "Look, then delete": the safe photos, all picked, in front of the owner. */
  const lookAt = (kind: FreeUpKind) => {
    const from: StorageFolder = kind === 'old_proofs' ? 'proofs' : 'menu';
    change(() => {
      setFolder(from);
      setView({ ...EVERYTHING, filter: 'can_delete' });
      setSearch('');
      setPicking(true);
      setPicked(
        new Set(all.filter((f) => f.folder === from && f.lock === null).map((file) => file.id)),
      );
    });
  };

  const saveZip = async (files: readonly StoredFile[]) => {
    const ids = files.map((file) => file.id);
    try {
      let saved = 0;
      for (let i = 0; i < ids.length; i += ZIP_BATCH) {
        const zip = await download.mutateAsync({ ids: ids.slice(i, i + ZIP_BATCH) });
        const link = document.createElement('a');
        link.href = zip.url;
        link.download = zip.fileName;
        link.click();
        saved += zip.files;
      }
      notify({ title: W.downloaded(saved), tone: 'success' });
    } catch (error) {
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };

  const actions: PhotoActions = {
    onDownload: (file) => void saveZip([file]),
    onDelete: (file) => setDeleting([file]),
    downloading: download.isPending,
    offline: !online,
  };

  const viewMenu = <ViewMenu view={view} onChange={changeView} compact={phone} now={now} />;

  return (
    <div className="flex min-h-full flex-col pb-32 md:pb-24">
      {formFactor === 'desktop' ? null : <PageHead title={settingsWords.sectionTitles.storage} />}
      {phone ? (
        <PhoneActions>
          {picking ? (
            <Button
              type="button"
              variant="ghost"
              className="h-11 font-bold text-primary"
              onClick={stopPicking}
            >
              {W.done}
            </Button>
          ) : (
            <>
              {viewMenu}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={S.exportCard}
                onClick={() => setCopying(true)}
              >
                <DownloadIcon className="size-5" />
              </Button>
            </>
          )}
        </PhoneActions>
      ) : null}
      {slot ? createPortal(viewMenu, slot) : null}

      <main className="flex w-full flex-1 items-start gap-5 px-4 pt-3 md:px-6 xl:pt-1">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {!online ? (
            <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
              {settingsWords.offline}
            </Notice>
          ) : null}
          <LevelNotice summary={summary} />
          {beside || (phone && picking) ? null : (
            <div className="flex flex-col gap-3 pb-1">
              <StorageMeter summary={summary} bare />
              <FreeUpBanner summary={summary} onLook={lookAt} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              value={search}
              onChange={(next) => change(() => setSearch(next))}
              placeholder={W.search}
              ariaLabel={W.search}
              clearLabel={W.clearSearch}
              className="min-w-0 flex-1 md:h-11 md:min-w-52"
            />
            {phone ? (
              picking ? null : (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 font-semibold"
                  disabled={shown.length === 0}
                  onClick={() => setPicking(true)}
                >
                  {W.pick}
                </Button>
              )
            ) : (
              <>
                <div className="shrink-0">
                  <FilterChips
                    value={view.filter}
                    onChange={(filter) => changeView({ ...view, filter })}
                  />
                </div>
                <LookSwitch value={look} onChange={setLook} />
                {slot ? null : viewMenu}
              </>
            )}
          </div>
          <KindChips
            counts={counts}
            total={all.length}
            value={folder}
            onChange={(next) => change(() => setFolder(next))}
          />

          {list.isPending ? (
            <LoadingTiles />
          ) : list.isError ? (
            <PageError
              title={W.errorTitle}
              message={errorWords(errorCodeOf(list.error))}
              retryLabel={settingsWords.tryAgain}
              onRetry={() => void list.refetch()}
            />
          ) : (
            <PhotoResults
              files={shown}
              total={all.length}
              byDay={view.sort !== 'largest'}
              look={phone ? 'grid' : look}
              now={now}
              limit={limit}
              onMore={() => setLimit((n) => n + PHOTO_PAGE)}
              picked={picked}
              onPick={pickMany}
              openId={openId}
              ticks={!phone || picking}
              tapPicks={phone && picking}
              onToggle={toggle}
              onOpen={openPhoto}
              onShowAll={showAll}
            />
          )}
          {beside ? null : (
            <div className="flex flex-col gap-3 pt-3">
              {phone ? null : (
                <SaveCopyCard last={summary.lastExport} onOpen={() => setCopying(true)} />
              )}
              <AutoDelete days={summary.proofDays} />
              <HowSmaller />
            </div>
          )}
        </div>

        {beside ? (
          <aside className="sticky top-1 flex w-80 shrink-0 flex-col gap-4">
            {open ? (
              <PhotoPanel
                file={open}
                actions={actions}
                onClose={() => setOpenId(null)}
                onEnlarge={() => setBig(true)}
              />
            ) : (
              <>
                <StorageMeter summary={summary} />
                <FreeUp summary={summary} onLook={lookAt} />
                <SaveCopyCard last={summary.lastExport} onOpen={() => setCopying(true)} />
                <HowSmaller />
              </>
            )}
          </aside>
        ) : null}
      </main>

      <PhotoViewer
        // Only the photos already on the page can be swiped to; nearing the last one adds the next page.
        files={shown.slice(0, limit)}
        total={shown.length}
        openId={beside && !big ? null : openId}
        actions={actions}
        onMove={(id) => {
          setOpenId(id);
          if (shown.findIndex((file) => file.id === id) >= limit - 5)
            setLimit((n) => n + PHOTO_PAGE);
        }}
        onClose={() => {
          setBig(false);
          if (!beside) setOpenId(null);
        }}
      />
      <PickedBar
        files={chosen}
        phone={phone}
        downloading={download.isPending}
        offline={!online}
        onDownload={() => void saveZip(chosen)}
        onDelete={() => setDeleting(chosen.filter((file) => file.lock === null))}
        onClear={() => setPicked(new Set())}
      />
      <DeletePhotos
        files={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          // Everything on screen went: back to the whole library, not an empty page.
          if (deleting?.length === shown.length) showAll();
          setDeleting(null);
          setOpenId(null);
          setBig(false);
          stopPicking();
        }}
        onSaveCopy={() => {
          setDeleting(null);
          setCopying(true);
        }}
      />
      <SaveCopyDialog open={copying} onOpenChange={setCopying} last={summary.lastExport} />
    </div>
  );
}

function LoadingTiles() {
  return (
    <div className="grid grid-cols-3 gap-3 pt-3 sm:grid-cols-4 lg:grid-cols-5" aria-busy>
      {Array.from({ length: 15 }, (_, i) => (
        <Skeleton key={i} className="aspect-square rounded-xl" />
      ))}
    </div>
  );
}
