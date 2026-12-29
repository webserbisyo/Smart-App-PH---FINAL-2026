// Query keys for a yes for big money (T230). The shop comes from the login, so no key carries a slug.
export const ownerAsksQk = {
  all: ['owner-asks'] as const,
  waiting: () => ['owner-asks', 'waiting'] as const,
  limit: () => ['owner-asks', 'limit'] as const,
  helpers: () => ['owner-asks', 'helpers'] as const,
  one: (id: string) => ['owner-asks', 'one', id] as const,
};
