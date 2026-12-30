import * as React from 'react';
import { CircleDashedIcon, HandIcon, ListChecksIcon, ListPlusIcon } from 'lucide-react';
import { catalogWords, choiceWords, errorWords, type OwnerOptionGroup } from '@smartapp/core';
import {
  errorCodeOf,
  useDeletedSets,
  useOwnerItems,
  useOwnerOptionGroups,
  usePutBackSet,
  useRemoveOptionGroup,
  useSaveOptionGroup,
} from '@smartapp/data';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import type { Tile } from '@/app/number-tiles';
import { useShop } from '@/app/shop';
import { AddOnSheet } from '../add-on-sheet.js';
import { ChoicesPage } from '../choices-page.js';
import { DeleteSet } from '../delete-set.js';
import { addOnSets, readyAddOns, readyAsGroup, type ChoiceSet, type ReadySet } from '../sets.js';

const W = choiceWords;

type Show = 'all' | 'must' | 'may' | 'unused';

/** Menu › Add-ons: extras a customer picks on an item. */
export function CatalogAddOnsScreen() {
  const { kind } = useShop();
  const groups = useOwnerOptionGroups();
  const items = useOwnerItems();
  const saveGroup = useSaveOptionGroup();
  const removeGroup = useRemoveOptionGroup();
  const deleted = useDeletedSets();
  const putBack = usePutBackSet();
  const deleting = useAsyncAction();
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
        title: W.ready.added(ready.name),
        description: W.ready.addedAddOn,
        tone: 'success',
        action: { label: W.ready.chooseItems, onClick: () => setEditing(saved) },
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

  /** The same add-on again, with its options and prices, on the items that still have a place for it. */
  const back = async ({ id, name }: Pick<ChoiceSet, 'id' | 'name'>) => {
    try {
      const { missed } = await putBack.mutateAsync({ id });
      setFresh(id);
      if (missed > 0) notify({ title: W.remove.backPart(name, missed), tone: 'info' });
      else notify({ title: W.remove.back(name), tone: 'success' });
    } catch (err: unknown) {
      fail(err);
    }
  };

  const remove = async (set: ChoiceSet) => {
    try {
      await deleting.run(() => removeGroup.mutateAsync({ id: set.id }));
      setAsking(null);
      notify({
        title: W.remove.done(set.name),
        description: W.remove.waits,
        tone: 'success',
        action: { label: W.remove.undo, onClick: () => void back(set) },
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
      label: W.tiles.all,
      value: String(count('all')),
    },
    {
      id: 'must',
      icon: ListChecksIcon,
      tone: 'bg-chart-2/15 text-chart-2',
      label: W.tiles.must,
      value: String(count('must')),
    },
    {
      id: 'may',
      icon: HandIcon,
      tone: 'bg-success-soft text-success-text',
      label: W.tiles.may,
      value: String(count('may')),
    },
    {
      id: 'unused',
      icon: CircleDashedIcon,
      tone: 'bg-muted text-muted-foreground',
      label: W.tiles.unused,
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
        addLabel={W.add.addOn}
        introTitle={W.intro.addOn.title}
        introLine={W.intro.addOn.line}
        putHint={null}
        rule
        tiles={tiles}
        inTile={inTile}
        first="all"
        ready={readyAddOns(kind)}
        gone={(deleted.data ?? []).filter((d) => d.kind === 'add_on')}
        busy={saveGroup.isPending || putBack.isPending}
        freshId={fresh}
        onNew={() => setEditing('new')}
        onEdit={(id) => setEditing(list.find((g) => g.id === id) ?? null)}
        onCopy={(set) => void copy(set)}
        // Nothing uses it: gone in one tap, back in one tap.
        onDelete={(set) => (set.items.length > 0 ? setAsking(set) : void remove(set))}
        onAddReady={(ready) => void add(ready)}
        onPutBack={(d) => void back(d)}
      />
      <AddOnSheet
        open={editing !== null}
        onOpenChange={(o) => (o ? undefined : setEditing(null))}
        group={editing === 'new' ? null : editing}
        onSaved={(saved) => setFresh(saved.id)}
      />
      <DeleteSet
        set={asking}
        effect={(set) => W.remove.addOnUsed(set.items.length)}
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
