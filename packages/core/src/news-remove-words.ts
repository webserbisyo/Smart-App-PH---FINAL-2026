// Remove a sent News and the word check (T150). Its own file, so storefront pages never carry these
// dashboard-only words (the shop pages sit at their JS budget).
export const newsRemoveWords = {
  // A sent news can't be unsent, but it can leave the shop.
  remove: 'Remove',
  removeTitle: 'Remove this news?',
  removeBody:
    "It leaves your News list and the shop's News inbox. Phones that already got it keep it. It still counts toward your weekly limit.",
  removeYes: 'Remove news',
  removed: 'News removed',
  // News lands on lock screens, so some words are stopped as the owner types.
  wordsBlocked: "Some words here aren't allowed in News. Change them to send.",
} as const;
