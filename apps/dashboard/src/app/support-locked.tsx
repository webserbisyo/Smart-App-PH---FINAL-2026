import { LockIcon } from 'lucide-react';
import { supportWords } from '@smartapp/core';
import { Notice } from './notice.js';
import { useSupport } from './support.js';

/**
 * Help mode A (T132): on a page the founder can't change while helping (plan payments, payment accounts),
 * one line with a lock, so a greyed button never looks broken. Nothing shows for the owner.
 */
export function SupportLockedNotice() {
  const helping = useSupport() !== null;
  if (!helping) return null;
  return (
    <Notice tone="info" icon={<LockIcon className="size-4" />}>
      {supportWords.locked}
    </Notice>
  );
}
