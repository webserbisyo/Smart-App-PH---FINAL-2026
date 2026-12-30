// Query keys for the Sales page (T233). The shop comes from the login, so no key carries a slug.
export const ownerSalesQk = {
  all: ['owner-sales'] as const,
  pages: ['owner-sales', 'page'] as const,
  page: (from: string, to: string) => ['owner-sales', 'page', from, to] as const,
  week: () => ['owner-sales', 'week'] as const,
  goal: () => ['owner-sales', 'goal'] as const,
  costs: () => ['owner-sales', 'costs'] as const,
};
