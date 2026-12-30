// Query keys for the cash drawer (T232). The shop comes from the login, so no key carries a slug.
export const ownerDrawersQk = {
  all: ['owner-drawers'] as const,
  mine: () => ['owner-drawers', 'mine'] as const,
  list: () => ['owner-drawers', 'list'] as const,
  one: (id: string) => ['owner-drawers', 'one', id] as const,
};
