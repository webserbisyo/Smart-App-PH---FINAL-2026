import * as React from 'react';
import { useBlocker } from '@tanstack/react-router';
import {
  CircleAlertIcon,
  LayersIcon,
  ListIcon,
  PaletteIcon,
  PencilIcon,
  SendIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  applyLive,
  catalogWords,
  editorWords,
  sameContent,
  undoChange,
  type BannerTextField,
  type EditorLive,
  type EditorSection,
  type PreviewPage,
  type StorefrontDraftState,
} from '@smartapp/core';
import { useStorefront, useStorefrontDraft } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { useShop } from '@/app/shop';
import { usePageTitle } from '@/app/use-page-title';
import { storefrontUrl } from '@/app/use-nav-items';
import { bannerTextKey, withBannerText } from '../banner-text.js';
import { DiscardDialog, PublishDialog, UnsavedDialog } from '../editor-dialogs.js';
import { EditorTopBar } from '../editor-top-bar.js';
import { PartPanel } from '../part-panel.js';
import type { LiveEdit, LiveHost } from '../panel-types.js';
import { isStylePart, pageForPart } from '../parts.js';
import { PartsList } from '../parts-list.js';
import { PreviewFrame, type PreviewDevice } from '../preview-frame.js';
import { PagesList, PagesToggle, previewPages } from '../preview-pages.js';
import { PhoneSheet } from '../phone-sheet.js';
import { StartPanel } from '../start-panel.js';
import { useEditorDraft } from '../use-editor-draft.js';

const W = editorWords;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

// Ctrl or ⌘ + Z and Shift + Z, outside text boxes (which keep their own Undo).
function useUndoKeys(undo: () => void, redo: () => void) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
}

function DockButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      aria-pressed={active}
      className="h-14 flex-col gap-0.5 rounded-xl text-xs font-medium text-muted-foreground aria-pressed:bg-primary-soft aria-pressed:text-primary"
      onClick={onClick}
    >
      {icon}
      {label}
    </Button>
  );
}

function EditorSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-background" aria-busy>
      <div className="flex min-h-16 items-center gap-3 border-b border-border px-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-32" />
        </div>
        <Skeleton className="h-10 w-24 rounded-lg" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-72 flex-col gap-2 border-r border-border p-3 md:flex">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
        <div className="flex flex-1 justify-center bg-muted/40 p-4">
          <Skeleton className="h-full w-full max-w-sm rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

const EXAMPLES_KEY = 'smartapp.editor.examples';

