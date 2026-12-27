import * as React from 'react';
import { CircleDashedIcon, HandIcon, ListChecksIcon, ListPlusIcon } from 'lucide-react';
import { catalogWords, errorWords, type OwnerOptionGroup } from '@smartapp/core';
import {
  errorCodeOf,
  useOwnerItems,
  useOwnerOptionGroups,
  useRemoveOptionGroup,
  useSaveItem,
  useSaveOptionGroup,
} from '@smartapp/data';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import type { Tile } from '@/app/pro/tiles';
import { useShop } from '@/app/shop';
import { AddOnSheet } from '../add-on-sheet.js';
import { ChoicesPage } from '../choices-page.js';
import { DeleteSet } from '../delete-set.js';
import { useDeleted, type Deleted } from '../deleted.js';
import {
  addOnSets,
  readyAddOns,
  readyAsGroup,
  withAddOns,
  type ChoiceSet,
  type ReadySet,
} from '../sets.js';

type Show = 'all' | 'must' | 'may' | 'unused';

/** Menu › Add-ons: extras a customer picks on an item. */
export function CatalogAddOnsScreen() {
  const { kind } = useShop();
  const groups = useOwnerOptionGroups();
  const items = useOwnerItems();
  const saveGroup = useSaveOptionGroup();
  const removeGroup = useRemoveOptionGroup();
  const saveItem = useSaveItem();
  const deleting = useAsyncAction();
  const allGone = useDeleted((s) => s.gone);
  const { put, take } = useDeleted.getState();
  const gone = allGone.filter((d) => d.kind === 'add-on');
  // What the sheet edits: a group, a new one, or nothing.
  const [editing, setEditing] = React.useState<OwnerOptionGroup | 'new' | null>(null);
  const [asking, setAsking] = React.useState<ChoiceSet | null>(null);
  const [fresh, setFresh] = React.useState<string | null>(null);

  const list = groups.data ?? [];
  const sets = addOnSets(list, items.data ?? []);
  const fail = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });

  const add = async (ready: ReadySet) => {
    try {
      const saved = await saveGroup.mutateAsync(readyAsGroup(ready));
      setFresh(saved.id);
      notify({
        title: `${ready.name} added`,
        description: 'Next, choose the items it goes on.',
        tone: 'success',
        action: { label: 'Choose items', onClick: () => setEditing(saved) },
      });
    } catch (err: unknown) {
      fail(err);
    }
  };

  const copy = async (set: ChoiceSet) => {
    const group = list.find((g) => g.id === set.id);
    if (!group) return;
    try {
      const saved = await saveGroup.mutateAsync({
        name: catalogWords.groupCopyName(group.name).slice(0, 40),
        min: group.min,
        max: group.max,
        options: group.options.map(({ name, priceDelta, isDefault, soldOut }) => ({
          name,
          priceDelta,
          isDefault,
          soldOut,
        })),
      });
      setFresh(saved.id);
      notify({ title: catalogWords.groupCopied(group.name), tone: 'success' });
    } catch (err: unknown) {
      fail(err);
    }
  };

  /** Back in the shop with its options and prices, and on the same items as before. */
  const putBack = async (deleted: Deleted) => {
    const { set } = deleted;
    try {
      const saved = await saveGroup.mutateAsync({
        name: set.name,
        min: set.min,
        max: Math.max(1, set.max),
        options: set.options.map((o) => ({
          name: o.name,
          priceDelta: o.plus ?? 0,
          isDefault: false,
          soldOut: o.soldOut,
        })),
      });
      const now = items.data ?? [];
      await Promise.all(
        set.items.map((was) => {
          const item = now.find((i) => i.id === was.id);
          if (!item) return null;
          const ids = item.optionGroupIds.filter((id) => id !== set.id);
          return saveItem.mutateAsync({ id: item.id, draft: withAddOns(item, [...ids, saved.id]) });
        }),
      );
      take(set.id);
      setFresh(saved.id);
      notify({ title: `${set.name} is back`, tone: 'success' });
    } catch (err: unknown) {
      fail(err);
    }
  };

  const remove = async (set: ChoiceSet) => {
    try {
      await deleting.run(() => removeGroup.mutateAsync({ id: set.id }));
      put('add-on', set);
      setAsking(null);
      notify({
        title: `${set.name} deleted`,
        description: 'It waits in Recently deleted.',
        tone: 'success',
        action: {
          label: 'Undo',
          onClick: () => void putBack({ kind: 'add-on', set, at: Date.now() }),
        },
      });
    } catch (err: unknown) {
      setAsking(null);
      fail(err);
    }
  };

  const count = (show: Show) => sets.filter((s) => inTile(s, show)).length;
  const tiles: Tile<Show>[] = [
    {
      id: 'all',
      icon: ListPlusIcon,
      tone: 'bg-primary text-primary-foreground',
      label: 'All',
      value: String(count('all')),
    },
    {
      id: 'must',
      icon: ListChecksIcon,
      tone: 'bg-chart-2/15 text-chart-2',
      label: 'Must pick',
      value: String(count('must')),
    },
    {
      id: 'may',
      icon: HandIcon,
      tone: 'bg-success-soft text-success-text',
      label: 'Up to them',
      value: String(count('may')),
    },
    {
      id: 'unused',
      icon: CircleDashedIcon,
      tone: 'bg-muted text-muted-foreground',
      label: 'Not used',
      value: String(count('unused')),
    },
  ];

  return (
    <>
      <ChoicesPage<Show>
        sets={sets}
        items={items.data ?? []}
        loading={groups.isPending || items.isPending}
        error={groups.error}
        onRetry={() => void groups.refetch()}
        addLabel="Add an add-on"
        introTitle="Small extras, bigger orders"
        introLine="Cheese, sauce, a drink, gift wrap. Make it once, then put it on any item."
        putHint={null}
        rule
        tiles={tiles}
        inTile={inTile}
        first="all"
        ready={readyAddOns(kind)}
        gone={gone}
        busy={saveGroup.isPending}
        freshId={fresh}
        onNew={() => setEditing('new')}
        onEdit={(id) => setEditing(list.find((g) => g.id === id) ?? null)}
        onCopy={(set) => void copy(set)}
        // Nothing uses it: gone in one tap, back in one tap.
        onDelete={(set) => (set.items.length > 0 ? setAsking(set) : void remove(set))}
        onAddReady={(ready) => void add(ready)}
        onPutBack={(deleted) => void putBack(deleted)}
      />
      <AddOnSheet
        open={editing !== null}
        onOpenChange={(o) => (o ? undefined : setEditing(null))}
        group={editing === 'new' ? null : editing}
        onSaved={(saved) => setFresh(saved.id)}
        onDeleted={(id) => {
          const set = sets.find((s) => s.id === id);
          if (set) put('add-on', set);
        }}
      />
      <DeleteSet
        set={asking}
        effect={(set) =>
          set.items.length === 1 ? '1 item loses it.' : `${set.items.length} items lose it.`
        }
        status={deleting.status}
        onDelete={() => (asking ? void remove(asking) : undefined)}
        onClose={() => setAsking(null)}
      />
    </>
  );
}

function inTile(set: ChoiceSet, show: Show): boolean {
  if (show === 'must') return set.min > 0;
  if (show === 'may') return set.min === 0;
  if (show === 'unused') return set.items.length === 0;
  return true;
}
