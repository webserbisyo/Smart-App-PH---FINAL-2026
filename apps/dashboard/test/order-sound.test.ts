import { describe, expect, it } from 'vitest';
import { orderArrivals } from '../src/app/orders/use-order-sound.js';

describe('new order chime (T191)', () => {
  it('stays quiet for the first list and rings for an order never seen', () => {
    const first = orderArrivals(null, ['a', 'b']);
    expect(first.arrived).toBe(false);
    const next = orderArrivals(first.seen, ['a', 'b', 'c']);
    expect(next.arrived).toBe(true);
  });

  it('stays quiet when an order leaves the list and comes back', () => {
    const first = orderArrivals(null, ['a', 'b']);
    const fewer = orderArrivals(first.seen, ['a']);
    expect(orderArrivals(fewer.seen, ['a', 'b']).arrived).toBe(false);
  });
});
