import { describe, expect, it } from 'vitest';
import { deliveryInfoChange, ordersEarning } from '../src/index.js';

// Manila time helper: "2026-10-26 12:00" → ISO UTC. 2026-10-26 is a Monday.
const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();

describe('deliveryInfoChange (T199)', () => {
  const was = {
    name: 'Jun',
    phone: '0917 555 1234',
    provider: 'Lalamove',
    trackingUrl: 'https://example.com/1',
  };

  it('keeps what was not sent and takes off what was sent empty', () => {
    expect(deliveryInfoChange(was, { trackingUrl: 'https://example.com/2' })).toEqual({
      ...was,
      trackingUrl: 'https://example.com/2',
    });
    expect(deliveryInfoChange(was, { trackingUrl: '' })).toEqual({ ...was, trackingUrl: null });
  });

  it('no rider: the phone and service go too, the link stays', () => {
    expect(deliveryInfoChange(was, { riderName: '', riderPhone: '', provider: '' })).toEqual({
      name: null,
      phone: null,
      provider: null,
      trackingUrl: was.trackingUrl,
    });
  });

  it('a phone or service with no rider name is refused, never dropped without a word', () => {
    const none = { name: null, phone: null, provider: null, trackingUrl: null };
    expect(deliveryInfoChange(none, { riderPhone: '0917 555 1234' })).toBeNull();
    expect(deliveryInfoChange(was, { riderName: ' ', provider: 'Grab' })).toBeNull();
  });
});

describe('ordersEarning (T199)', () => {
  const daily = { maxEarned: 1, period: 'day' } as const;
  const now = mnl('2026-10-26 12:00');
  const order = (id: string, dueAt: string) => ({ id, dueAt: mnl(dueAt) });
  const ids = (list: { id: string }[]) => list.map((o) => o.id);

  it('one a day: two orders for today promise one stamp, tomorrow its own', () => {
    const open = [
      order('tomorrow', '2026-10-27 09:00'),
      order('second', '2026-10-26 14:00'),
      order('first', '2026-10-26 13:00'),
    ];
    expect(ids(ordersEarning(daily, open, [], now))).toEqual(['first', 'tomorrow']);
  });

  it('today is used up once a stamp was earned today; a late order counts today', () => {
    const late = [order('late', '2026-10-24 13:00')];
    expect(ids(ordersEarning(daily, late, [mnl('2026-10-25 20:00')], now))).toEqual(['late']);
    expect(ordersEarning(daily, late, [mnl('2026-10-26 08:00')], now)).toEqual([]);
  });

  it('no limit: every order counts', () => {
    const open = [order('a', '2026-10-26 13:00'), order('b', '2026-10-26 14:00')];
    const none = { maxEarned: null, period: null };
    expect(ordersEarning(none, open, [now], now)).toHaveLength(2);
  });
});
