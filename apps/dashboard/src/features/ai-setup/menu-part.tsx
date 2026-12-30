import * as React from 'react';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  HelpCircleIcon,
  ListPlusIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchXIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import {
  aiSetupWords,
  formatPeso,
  guessIconKey,
  sameNameKey,
  versionCount,
  type AiItem,
} from '@smartapp/core';
import { useOwnerItems } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Label } from '@smartapp/ui/components/label';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { BigSwitch } from '@smartapp/ui/compositions/big-switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { CategoryMark } from '@/app/catalog/category-mark';
import { ChoiceChips } from '@/app/choice-chips';
import { Notice } from '@/app/notice';
import { PageEmpty } from '@/app/page-state';
import { PesoInput } from '@/app/peso-input';
import { useMediaQuery } from '@/app/use-media-query';
import { itemStateOf, needsYou, type DraftApi, type ItemState, type SetupDraft } from './draft.js';
import { ItemEditor, uniqueNames } from './item-editor.js';
import { ItemFace } from './item-face.js';
import { PriceRows } from './price-rows.js';

const M = aiSetupWords.menu;
const I = aiSetupWords.item;
const FILTERS = ['all', 'ask', 'same'] as const;
type Filter = (typeof FILTERS)[number];
type Open = { kind: 'item'; id: string } | { kind: 'group'; at: number };

/**
 * The menu as it was read (T254): grouped like the shop's own menu, what needs an answer first, and the open
 * item beside the list on a laptop or over it on a phone.
 */
