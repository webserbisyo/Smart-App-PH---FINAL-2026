import * as React from 'react';
import { CircleCheckIcon, CircleDashedIcon, LayersIcon } from 'lucide-react';
import {
  catalogWords,
  choiceWords,
  errorWords,
  VARIANT_LIMITS,
  type OwnerVariantTemplate,
} from '@smartapp/core';
import {
  errorCodeOf,
  useDeletedSets,
  useOwnerItems,
  useOwnerVariantTemplates,
  usePutBackSet,
  useRemoveVariantTemplate,
  useSaveVariantTemplate,
} from '@smartapp/data';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import type { Tile } from '@/app/number-tiles';
import { useShop } from '@/app/shop';
import { ChoicesPage } from '../choices-page.js';
import { DeleteSet } from '../delete-set.js';
import { readyVariants, variantSets, type ChoiceSet, type ReadySet } from '../sets.js';
import { VariantTemplateSheet } from '../variant-template-sheet.js';

const W = choiceWords;

type Show = 'all' | 'used' | 'unused';

/** Menu › Variants: sizes, colours and other versions of the same item. */
export function CatalogVariantsScreen() {
  const { kind } = useShop();
  const templates = useOwnerVariantTemplates();
  const items = useOwnerItems();
  const save = useSaveVariantTemplate();
  const removeTemplate = useRemoveVariantTemplate();
  const deleted = useDeletedSets();
  const putBack = usePutBackSet();
  const deleting = useAsyncAction();
  const [editing, setEditing] = React.useState<OwnerVariantTemplate | 'new' | null>(null);
  const [asking, setAsking] = React.useState<ChoiceSet | null>(null);
  const [fresh, setFresh] = React.useState<string | null>(null);

  const list = templates.data ?? [];
  const sets = variantSets(list, items.data ?? []);
  const fail = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });

  /** Saves a set of names as a variant; false when it could not (the shop has the most it can keep). */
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
        title: W.ready.added(ready.name),
        description: W.ready.addedVariant,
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

  /** The same variant again, behind the items whose sizes did not change since. */
  const back = async ({ id, name }: Pick<ChoiceSet, 'id' | 'name'>) => {
    if (list.length >= VARIANT_LIMITS.templates) {
      notify({ title: catalogWords.variantLimit, tone: 'error' });
      return;
    }
    try {
      const { missed } = await putBack.mutateAsync({ id });
      setFresh(id);
      if (missed > 0) notify({ title: W.remove.backPartVariant(name, missed), tone: 'info' });
      else notify({ title: W.remove.back(name), tone: 'success' });
    } catch (err: unknown) {
      fail(err);
    }
  };

  const remove = async (set: ChoiceSet) => {
    try {
      await deleting.run(() => removeTemplate.mutateAsync({ id: set.id }));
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

  const used = sets.filter((s) => s.items.length > 0).length;
  const tiles: Tile<Show>[] = [
    {
      id: 'all',
      icon: LayersIcon,
      tone: 'bg-primary text-primary-foreground',
      label: W.tiles.all,
      value: String(sets.length),
    },
    {
      id: 'used',
      icon: CircleCheckIcon,
      tone: 'bg-success-soft text-success-text',
      label: W.tiles.used,
      value: String(used),
    },
    {
      id: 'unused',
      icon: CircleDashedIcon,
      tone: 'bg-muted text-muted-foreground',
      label: W.tiles.unused,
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
        addLabel={W.add.variant}
        introTitle={W.intro.variant.title}
        introLine={W.intro.variant.line}
        putHint={<p className="text-sm text-muted-foreground">{W.variantHint}</p>}
        rule={false}
        tiles={tiles}
        inTile={(set, show) => show === 'all' || (show === 'used') === set.items.length > 0}
        first="all"
        ready={readyVariants(kind)}
        gone={(deleted.data ?? []).filter((d) => d.kind === 'variant')}
        busy={save.isPending || putBack.isPending}
        freshId={fresh}
        onNew={() => setEditing('new')}
        onEdit={(id) => setEditing(list.find((t) => t.id === id) ?? null)}
        onCopy={(set) => void copy(set)}
        onDelete={(set) => (set.items.length > 0 ? setAsking(set) : void remove(set))}
        onAddReady={(ready) => void add(ready)}
        onPutBack={(d) => void back(d)}
      />
      <VariantTemplateSheet
        open={editing !== null}
        onOpenChange={(o) => (o ? undefined : setEditing(null))}
        template={editing === 'new' ? null : editing}
        onSaved={({ result }) => setFresh(result.template.id)}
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
