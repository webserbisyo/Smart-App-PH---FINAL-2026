import { describe, expect, it } from 'vitest';
import { sampleReading } from '../src/demo/ai-reading.js';
import {
  aiItemDraft,
  aiItemProblem,
  aiPriceUpdate,
  findSameItem,
  joinReadings,
  pesosFromText,
  readMenuSheet,
} from '../src/rules/ai-setup.js';
import { AiReadingSchema } from '../src/schemas/ai-setup.js';
import { ItemDraftSchema } from '../src/schemas/catalog.js';

const at = { categoryId: 'c1', optionGroupIds: [], photos: [], show: false };

describe('Set up with AI (T254)', () => {
  it('has sample answers of the real shape, for a food and a retail shop', () => {
    for (const kind of ['food', 'retail'] as const)
      expect(AiReadingSchema.safeParse(sampleReading(kind)).success).toBe(true);
  });

  it('makes items the menu can save, with every size and choice', () => {
    for (const item of sampleReading('retail').items) {
      if (item.price === null) continue;
      const draft = aiItemDraft({ ...item, price: item.price }, at);
      expect(ItemDraftSchema.safeParse(draft).success).toBe(true);
      expect(draft.status).toBe('hidden');
    }
    const shirt = sampleReading('retail').items[0];
    if (!shirt?.price) throw new Error('sample changed');
    const draft = aiItemDraft({ ...shirt, price: shirt.price }, at);
    expect(draft.variants).toHaveLength(8);
    expect(Math.max(...draft.variants.map((v) => v.price))).toBe(64900);
  });

  it('stops an item with no price, no name or a twin', () => {
    const [first, second] = sampleReading('food').items;
    if (!first || !second) throw new Error('sample changed');
    expect(aiItemProblem({ ...first, price: null }, [first])).toBe('no_price');
    expect(aiItemProblem({ ...first, name: ' ' }, [first])).toBe('no_name');
    const twin = { ...second, name: 'TAPSILOG' };
    expect(aiItemProblem(twin, [first, twin])).toBe('same_twice');
    expect(aiItemProblem(first, [first, twin])).toBeNull();
  });

  it('knows an item the shop already sells, however it is written, but not an archived one', () => {
    const items = [
      { id: 'a', name: 'Iced Latte (Large)', status: 'active' as const },
      { id: 'b', name: 'Old Cake', status: 'archived' as const },
    ];
    expect(findSameItem('iced  latte large', items)).toBe('a');
    expect(findSameItem('Old Cake', items)).toBeNull();
  });

  it('changes only prices on an item that is already there', () => {
    const item = sampleReading('food').items.find((i) => i.name === 'Buffalo Wings');
    if (!item?.price) throw new Error('sample changed');
    const saved = aiItemDraft({ ...item, price: 10000 }, { ...at, photos: ['kept'], show: true });
    const now = {
      ...saved,
      id: 'i1',
      axes: saved.axes,
      description: 'The owner wrote this',
      variants: saved.variants.map((v) => ({ ...v, id: `v-${v.values.join()}` })),
      sample: false,
      hasOrders: true,
      sortOrder: 0,
    };
    const next = aiPriceUpdate({ ...item, price: item.price }, now);
    expect(next).toMatchObject({
      basePrice: 17900,
      description: 'The owner wrote this',
      photos: ['kept'],
    });
    expect(next.variants.map((v) => v.id)).toEqual(now.variants.map((v) => v.id));
    expect(next).not.toHaveProperty('hasOrders');
  });

  it('reads a CSV without AI: quotes, sizes, a missing price', () => {
    const sheet = readMenuSheet(
      '\uFEFFCategory,Item,Price,Size,Description\nDrinks,"Latte, iced","₱1,120.50",Small,\nDrinks,"Latte, iced",1150,Large,\nFood,Tapsilog,,,Beef\n',
    );
    expect(sheet?.items).toHaveLength(2);
    expect(sheet?.items[0]).toMatchObject({
      name: 'Latte, iced',
      price: 112050,
      choices: [{ name: 'Size', values: [{ priceDelta: 0 }, { priceDelta: 2950 }] }],
    });
    expect(sheet?.items[1]).toMatchObject({ name: 'Tapsilog', price: null, description: 'Beef' });
    expect(readMenuSheet('Date,Total\n1,2')).toBeNull();
    expect(pesosFromText('free')).toBeNull();
  });

  it('adds more files to a draft without doubling a name', () => {
    const food = sampleReading('food');
    const joined = joinReadings(food, food);
    expect(joined.items).toHaveLength(food.items.length);
    const more = joinReadings(food, sampleReading('retail'));
    expect(new Set(more.items.map((i) => i.id)).size).toBe(more.items.length);
    expect(more.shop).toEqual(food.shop);
  });
});
