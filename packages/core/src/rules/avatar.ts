// The picture of an owner or a member (T68, T95): small, so a storefront page that shows a face never
// loads the rest of the Settings rules.
import { avatarSvgSrc } from '../schemas/avatar-make.js';
import type { AvatarTheme } from '../schemas/enums.js';
import type { OwnerAvatar } from '../schemas/owner-avatar.js';

/** Where the dashboard serves the owner faces (tooling/scripts/default-avatars.ts and docs/components.md). */
export const OWNER_AVATAR_DIR = '/avatars/owner';
export const OWNER_FACES_PER_STYLE = 12;

/** The image of a face or a made picture; null for initials and photos (the photo has its own ref). */
export function ownerAvatarFile(avatar: OwnerAvatar): string | null {
  if (avatar.kind === 'face')
    return `${OWNER_AVATAR_DIR}/${avatar.style}-${String(avatar.face).padStart(2, '0')}.webp`;
  if (avatar.kind === 'custom') return avatarSvgSrc(avatar.svg);
  return null;
}

/** "JD" from "Juan Dela Cruz", "K" from "Kris". */
export function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

/** The circle colours for a customer with no picture (T191): soft, and never a stage or an order type. */
export const LETTER_THEMES = [
  'sky',
  'mint',
  'sun',
  'blush',
  'lilac',
] as const satisfies readonly AvatarTheme[];

/** "M" from "Maria Santos" (T191): a customer with no picture shows the first letter of their name. */
export function personLetter(name: string): string {
  return (Array.from(name.trim())[0] ?? '').toUpperCase();
}

/** The circle colour for a name: spread over the 5, and always the same one for the same person. */
export function letterTheme(seed: string): AvatarTheme {
  let hash = 0;
  for (const char of seed.trim().toLowerCase()) {
    hash = (hash * 13 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return LETTER_THEMES[hash % LETTER_THEMES.length] ?? 'sky';
}

/**
 * The picture of a member who has not picked one (T192): the first letter of their name on its own colour,
 * the same on their phone and on the shop's orders. Join no longer asks for a face or a photo.
 */
export function defaultMemberPicture(name: string): OwnerAvatar {
  return { kind: 'initials', theme: letterTheme(name) };
}
