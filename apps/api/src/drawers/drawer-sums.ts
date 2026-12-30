import type { DrawerSums } from '@smartapp/core';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

/** The money of a drawer as one row, for `cross join lateral`. `shift` is the alias of its cash_shifts row. */
export function sumsOf(shift: string): SQL {
  const id = sql.raw(`${shift}.id`);
  return sql`(
    select
      coalesce(sum(p.amount) filter (where p.kind = 'payment'), 0)::integer as cash_in,
      (count(distinct p.order_id) filter (where p.kind = 'payment'))::integer as cash_in_times,
      coalesce(sum(p.amount) filter (where p.kind = 'give_back'), 0)::integer as cash_back,
      (count(distinct p.order_id) filter (where p.kind = 'give_back'))::integer as cash_back_times,
      (select coalesce(sum(m.amount), 0) from public.cash_moves m where m.shift_id = ${id} and m.kind = 'in')::integer
        as moved_in,
      (select coalesce(sum(m.amount), 0) from public.cash_moves m where m.shift_id = ${id} and m.kind = 'out')::integer
        as moved_out
    from public.order_payments p where p.shift_id = ${id}
  )`;
}

export const SumsRowSchema = z.object({
  opening: z.number(),
  cash_in: z.number(),
  cash_in_times: z.number(),
  cash_back: z.number(),
  cash_back_times: z.number(),
  moved_in: z.number(),
  moved_out: z.number(),
});
export type SumsRow = z.infer<typeof SumsRowSchema>;

export const partsOf = (row: SumsRow): DrawerSums => ({
  opening: row.opening,
  cashIn: row.cash_in,
  cashBack: row.cash_back,
  movedIn: row.moved_in,
  movedOut: row.moved_out,
});
