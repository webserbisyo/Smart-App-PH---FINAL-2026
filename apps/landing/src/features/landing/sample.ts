import { KANTO_SMASH_PACK } from '@smartapp/core/demo/packs/kanto-smash.js';
import { formatPeso } from '@smartapp/core/rules/money.js';

// The sample shop's own numbers (T214): the burger, its choices and the stamp card come from the same data as the
// sample shop, so the page and the shop never disagree. Server only: a client part gets just what it shows.

const BURGER = 'ks-cheesy-bacon-smash';
const EXTRAS = ['ks-g-extras-cheese-slice', 'ks-g-extras-bacon', 'ks-g-extras-egg'];

const { catalog, storefront } = KANTO_SMASH_PACK;

function found<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Sample shop has no ${what}`);
  return value;
}

const item = found(
  catalog.items.find(({ id }) => id === BURGER),
  BURGER,
);
const axis = found(item.axes[0], 'patty sizes');
const extras = found(
  catalog.optionGroups.find(({ id }) => id === 'ks-g-extras'),
  'extras',
);

export const burger = {
  name: item.name,
  price: item.basePrice,
  priceText: formatPeso(item.basePrice),
  sizeName: axis.name,
  sizes: axis.values.map(({ name, priceDelta }) => ({ id: name, name, adds: priceDelta })),
  // Three of its extras, as in the design: the shop has more.
  extras: EXTRAS.map((id) => {
    const extra = found(
      extras.options.find((option) => option.id === id),
      id,
    );
    return { id, name: extra.name, adds: extra.priceDelta };
  }),
};

export const stampRule = storefront.stampCard.rule;