/** Example content in the preview (T166): on until the owner turns it off, remembered on this device. */
function useExamplesSwitch(): [boolean, (on: boolean) => void] {
  const [on, setOn] = React.useState(() => {
    try {
      return window.localStorage.getItem(EXAMPLES_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const set = React.useCallback((next: boolean) => {
    setOn(next);
    try {
      window.localStorage.setItem(EXAMPLES_KEY, next ? 'on' : 'off');
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  }, []);
  return [on, set];
}

export function EditorScreen() {
  const shop = useShop();
  usePageTitle(W.titleFor(shop.name));
  const query = useStorefrontDraft();
  const { refetch } = query;

  const reload = React.useCallback(async (): Promise<StorefrontDraftState> => {
    const result = await refetch();
    if (result.data && !result.isError) return result.data;
    throw result.error ?? new Error('draft_missing');
  }, [refetch]);

  if (query.isPending) return <EditorSkeleton />;
  if (query.isError) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background p-4">
        <PageError
          title={W.load.error}
          message={W.load.error}
          retryLabel={W.load.tryAgain}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }
  return <EditorWorkspace initial={query.data} reload={reload} />;
}

/** The Editor (decisions T72, T207): the shop's real pages in a frame, the parts list and the picked part's panel. */
function EditorWorkspace({
  initial,
  reload,
}: {
  initial: StorefrontDraftState;
  reload: () => Promise<StorefrontDraftState>;
}) {
  const shop = useShop();
  const formFactor = useFormFactor();
  const editor = useEditorDraft(initial, reload);
  // The stamp card, categories, best sellers and members count for the list, read like customers see them.
  const shopData = useStorefront(shop.slug).data ?? undefined;
  const catalogName = catalogWords.title(shop.kind);
  const shopLink = storefrontUrl(shop.slug);

  const [selected, setSelected] = React.useState<EditorSection | null>(null);
  const [hovered, setHovered] = React.useState<EditorSection | null>(null);
  const [device, setDevice] = React.useState<PreviewDevice>('phone');
  const [banner, setBanner] = React.useState<{ index: number; at: number } | null>(null);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  // The page the preview shows (T78).
  const [page, setPage] = React.useState<PreviewPage>('home');
  // Phones: the list, the part or the pages sit in a sheet docked above the dock (T78), at one of 3 heights.
  const [sheet, setSheet] = React.useState<'list' | 'part' | 'pages' | null>(null);
  const [snap, setSnap] = React.useState(1);
  const area = React.useRef<HTMLDivElement>(null);

  useUndoKeys(editor.undo, editor.redo);

  // Parts with their own Save (T208): what the open one has unsaved, and what was saved since the page opened.
  const [edit, setEdit] = React.useState<LiveEdit | null>(null);
  const [unsaved, setUnsaved] = React.useState<EditorLive | null>(null);
  const [saved, setSaved] = React.useState<EditorLive>({});
  const live = React.useMemo<EditorLive>(() => ({ ...saved, ...unsaved }), [saved, unsaved]);
  const host = React.useMemo<LiveHost>(
    () => ({
      setEdit,
      show: setUnsaved,
      saved: (next) => setSaved((before) => ({ ...before, ...next })),
    }),
    [],
  );
  const shopNow = React.useMemo(
    () => (shopData ? applyLive(shopData, saved) : undefined),
    [shopData, saved],
  );
  // Where the owner was going when a part still had something unsaved.
  const [leaving, setLeaving] = React.useState<{ go: () => void } | null>(null);
  const [panelKey, setPanelKey] = React.useState(0);
  const [selectTick, setSelectTick] = React.useState(0);
  const guard = React.useCallback(
    (go: () => void) => {
      if (edit) setLeaving({ go });
      else go();
    },
    [edit],
  );
  const blocker = useBlocker({
    shouldBlockFn: () => edit !== null,
    enableBeforeUnload: () => edit !== null,
    withResolver: true,
  });

  const phone = formFactor === 'phone';
  const select = React.useCallback(
    (section: EditorSection) => {
      const go = () => {
        setSelected(section);
        // The preview shows the page the part is on (T78, T207).
        setPage((current) => pageForPart(section, current));
        if (phone) setSheet('part');
      };
      // The part that is already open: nothing is left behind.
      if (section === selected) go();
      else guard(go);
    },
    [phone, selected, guard],
  );
  const openPage = React.useCallback(
    (next: PreviewPage) => {
      // A part that isn't on that page closes, so the panel never talks about something out of sight.
      const stays =
        selected === null ||
        pageForPart(selected, next) === next ||
        (selected === 'info' && next === 'about');
      if (stays) {
        setPage(next);
        return;
      }
      guard(() => {
        setPage(next);
        setSelected(null);
        setSheet((current) => (current === 'part' ? null : current));
      });
    },
    [selected, guard],
  );
  const closePart = () => guard(() => setSelected(null));
  const closeSheet = () =>
    sheet === 'part'
      ? guard(() => {
          setSheet(null);
          setSelected(null);
        })
      : setSheet(null);
  const showBanner = React.useCallback((index: number) => setBanner({ index, at: Date.now() }), []);
  // Watch it open (T94): the preview plays the opening screen into the page.
  const [openingRun, setOpeningRun] = React.useState(0);
  const [examples, setExamples] = useExamplesSwitch();
  const watchOpening = React.useCallback(() => setOpeningRun((n) => n + 1), []);
  // The opening screen exists only in the installed phone app, so its part shows on Phone; picking Laptop
  // leaves the part.
  const shownDevice: PreviewDevice = selected === 'opening' ? 'phone' : device;
  const pickDevice = (next: PreviewDevice) => {
    setDevice(next);
    if (next !== 'phone' && selected === 'opening') setSelected(null);
  };
  const { update } = editor;
  const moveCover = React.useCallback(
    (y: number) =>
      update(
        (c) => (c.look.cover ? { ...c, look: { ...c.look, cover: { ...c.look.cover, y } } } : c),
        'cover-move',
      ),
    [update],
  );
  const typeBanner = React.useCallback(
    (index: number, field: BannerTextField, value: string) =>
      update((c) => withBannerText(c, index, field, value), bannerTextKey(index, field)),
    [update],
  );
  const stampsOn = shopNow ? shopNow.storefront.stampCard.status !== 'off' : true;
  const pages = previewPages(shop.kind, stampsOn);
  const openSheet = (next: 'list' | 'pages') =>
    setSheet((current) => (current === next ? null : next));

  const panelProps = {
    content: editor.content,
    update: editor.update,
    shop: shopNow,
    catalogName,
    phone,
    showBanner,
    watchOpening,
    onSelect: select,
    onPage: openPage,
    live: host,
  };
  // Goes where the owner was going; the panel starts fresh if it stays open.
  const leave = () => {
    const next = leaving;
    setLeaving(null);
    setPanelKey((n) => n + 1);
    if (blocker.status === 'blocked') blocker.proceed();
    else next?.go();
  };
  const count = editor.changes.length;
  const canPublish = count > 0 && editor.online && editor.status !== 'conflict';

  const preview = (
    <PreviewFrame
      slug={shop.slug}
      device={phone ? 'phone' : shownDevice}
      content={editor.content}
      selected={selected}
      hovered={hovered}
      banner={banner}
      onSelect={select}
      page={page}
      onPage={openPage}
      onText={typeBanner}
      onCover={moveCover}
      live={live}
      selectTick={selectTick}
      openingRun={openingRun}
      examples={examples}
      bare={phone}
    />
  );

  const list = (onDone?: () => void) => (
    <PartsList
      content={editor.content}
      shop={shopNow}
      selected={selected}
      onSelect={select}
      onHover={setHovered}
      update={editor.update}
      examples={examples}
      onExamples={setExamples}
      onDone={onDone}
    />
  );

  return (
    <div className="flex h-dvh flex-col bg-background">
      <EditorTopBar
        status={editor.status}
        count={count}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onUndo={editor.undo}
        onRedo={editor.redo}
        device={shownDevice}
        onDevice={pickDevice}
        compact={phone}
        shopLink={shopLink}
        canDiscard={!sameContent(editor.content, editor.published)}
        onDiscard={() => setDiscardOpen(true)}
        canPublish={canPublish}
        onPublish={() => setPublishOpen(true)}
        pages={phone ? undefined : <PagesToggle pages={pages} page={page} onPage={openPage} />}
      />

      {editor.status === 'conflict' || !editor.online ? (
        <div className="shrink-0 border-b border-border p-2 md:px-3">
          {editor.status === 'conflict' ? (
            <Notice
              tone="error"
              icon={<CircleAlertIcon className="size-4" />}
              action={
                <div className="flex w-full gap-2 sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-11 flex-1 md:h-8"
                    onClick={() => void editor.keepMine()}
                  >
                    {W.conflict.keepMine}
                  </Button>
                  <Button className="h-11 flex-1 md:h-8" onClick={() => void editor.loadNewer()}>
                    {W.conflict.loadNewer}
                  </Button>
                </div>
              }
            >
              <p className="text-sm">{W.conflict.text}</p>
            </Notice>
          ) : (
            <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
              <p className="text-sm">{W.offline}</p>
            </Notice>
          )}
        </div>
      ) : null}

      {phone ? (
        <>
          <div ref={area} className="flex min-h-0 flex-1 flex-col">
            <main className="relative min-h-0 flex-1">
              {preview}
              {sheet === null ? (
                <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-2 rounded-full bg-card px-4 py-2.5 text-sm font-semibold text-foreground shadow-lg">
                  <PencilIcon className="size-4" aria-hidden />
                  {W.phone.tapHint}
                </p>
              ) : null}
            </main>
            {/* Docked under the preview, never over it, so the page stays in sight while the owner types. */}
            {sheet ? (
              <PhoneSheet
                area={area}
                snap={snap}
                onSnap={setSnap}
                onClose={closeSheet}
                onBack={sheet === 'part' ? () => guard(() => setSheet('list')) : undefined}
                label={
                  sheet === 'pages'
                    ? W.pages.title
                    : sheet === 'part' && selected
                      ? W.sections[selected]
                      : W.list.title
                }
              >
                {sheet === 'part' && selected ? (
                  <PartPanel
                    key={`${selected}-${panelKey}`}
                    {...panelProps}
                    section={selected}
                    onBack={() => guard(() => setSheet('list'))}
                    onDone={closeSheet}
                  />
                ) : sheet === 'pages' ? (
                  <ScrollHint className="touch-pan-y">
                    <PagesList
                      pages={pages}
                      page={page}
                      onPage={(next) => {
                        openPage(next);
                        setSheet(null);
                      }}
                    />
                  </ScrollHint>
                ) : (
                  list(() => setSheet(null))
                )}
              </PhoneSheet>
            ) : null}
          </div>
          {/* A part has the whole width under the preview; its own Save or Done takes the dock's place (T209). */}
          <nav
            aria-label={W.title}
            className={cn(
              'grid shrink-0 grid-cols-4 gap-1.5 border-t border-border bg-card px-2 pt-1.5 pb-safe',
              sheet === 'part' && 'hidden',
            )}
          >
            <DockButton
              icon={<ListIcon />}
              label={W.phone.sections}
              active={sheet === 'list'}
              onClick={() => openSheet('list')}
            />
            <DockButton
              icon={<PaletteIcon />}
              label={W.phone.style}
              active={false}
              onClick={() => select(isStylePart(selected) && selected ? selected : 'colours')}
            />
            <DockButton
              icon={<LayersIcon />}
              label={W.phone.pages}
              active={sheet === 'pages'}
              onClick={() => openSheet('pages')}
            />
            <Button
              className="h-14 flex-col gap-0.5 rounded-xl text-xs font-semibold"
              disabled={!canPublish}
              aria-label={count > 0 ? W.bar.publishCount(count) : W.bar.publish}
              onClick={() => setPublishOpen(true)}
            >
              <SendIcon />
              {count > 0 ? W.bar.publishShort(count) : W.bar.publish}
            </Button>
          </nav>
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-80 shrink-0 flex-col border-r border-border bg-card lg:w-72">
            {formFactor === 'tablet' && selected ? (
              <PartPanel
                key={`${selected}-${panelKey}`}
                {...panelProps}
                section={selected}
                onBack={closePart}
              />
            ) : (
              list()
            )}
          </aside>
          <main className="flex min-w-0 flex-1 bg-muted p-4">{preview}</main>
          {formFactor === 'desktop' ? (
            <aside className="flex w-88 shrink-0 flex-col border-l border-border bg-card xl:w-100">
              {selected ? (
                <PartPanel
                  key={`${selected}-${panelKey}`}
                  {...panelProps}
                  section={selected}
                  onClose={closePart}
                />
              ) : (
                <StartPanel content={editor.content} shop={shopNow} onSelect={select} />
              )}
            </aside>
          ) : null}
        </div>
      )}

      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        changes={editor.changes}
        published={editor.published}
        draft={editor.content}
        onUndo={(change) => update((c) => undoChange(editor.published, c, change))}
        onSee={() => {
          setPublishOpen(false);
          guard(() => {
            setSelected(null);
            setSheet(null);
            setPage('home');
          });
        }}
        onPublish={editor.publish}
      />
      <UnsavedDialog
        part={edit && (leaving || blocker.status === 'blocked') ? edit.part : null}
        onSave={async () => {
          const ok = edit ? await edit.save() : true;
          if (ok) leave();
          return ok;
        }}
        onDrop={leave}
        onKeep={() => {
          setLeaving(null);
          if (blocker.status === 'blocked') blocker.reset();
          setSelectTick((n) => n + 1);
        }}
      />
      <DiscardDialog open={discardOpen} onOpenChange={setDiscardOpen} onDiscard={editor.discard} />
    </div>
  );
}
