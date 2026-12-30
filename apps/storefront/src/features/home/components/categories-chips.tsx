import Link from 'next/link';
import { words, type Category } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { CategoryCircle } from '@smartapp/ui/compositions/category-circle';

export interface CategoriesChipsProps {
  slug: string;
  categories: readonly Category[];
}

// Round category pictures with labels (one thin edge, T251); a tap jumps to that category on the menu.
export function CategoriesChips({ slug, categories }: CategoriesChipsProps) {
  if (categories.length === 0) return null;
  const sorted = [...categories].sort((a, b) => a.sort - b.sort);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold tracking-tight">
        {words.storefrontShell.home.categories}
      </h2>
      <Scroller orientation="horizontal" className="-mx-4 scrollbar-row w-auto px-4">
        <ul className="flex gap-3 pb-1">
          {sorted.map((cat) => (
            <li key={cat.id} className="shrink-0">
              <Link
                href={`/${slug}/menu?cat=${cat.id}`}
                className="flex w-20 pressable flex-col items-center gap-2 rounded-xl py-1 text-center text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CategoryCircle icon={cat.icon} size="lg" />
                <span className="line-clamp-2 w-full break-words">{cat.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Scroller>
    </section>
  );
}
