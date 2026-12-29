// Query keys for the kitchen and packing screen (T228). The shop comes from the login, so no key carries a slug.
export const ownerBoardQk = {
  all: ['owner-board'] as const,
  board: () => ['owner-board', 'board'] as const,
  items: () => ['owner-board', 'items'] as const,
};