export function MenuPart({ draft, api }: { draft: SetupDraft; api: DraftApi }) {
  const { data: shopItems = [] } = useOwnerItems();
  const wide = useMediaQuery('(min-width: 1024px)');
  const [filter, setFilter] = React.useState<Filter>('all');
  const { items, categories, addOns } = draft.reading;
  const rows = items.map((item) => ({ item, state: itemStateOf(item, draft, shopItems) }));
  const waiting = rows.filter((r) => needsYou(r.state));
  const [open, setOpen] = React.useState<Open | null>(() => {
    const first = waiting[0] ?? rows[0];
    return wide && first ? { kind: 'item', id: first.item.id } : null;
  });

  const isSame = (s: ItemState) => s.kind === 'same' || s.kind === 'update' || s.kind === 'skip';
  const counts = {
    all: rows.length,
    ask: waiting.length,
    same: rows.filter((r) => isSame(r.state)).length,
  };
  const shown = rows.filter((r) =>
    filter === 'all' ? true : filter === 'ask' ? needsYou(r.state) : isSame(r.state),
  );
  const groups = uniqueNames([...categories.map((c) => c.name), ...items.map((i) => i.category)])
    .map((name) => ({
      name,
      icon:
        categories.find((c) => sameNameKey(c.name) === sameNameKey(name))?.icon ??
        guessIconKey(name) ??
        'other',
      rows: shown.filter((r) => sameNameKey(r.item.category) === sameNameKey(name)),
    }))
    .filter((g) => g.rows.length > 0);

  const current = open?.kind === 'item' ? rows.find((r) => r.item.id === open.id) : undefined;
  const group = open?.kind === 'group' ? addOns[open.at] : undefined;
  const next = waiting.find((r) => r.item.id !== current?.item.id);
  const setItem = (id: string, patch: Partial<AiItem>) =>
    api.edit('menu', (r) => ({
      ...r,
      items: r.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));

  const add = () => {
    const id = `new-${crypto.randomUUID()}`;
    api.edit('menu', (r) => ({
      ...r,
      items: [
        ...r.items,
        {
          id,
          name: M.newItem,
          description: null,
          category: current?.item.category ?? r.items[0]?.category ?? 'Menu',
          price: null,
          choices: [],
          addOns: [],
          icon: current?.item.icon ?? 'other',
          photo: null,
          ask: null,
        },
      ],
    }));
    setFilter('all');
    setOpen({ kind: 'item', id });
  };
  const remove = (item: AiItem) => {
    const at = items.findIndex((i) => i.id === item.id);
    api.edit('menu', (r) => ({ ...r, items: r.items.filter((i) => i.id !== item.id) }));
    const after = next ?? rows.find((r) => r.item.id !== item.id);
    setOpen(wide && after ? { kind: 'item', id: after.item.id } : null);
    notify({
      title: M.removed(item.name),
      action: {
        label: M.undo,
        onClick: () =>
          api.edit('menu', (r) => ({
            ...r,
            items: [...r.items.slice(0, at), item, ...r.items.slice(at)],
          })),
      },
    });
  };

  const editor = current ? (
    <ItemEditor
      key={current.item.id}
      item={current.item}
      state={current.state}
      draft={draft}
      api={api}
      shopItems={shopItems}
    />
  ) : group && open?.kind === 'group' ? (
    <GroupEditor key={open.at} at={open.at} draft={draft} api={api} />
  ) : null;
  const footer = current ? (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        className="h-11 text-destructive-text md:h-9"
        onClick={() => remove(current.item)}
      >
        <Trash2Icon aria-hidden="true" />
        {M.remove}
      </Button>
      <span className="flex-1" />
      {next ? (
        <Button
          className="h-11 font-semibold md:h-9"
          onClick={() => setOpen({ kind: 'item', id: next.item.id })}
        >
          {M.next}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      ) : wide ? null : (
        <Button className="h-11 font-semibold" onClick={() => setOpen(null)}>
          {M.done}
        </Button>
      )}
    </div>
  ) : null;
  const title = current ? current.item.name || M.newItem : (group?.name ?? '');

  return (
    <div className={cn('flex gap-4', wide && 'min-h-0 flex-1')}>
      <div
        className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0 overflow-y-auto pb-4')}
      >
        {waiting.length > 0 ? (
          <Notice
            tone="warning"
            icon={<HelpCircleIcon className="size-4" />}
            action={
              <Button
                variant="outline"
                className="h-11 w-full bg-card text-foreground sm:w-auto md:h-9"
                onClick={() => {
                  const first = next ?? waiting[0];
                  if (first) setOpen({ kind: 'item', id: first.item.id });
                }}
              >
                {M.next}
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            }
          >
            <b>{M.ask(waiting.length)}.</b> {M.askLine}
          </Notice>
        ) : rows.length > 0 ? (
          <Notice tone="info" icon={<CircleCheckIcon className="size-4" />}>
            {M.ready}
          </Notice>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <ChoiceChips
            label={M.filtersLabel}
            look="segments"
            className="min-w-0 flex-1 basis-72"
            value={filter}
            onChange={setFilter}
            choices={FILTERS.map((f) => ({
              value: f,
              label: (
                <>
                  <span className="truncate">{M.filters[f]}</span>
                  <span className="text-xs tabular-nums">{counts[f]}</span>
                </>
              ),
            }))}
          />
          <Button variant="outline" className="h-11 bg-card md:h-10" onClick={add}>
            <PlusIcon aria-hidden="true" />
            {M.addItem}
          </Button>
        </div>

        {groups.length === 0 ? (
          <PageEmpty
            variant="box"
            icon={<SearchXIcon className="size-8 text-muted-foreground" />}
            title={M.empty}
            description={M.emptyLine}
          />
        ) : (
          groups.map((g) => (
            <section
              key={g.name}
              aria-label={g.name}
              className="rounded-2xl border bg-card shadow-xs"
            >
              <h2 className="flex items-center gap-2 border-b px-4 py-2.5 text-sm font-bold">
                <CategoryMark icon={g.icon} />
                <span className="min-w-0 flex-1 truncate">{g.name}</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {M.count(g.rows.length)}
                </span>
              </h2>
              <ul className="divide-y">
                {g.rows.map(({ item, state }) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    state={state}
                    open={current?.item.id === item.id}
                    onOpen={() => setOpen({ kind: 'item', id: item.id })}
                    onPrice={(price) => setItem(item.id, { price, ask: null })}
                  />
                ))}
              </ul>
            </section>
          ))
        )}

        {addOns.length > 0 && filter === 'all' ? (
          <section className="rounded-2xl border bg-card shadow-xs">
            <div className="border-b px-4 py-2.5">
              <h2 className="text-sm font-bold">{M.addOns}</h2>
              <p className="text-sm text-muted-foreground">{M.addOnsLine}</p>
            </div>
            <ul className="divide-y">
              {addOns.map((g, at) => (
                <li key={at}>
                  <button
                    type="button"
                    aria-current={open?.kind === 'group' && open.at === at ? 'true' : undefined}
                    className={cn(
                      'flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50',
                      open?.kind === 'group' && open.at === at && 'bg-primary/5',
                    )}
                    onClick={() => setOpen({ kind: 'group', at })}
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <ListPlusIcon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{g.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {g.options
                          .map((o) =>
                            o.priceDelta ? `${o.name} +${formatPeso(o.priceDelta)}` : o.name,
                          )
                          .join(', ')}
                      </span>
                    </span>
                    <ChevronRightIcon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-2 shadow-xs">
          <Label htmlFor="setup-show" className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
            <span className="font-semibold">{M.show}</span>
            <span className="font-normal text-muted-foreground">{M.showHint}</span>
          </Label>
          <BigSwitch
            id="setup-show"
            checked={draft.show}
            onCheckedChange={(show) => api.update((d) => ({ ...d, show }))}
          />
        </div>
      </div>

      {wide ? (
        <aside
          aria-label={I.label}
          className="flex w-104 shrink-0 flex-col overflow-hidden rounded-2xl border bg-popover shadow-xs 2xl:w-120"
        >
          {editor ? (
            <>
              <div className="flex items-center gap-3 border-b px-4 py-3">
                {current ? (
                  <ItemFace item={current.item} className="size-10" />
                ) : (
                  <ListPlusIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                )}
                <h2 className="min-w-0 flex-1 truncate font-bold">{title}</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={M.done}
                  onClick={() => setOpen(null)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">{editor}</div>
              {footer ? <div className="border-t px-4 py-3">{footer}</div> : null}
            </>
          ) : (
            <PageEmpty
              className="m-auto"
              icon={<ListPlusIcon className="size-8 text-muted-foreground" />}
              title={M.pick}
            />
          )}
        </aside>
      ) : (
        <ResponsiveSheet
          open={editor !== null}
          onOpenChange={(o) => (o ? undefined : setOpen(null))}
          title={title}
          footer={footer}
        >
          <div className="flex flex-col gap-5 p-4">
            {current ? (
              <div className="flex items-center gap-3">
                <ItemFace item={current.item} className="size-12" />
                <p className="min-w-0 flex-1 truncate text-lg font-bold">{title}</p>
              </div>
            ) : null}
            {editor}
          </div>
        </ResponsiveSheet>
      )}
    </div>
  );
}

function ItemRow({
  item,
  state,
  open,
  onOpen,
  onPrice,
}: {
  item: AiItem;
  state: ItemState;
  open: boolean;
  onOpen: () => void;
  onPrice: (price: number) => void;
}) {
  const versions = versionCount(item.choices);
  const line = [
    ...item.choices.map((c) => `${c.name}: ${c.values.map((v) => v.name).join(', ')}`),
    ...item.addOns,
  ].join(' · ');
  const noPrice = state.kind === 'problem' && state.problem === 'no_price';
  return (
    <li className={cn('flex items-center', open && 'bg-primary/5')}>
      <button
        type="button"
        aria-current={open ? 'true' : undefined}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={onOpen}
      >
        <ItemFace item={item} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold">{item.name || M.newItem}</span>
          {line || item.description ? (
            <span className="truncate text-sm text-muted-foreground">
              {line || item.description}
            </span>
          ) : null}
          <StateBadge state={state} />
        </span>
        {noPrice ? null : (
          <span className="flex shrink-0 flex-col items-end">
            <span className="font-bold tabular-nums">
              {item.price === null ? '' : formatPeso(item.price)}
            </span>
            {versions > 1 ? (
              <span className="text-xs text-muted-foreground">{M.versions(versions)}</span>
            ) : null}
          </span>
        )}
      </button>
      {noPrice ? <QuickPrice name={item.name} onPrice={onPrice} /> : null}
    </li>
  );
}

/** The missing price, typed right on the row; it is taken when the box is left or Enter is pressed. */
function QuickPrice({ name, onPrice }: { name: string; onPrice: (price: number) => void }) {
  const [price, setPrice] = React.useState(0);
  const take = () => {
    if (price > 0) onPrice(price);
  };
  return (
    <form
      className="w-32 shrink-0 pr-4"
      onBlur={take}
      onSubmit={(e) => {
        e.preventDefault();
        take();
      }}
    >
      <PesoInput
        aria-label={`${M.noPrice}: ${name}`}
        placeholder={I.price}
        invalid
        value={price}
        onChange={setPrice}
      />
    </form>
  );
}

function StateBadge({ state }: { state: ItemState }) {
  switch (state.kind) {
    case 'problem':
      return (
        <Badge variant="secondary" className="bg-destructive/10 text-destructive-text">
          <CircleAlertIcon aria-hidden="true" />
          {M.problems[state.problem]}
        </Badge>
      );
    case 'ask':
      return (
        <Badge variant="secondary" className="bg-warning-soft text-warning-text">
          <HelpCircleIcon aria-hidden="true" />
          {M.check}
        </Badge>
      );
    case 'same':
    case 'update':
    case 'skip':
      return (
        <Badge variant="secondary" className="bg-info-soft text-info-text">
          <RefreshCwIcon aria-hidden="true" />
          {state.kind === 'same' ? M.same : state.kind === 'update' ? M.sameUpdate : M.sameSkip}
        </Badge>
      );
    case 'new':
      return null;
  }
}

function GroupEditor({ at, draft, api }: { at: number; draft: SetupDraft; api: DraftApi }) {
  const group = draft.reading.addOns[at];
  if (!group) return null;
  // The items name their groups, so a new name goes to them too.
  const rename = (name: string) =>
    api.edit('menu', (r) => ({
      ...r,
      addOns: r.addOns.map((g, i) => (i === at ? { ...g, name } : g)),
      items: r.items.map((i) => ({
        ...i,
        addOns: i.addOns.map((a) => (a === group.name ? name : a)),
      })),
    }));
  const set = (patch: Partial<typeof group>) =>
    api.edit('menu', (r) => ({
      ...r,
      addOns: r.addOns.map((g, i) => (i === at ? { ...g, ...patch } : g)),
    }));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="group-name">{I.name}</Label>
        <Input
          id="group-name"
          value={group.name}
          maxLength={40}
          className="h-11 md:h-9"
          onChange={(e) => rename(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{M.pickHow}</p>
        <ChoiceChips
          label={M.pickHow}
          value={group.min > 0 ? 'must' : 'may'}
          choices={[
            { value: 'may', label: M.mayPick },
            { value: 'must', label: M.mustPick },
          ]}
          onChange={(v) => set({ min: v === 'must' ? 1 : 0 })}
        />
        <p className="text-sm text-muted-foreground">
          {M.pickRule(group.min, Math.min(group.max, group.options.length))}
        </p>
      </div>
      <PriceRows
        rows={group.options}
        max={20}
        nameMax={60}
        onChange={(options) => set({ options })}
      />
    </div>
  );
}
