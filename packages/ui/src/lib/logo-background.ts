import type { LogoBackground } from '@smartapp/core/schemas/enums';

/** The fill behind a see-through logo (T251). White stays white on a dark shop too. */
export const LOGO_BACKGROUND_CLASS = {
  none: '',
  white: 'bg-brand-chip',
  soft: 'bg-shop-10-soft',
} as const satisfies Record<LogoBackground, string>;
