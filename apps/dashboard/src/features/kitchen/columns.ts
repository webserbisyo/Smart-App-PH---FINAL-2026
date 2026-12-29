import type { KitchenTicket } from '@smartapp/core';

// Rough heights, one unit for a line of an order: only which ticket is taller counts.
const HEAD = 1.2;
const NOTE = 0.6;
const BUTTON = 1.1;

function height(ticket: KitchenTicket): number {
  const lines = ticket.lines.reduce((sum, l) => sum + (l.note ? 1.3 : 1), 0);
  return HEAD + lines + (ticket.note ? NOTE : 0) + (ticket.status === 'ready' ? 0 : BUTTON);
}

/**
 * Deals the tickets into columns, each to the shortest one so far, so a short order never leaves a hole beside a
 * long one. The oldest stay on top, left to right, the way a cook looks for them.
 */
export function packColumns(tickets: readonly KitchenTicket[], count: number): KitchenTicket[][] {
  const columns: { height: number; tickets: KitchenTicket[] }[] = Array.from(
    { length: count },
    () => ({ height: 0, tickets: [] }),
  );
  for (const ticket of tickets) {
    const shortest = columns.reduce((a, b) => (b.height < a.height ? b : a));
    shortest.tickets.push(ticket);
    shortest.height += height(ticket);
  }
  return columns.map((c) => c.tickets);
}
