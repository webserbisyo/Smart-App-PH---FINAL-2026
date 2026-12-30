import { Link } from '@tanstack/react-router';
import {
  NEWS_STARTERS,
  newsWords,
  type IconKey,
  type NewsStarter,
  type ShopKind,
  pointsWords,
} from '@smartapp/core';
import { CategoryMark } from '@/app/catalog/category-mark';
import { ChoiceChips } from '@/app/choice-chips';
import { useStampCard } from '@smartapp/data';

const W = newsWords.compose;

// A picture per answer, so an owner finds it without reading all six (T200).
const ICON: Record<NewsStarter, IconKey> = {
  item: 'new',
  open: 'store',
  deal: 'promo',
  ready: 'gift',
  almost: 'stamp',
  own: 'notepad',
};

// Two of them name the card, so a shop with points has its own words for those (T240).
function useStarterWords() {
  const points = Boolean(useStampCard().data?.points);
  const N = pointsWords.news;
  return {
    nameOf: (starter: NewsStarter, kind: ShopKind): string =>
      points && (starter === 'ready' || starter === 'almost')
        ? N.starters[starter]
        : W.starters[starter](kind),
    helpOf: (starter: NewsStarter): string =>
      points && starter === 'ready' ? N.starterHelp.ready : W.starterHelp[starter],
  };
}

/** The News page's first card: what they want to say, one tap away from words already filled in. */
export function StarterCard({ kind }: { kind: ShopKind }) {
  const { nameOf, helpOf } = useStarterWords();
  return (
    <section
      className="flex flex-col gap-3.5 rounded-2xl border bg-card p-4 md:p-5"
      aria-labelledby="news-ask"
    >
      <div>
        <h2 id="news-ask" className="text-lg font-bold">
          {newsWords.ask}
        </h2>
        <p className="text-sm text-muted-foreground">{newsWords.askLine}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {NEWS_STARTERS.map((starter) => (
          <li key={starter} className="min-w-0">
            <Link
              to="/members/news/new"
              search={{ starter }}
              className="flex h-full min-h-17 flex-col gap-2 rounded-2xl bg-muted/70 p-3.5 transition-colors duration-base outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring md:flex-row md:items-center md:gap-3.5"
            >
              <CategoryMark icon={ICON[starter]} size="lg" />
              <span className="min-w-0">
                <span className="block text-base leading-snug font-bold">
                  {nameOf(starter, kind)}
                </span>
                <span className="block text-sm text-muted-foreground">{helpOf(starter)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The same six answers while writing: tapping another one fills in its words. */
export function StarterTiles({
  kind,
  value,
  onPick,
}: {
  kind: ShopKind;
  value: NewsStarter;
  onPick: (starter: NewsStarter) => void;
}) {
  const { nameOf } = useStarterWords();
  return (
    <ChoiceChips
      label={W.about}
      value={value}
      onChange={onPick}
      choices={NEWS_STARTERS.map((starter) => ({
        value: starter,
        label: (
          <span className="flex flex-col items-center gap-1.5">
            <CategoryMark icon={ICON[starter]} size="md" />
            <span className="text-center text-sm leading-tight whitespace-normal">
              {nameOf(starter, kind)}
            </span>
          </span>
        ),
      }))}
      className="grid grid-cols-3 items-stretch"
      itemClassName="h-auto min-h-18 min-w-0 px-1.5 py-2.5"
    />
  );
}
