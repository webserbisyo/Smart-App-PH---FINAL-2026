import { describe, expect, it } from 'vitest';
import { withPrizePhoto } from '../src/index.js';

const items = [
  { id: 'pint', photos: ['https://x/pint.jpg', 'https://x/pint-2.jpg'] },
  { id: 'cone', photos: [] },
];
const card = (reward: {
  kind: 'free_item' | 'discount' | 'custom';
  itemId: string | null;
  image: string | null;
}) => ({
  status: 'on',
  reward,
});

describe('withPrizePhoto', () => {
  it("keeps the owner's prize photo", () => {
    const c = card({ kind: 'free_item', itemId: 'pint', image: 'own.jpg' });
    expect(withPrizePhoto(c, items)).toBe(c);
  });
  it("uses the free item's first photo when there is no prize photo", () => {
    const c = card({ kind: 'free_item', itemId: 'pint', image: null });
    expect(withPrizePhoto(c, items).reward.image).toBe('https://x/pint.jpg');
    expect(c.reward.image).toBeNull();
  });
  it('leaves a free item without photos, a discount and a custom prize alone', () => {
    expect(
      withPrizePhoto(card({ kind: 'free_item', itemId: 'cone', image: null }), items).reward.image,
    ).toBeNull();
    expect(
      withPrizePhoto(card({ kind: 'discount', itemId: 'pint', image: null }), items).reward.image,
    ).toBeNull();
    expect(
      withPrizePhoto(card({ kind: 'custom', itemId: null, image: null }), items).reward.image,
    ).toBeNull();
  });
});
