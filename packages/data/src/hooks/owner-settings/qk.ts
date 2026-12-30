// Query keys for owner Settings (T64 to T68). The shop comes from the login, so no key carries a slug.
export const ownerSettingsQk = {
  all: ['owner-settings'] as const,
  settings: () => ['owner-settings', 'settings'] as const,
  receipt: () => ['owner-settings', 'receipt'] as const,
  profile: () => ['owner-settings', 'profile'] as const,
  notifications: () => ['owner-settings', 'notifications'] as const,
  pushKey: () => ['owner-settings', 'push-key'] as const,
  deviceAlerts: (endpoint: string) => ['owner-settings', 'device-alerts', endpoint] as const,
  plan: () => ['owner-settings', 'plan'] as const,
  storage: () => ['owner-settings', 'storage'] as const,
  cleanup: (kind: string) => ['owner-settings', 'cleanup', kind] as const,
  files: () => ['owner-settings', 'files'] as const,
  picture: (id: string) => ['owner-settings', 'picture', id] as const,
  export: (id: string) => ['owner-settings', 'export', id] as const,
};
