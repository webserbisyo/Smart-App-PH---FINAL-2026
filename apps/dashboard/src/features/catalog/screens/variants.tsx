import * as React from 'react';
import { CircleCheckIcon, CircleDashedIcon, LayersIcon } from 'lucide-react';
import {
  catalogWords,
  errorWords,
  VARIANT_LIMITS,
  type OwnerVariantTemplate,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOwnerItems,
  useOwnerVariantTemplates,
  useRemoveVariantTemplate,
  useSaveVariantTemplate,
} from '@smartapp/data';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import type { Tile } from '@/app/pro/tiles';
import { useShop } from '@/app/shop';
import { ChoicesPage } from '../choices-page.js';
import { DeleteSet } from '../delete-set.js';
import { useDeleted, type Deleted } from '../deleted.js';
import { readyVariants, variantSets, type ChoiceSet, type ReadySet } from '../sets.js';
import { VariantTemplateSheet } from '../variant-template-sheet.js';

type Show = 'all' | 'used' | 'unused';

/** Menu › Variants: sizes, colours and other versions of the same item. */
export function CatalogVariantsScreen() {
  const { kind } = useShop();
  const templates = useOwnerVariantTemplates();
  const items = useOwnerItems();
  const save = useSaveVariantTemplate();
  const removeTemplate = useRemoveVariantTemplate();
  const deleting = useAsyncAction();
  const allGone = useDeleted((s) => s.gone);
  const { put, take } = useDeleted.getState();
  const gone = allGone.filter((d) => d.kind === 'variant');
  const [editing, setEditing] = React.useState<OwnerVariantTemplate | 'new' | null>(null);
  const [asking, setAsking] = React.useState<ChoiceSet | null>(null);
  const [fresh, setFresh] = React.useState<string | null>(null);

  const list = templates.data ?? [];
  const sets = variantSets(list, items.data ?? []);
  const fail = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });

  /** Saves a set of names as a variant; null when the shop has the most it can keep. */
  const make = async (name: string, options: readonly string[]) => {
    if (list.length >= VARIANT_LIMITS.templates) {
      notify({ title: catalogWords.variantLimit, tone: 'error' });
      return false;
    }
    try {
      const { template } = await save.mutateAsync({
        draft: { name, options: options.map((o) => ({ name: o })) },
        applyToItems: false,
      });
      setFresh(template.id);
      return true;
    } catch (err: unknown) {
      fail(err);
      return false;
    }
  };

  const add = async (ready: ReadySet) => {
    const ok = await make(
      ready.name,
      ready.options.map((o) => o.name),
    );
    if (ok)
      notify({
        title: `${ready.name} added`,
        description: 'Pick it on any item, then set the prices there.',
        tone: 'success',
      });
  };

  const copy = async (set: ChoiceSet) => {
    const name = catalogWords.variantCopyName(set.name).slice(0, VARIANT_LIMITS.nameLength);
    const ok = await make(
      name,
      set.options.map((o) => o.name),
    );
    if (ok) notify({ title: catalogWords.variantCopied(set.name), tone: 'success' });
  };

  const putBack = async ({ set }: Deleted) => {
    const ok = await make(
      set.name,
      set.options.map((o) => o.name),
    );
    if (!ok) return;
    take(set.id);
    notify({ title: `${set.name} is back`, tone: 'success' });
  };

  const remove = async (set: ChoiceSet) => {
    try {
      await deleting.run(() => removeTemplate.mutateAsync({ id: set.id }));
      put('variant', set);
      setAsking(null);
      notify({
        title: `${set.name} deleted`,
        description: 'It waits in Recently deleted.',
        tone: 'success',
        action: {
          label: 'Undo',
          onClick: () => void putBack({ kind: 'variant', set, at: Date.now() }),
        },
      });
    } catch (err: unknown) {
      setAsking(null);
      fail(err);
    }
  };

  const used = sets.filter((s) => s.items.length > 0).length;
  const tiles: Tile<Show>[] = [
    {
      id: 'all',
      icon: LayersIcon,
      tone: 'bg-primary text-primary-foreground',
      label: 'All',
      value: String(sets.length),
    },
    {
      id: 'used',
      icon: CircleCheckIcon,
      tone: 'bg-success-soft text-success-text',
      label: 'On items',
      value: String(used),
    },
    {
      id: 'unused',
      icon: CircleDashedIcon,
      tone: 'bg-muted text-muted-foreground',
      label: 'Not used',
      value: String(sets.length - used),
    },
  ];

  return (
    <>
      <ChoicesPage<Show>
        sets={sets}
        items={items.data ?? []}
        loading={templates.isPending || items.isPending}
        error={templates.error}
        onRetry={() => void templates.refetch()}
        addLabel="Add a variant"
        introTitle="One item, many sizes"
        introLine="Small or large, hot or iced, black or white. Make it once, then pick it on any item."
        putHint={
          <p className="text-sm text-muted-foreground">
            To use it on an item, open the item and tap Variants. Each item keeps its own prices.
          </p>
        }
        rule={false}
        tiles={tiles}
        inTile={(set, show) => show === 'all' || (show === 'used') === set.items.length > 0}
        first="all"
        ready={readyVariants(kind)}
        gone={gone}
        busy={save.isPending}
        freshId={fresh}
        onNew={() => setEditing('new')}
        onEdit={(id) => setEditing(list.find((t) => t.id === id) ?? null)}
        onCopy={(set) => void copy(set)}
        onDelete={(set) => (set.items.length > 0 ? setAsking(set) : void remove(set))}
        onAddReady={(ready) => void add(ready)}
        onPutBack={(deleted) => void putBack(deleted)}
      />
      <VariantTemplateSheet
        open={editing !== null}
        onOpenChange={(o) => (o ? undefined : setEditing(null))}
        template={editing === 'new' ? null : editing}
        onSaved={({ result }) => setFresh(result.template.id)}
        onDeleted={(deleted) => {
          const set = sets.find((s) => s.id === deleted.id);
          if (set) put('variant', set);
        }}
      />
      <DeleteSet
        set={asking}
        effect={(set) => catalogWords.deleteVariantUsed(set.items.length, set.name)}
        status={deleting.status}
        onDelete={() => (asking ? void remove(asking) : undefined)}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
