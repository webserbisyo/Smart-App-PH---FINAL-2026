// Recently deleted (T245).
import type { VariantAxis } from '../schemas/catalog.js';
import { isInSync } from './variant-templates.js';

export const DELETED_KEEP_DAYS = 30;

/** Until when a deleted set waits. */
export const keptUntil = (deletedAt: string): string =>
  new Date(Date.parse(deletedAt) + DELETED_KEEP_DAYS * 86_400_000).toISOString();

/**
 * Which choice of an item is behind a variant again when it is put back: the one that still has its name and options,
 * if no other variant is behind it now. -1 when none is.
 */
export function axisToRelink(
  axes: readonly VariantAxis[],
  template: { name: string; options: readonly { name: string }[] },
): number {
  return axes.findIndex((axis) => !axis.templateId && isInSync(axis, template));
}
