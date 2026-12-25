import { landingWords } from '@smartapp/core/plan-words.js';
import { SHOP_PACKS } from '@smartapp/core/demo/packs/index.js';
import { DEMO_SHOP_SLUGS, type DemoShopSlug } from '@smartapp/core/demo/slugs.js';
import { cn } from '@smartapp/ui/lib/utils';
import { links } from '../links';
import { CLIPS, mediaUrl, type ClipFile } from '../media';
import { Clip } from '../parts/clip';
import { Screen } from '../parts/screen';
import { Sub, Title } from '../parts/section';
import { ShopTabs, type ShopScreen, type ShopTab } from '../parts/shop-tabs';
import { StartLink } from '../parts/start-link';

const W = landingWords.samples;
type ScreenName = keyof typeof W.screens;

interface ShopFiles {
  tone: string;
  logo: string;
  product: ShopTab['product'];
  /** Screen files in the order they show, with where the finger taps to open the next one. */
  screens: ReadonlyArray<{ name: ScreenName; file: string; tap?: ShopScreen['tap'] }>;
  owner: { clip: ClipFile; frame: string } | { file: string };
}

// Every shop's Home taps the menu tab, and every Item page taps Add.
const MENU_TAB = { x: 38.9, y: 91.8 };
const ADD = { x: 65.8, y: 92.6 };

const FILES: Record<DemoShopSlug, ShopFiles> = {
  'kanto-smash': {
    tone: 'land-fill-shop-kanto',
    logo: 'lg_ks.webp',
    product: { file: 'c-hero_burger.webp', width: 360, height: 345 },
    screens: [
      { name: 'home', file: 'ks_home', tap: MENU_TAB },
      { name: 'menu', file: 'ks_menu', tap: { x: 86.8, y: 59.5 } },
      { name: 'item', file: 'ks_item', tap: ADD },
      { name: 'prize', file: 's_full' },
    ],
    owner: { clip: CLIPS.orders, frame: 'land-laptop' },
  },
  'kape-juan': {
    tone: 'land-fill-shop-kape',
    logo: 'lg_kj.webp',
    product: { file: 'c-kape-juan_iced-barako-muscovado.webp', width: 300, height: 300 },
    screens: [
      { name: 'home', file: 'k_home', tap: MENU_TAB },
      { name: 'menu', file: 'k_menu', tap: { x: 28, y: 72 } },
      { name: 'item', file: 'k_item', tap: ADD },
      { name: 'prize', file: 'k_full' },
    ],
    owner: { file: 'L_board_kj' },
  },
  'lola-remy': {
    tone: 'land-fill-shop-lola',
    logo: 'lg_lr.webp',
    product: { file: 'c-lola-remy_ube-macapuno-cake.webp', width: 300, height: 300 },
    screens: [
      { name: 'home', file: 'lr_home', tap: MENU_TAB },
      { name: 'menu', file: 'lr_menu' },
      { name: 'item', file: 'lr_item' },
    ],
    owner: { clip: CLIPS.bakery, frame: 'land-laptop' },
  },
  aqualinis: {
    tone: 'land-fill-shop-aqua',
    logo: 'lg_aq.webp',
    product: { file: 'c-aqualinis_round-container.webp', width: 300, height: 300 },
    screens: [
      { name: 'home', file: 'aq_home', tap: MENU_TAB },
      { name: 'menu', file: 'aq_menu', tap: { x: 41.8, y: 59.5 } },
      { name: 'item', file: 'aq_item' },
    ],
    owner: { clip: CLIPS.water, frame: 'land-laptop' },
  },
  'tala-apparel': {
    tone: 'land-fill-shop-tala',
    logo: 'lg_ta.webp',
    product: { file: 'c-tala-apparel_prize.webp', width: 300, height: 300 },
    screens: [
      { name: 'home', file: 'ta_home', tap: MENU_TAB },
      { name: 'menu', file: 'ta_menu', tap: { x: 41.8, y: 59.5 } },
      { name: 'item', file: 'ta_item', tap: ADD },
      { name: 'prize', file: 'ta_full' },
    ],
    owner: { clip: CLIPS.apparel, frame: 'land-tablet' },
  },
};
// The order of the design, which is not the order of the demo data.
const ORDER: readonly DemoShopSlug[] = [
  'kanto-smash',
  'kape-juan',
  'lola-remy',
  'aqualinis',
  'tala-apparel',
];

function Notes({ slug }: { slug: DemoShopSlug }) {
  const stamps = SHOP_PACKS[slug].storefront.stampCard.rule.stampsNeeded;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-2 font-bold text-land-ink">
      <li className="-land-tilt-1 bg-land-paper px-3.5 py-2 land-tag">{W.shops[slug].choices}</li>
      <li className="land-tilt-1 bg-land-yellow px-3.5 py-2 land-tag">
        {W.shops[slug].prize(stamps)}
      </li>
    </ul>
  );
}

function OwnerSide({ slug }: { slug: DemoShopSlug }) {
  const { name } = W.shops[slug];
  const { owner } = FILES[slug];
  return (
    <>
      {'file' in owner ? (
        <Screen file={owner.file} alt={W.ownerAlt(name)} frame="land-laptop" />
      ) : (
        <Clip
          clip={owner.clip}
          label={W.ownerAlt(name)}
          words={landingWords.clip}
          frame={owner.frame}
          className={cn(owner.frame === 'land-tablet' && 'mx-auto max-w-82.5')}
        />
      )}
      <span className="land-label -top-3.5 right-1/25 land-tilt-3">{W.ownerSide}</span>
    </>
  );
}

function ShopLinks({ slug }: { slug: DemoShopSlug }) {
  return (
    <div className="flex flex-wrap gap-3.5">
      <a
        href={links.shop(slug)}
        target="_blank"
        rel="noopener"
        data-look="white"
        className="land-btn"
      >
        {W.open(W.shops[slug].name)}
      </a>
      <StartLink href={links.start} look="yellow">
        {W.startOne}
      </StartLink>
    </div>
  );
}

/** Five sample shops of different kinds: the customer's app, and the owner side beside it. */
export function Samples() {
  const shops = ORDER.map((slug): ShopTab => {
    const { name, kind } = W.shops[slug];
    const files = FILES[slug];
    return {
      slug,
      name,
      kind,
      tone: files.tone,
      logo: mediaUrl(files.logo),
      product: { ...files.product, file: mediaUrl(files.product.file) },
      screensLabel: W.screenGroup(name),
      screens: files.screens.map((screen) => ({
        file: screen.file,
        label: W.screens[screen.name],
        alt: W.screenAlt(name, W.screens[screen.name]),
        tap: screen.tap,
      })),
      notes: <Notes slug={slug} />,
      owner: <OwnerSide slug={slug} />,
      links: <ShopLinks slug={slug} />,
    };
  });
  return (
    <section id="samples">
      <ShopTabs
        shops={shops}
        words={{ group: W.group, play: W.play, pause: W.pause }}
        heading={
          <div>
            <Title strip={W.strip}>{W.title}</Title>
            <Sub>{W.line(DEMO_SHOP_SLUGS.length)}</Sub>
          </div>
        }
      />
    </section>
  );
}
