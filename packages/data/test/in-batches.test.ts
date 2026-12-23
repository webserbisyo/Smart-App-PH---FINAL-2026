import { describe, expect, it, vi } from 'vitest';
import { inBatches } from '../src/hooks/owner-settings/in-batches';

describe('inBatches (payment photos on screen, T202)', () => {
  it('sends asks made together as one call, in groups of the most allowed', async () => {
    const read = vi.fn((ids: string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, `u-${id}`]))),
    );
    const ask = inBatches(2, read);
    expect(await Promise.all(['a', 'b', 'c'].map(ask))).toEqual(['u-a', 'u-b', 'u-c']);
    expect(read.mock.calls.map(([ids]) => ids)).toEqual([['a', 'b'], ['c']]);
  });

  it('gives null for an id the answer leaves out, and passes an error to every asker', async () => {
    const some = inBatches(10, () => Promise.resolve(new Map([['a', 1]])));
    expect(await Promise.all([some('a'), some('b')])).toEqual([1, null]);
    const broken = inBatches(10, () => Promise.reject(new Error('down')));
    const answers = await Promise.allSettled([broken('a'), broken('b')]);
    expect(answers.map((a) => a.status)).toEqual(['rejected', 'rejected']);
  });
});
