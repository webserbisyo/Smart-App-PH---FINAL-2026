import * as React from 'react';
import { PlusIcon, SparklesIcon } from 'lucide-react';
import {
  CATEGORY_DEFAULTS,
  catalogWords,
  errorWords,
  startWords,
  type Category,
  type CategoryDefault,
  type CategoryIconStyle,
} from '@smartapp/core';
import { errorCodeOf, useSaveCategory } from '@smartapp/data';
import { Spinner } from '@smartapp/ui/components/spinner';
import { notify } from '@smartapp/ui/compositions/notify';
import { CategoryMark } from '@/app/catalog/category-mark';
import { useShop } from '@/app/shop';

/** The usual groups of a shop like this one. One tap adds it, icon and all; the rest stay to pick from. */
export function ReadyCategories({
  categories,
  iconStyle: style,
  disabled,
  onAdded,
}: {
  categories: readonly Category[];
  iconStyle: CategoryIconStyle;
  disabled: boolean;
  onAdded: (id: string) => void;
}) {
  const { kind } = useShop();
  const save = useSaveCategory();
  const [adding, setAdding] = React.useState<string | null>(null);
  const left = CATEGORY_DEFAULTS[kind].filter((d) => !categories.some((c) => c.name === d.name));
  if (left.length === 0) return null;

  const add = async (ready: CategoryDefault) => {
    setAdding(ready.name);
    try {
      const saved = await save.mutateAsync({
        name: ready.name,
        icon: { kind: 'fluent', key: ready.icon, style },
      });
      notify({ title: catalogWords.savedToast(saved.name), tone: 'success' });
      onAdded(saved.id);
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    } finally {
      setAdding(null);
    }
  };

  return (
    <section aria-labelledby="ready-groups" className="flex flex-col gap-2.5">
      <h2 id="ready-groups" className="flex items-center gap-2 text-base font-bold">
        <SparklesIcon aria-hidden="true" className="size-5 text-highlight" />
        {startWords.categories.ready}
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {left.map((r) => (
          <li key={r.name}>
            <button
              type="button"
              aria-label={catalogWords.addNamed(r.name)}
              disabled={disabled || adding !== null}
              onClick={() => void add(r)}
              className="flex min-h-18 w-full items-center gap-3 rounded-2xl border border-dashed bg-card p-3 text-left transition-colors outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <CategoryMark icon={{ kind: 'fluent', key: r.icon, style }} size="lg" />
              <span className="min-w-0 flex-1 text-sm font-bold">{r.name}</span>
              {adding === r.name ? (
                <Spinner className="size-5 shrink-0 text-primary" />
              ) : (
                <PlusIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
