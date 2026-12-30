// Query keys for vouchers (T241). The shop comes from the login, so no key carries a slug.
export const ownerVouchersQk = {
  all: ['owner-vouchers'] as const,
  page: () => ['owner-vouchers', 'page'] as const,
  ready: () => ['owner-vouchers', 'ready'] as const,
};
