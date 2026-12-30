// Query keys for stock counts (T235). The shop comes from the login, so no key carries a slug.
export const ownerStockQk = {
  all: ['owner-stock'] as const,
  book: () => ['owner-stock', 'book'] as const,
};
