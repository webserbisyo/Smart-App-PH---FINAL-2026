import { describe, expect, it } from 'vitest';
import {
  emptyDraft,
  memberUnpicked,
  needsCustomer,
  payloadOf,
  type Draft,
} from '../src/features/orders/new-order/draft';

const unpicked: Draft['customer'] = {
  kind: 'member',
  memberId: '',
  name: '',
  stamps: null,
  prizeReady: false,
};

function draft(type: Draft['type'], customer: Draft['customer']): Draft {
  return {
    ...emptyDraft(type, 'cash'),
    lines: [{ itemId: 'i1', variantId: 'v1', optionIds: [], note: '', qty: 1 }],
    customer,
  };
}

describe('New order: Member tapped, nobody picked (T212)', () => {
  it('still prices a walk-in as a guest', () => {
    const d = { ...draft('walk_in', unpicked), useReward: true };
    expect(payloadOf(d)?.customer).toEqual({ kind: 'guest', name: '', phone: null });
    expect(payloadOf(d)?.useReward).toBe(false);
    expect(needsCustomer(d)).toBe(false);
  });

  it('asks who it is for on pickup and delivery', () => {
    expect(needsCustomer(draft('pickup', unpicked))).toBe(true);
    expect(needsCustomer(draft('delivery', unpicked))).toBe(true);
  });

  it('sends the member once one is picked', () => {
    const d = draft('pickup', { ...unpicked, memberId: 'm1', name: 'Ana' });
    expect(memberUnpicked(d)).toBe(false);
    expect(needsCustomer(d)).toBe(false);
    expect(payloadOf(d)?.customer).toEqual({ kind: 'member', memberId: 'm1' });
  });
});
