import type { OwnerAvatar } from '@smartapp/core';
import { cn } from 'cn';
import { CustomerFace } from '../owner-avatar.js';

/** A member's face (T95); everyone else, their letter (T191). Members and Home's near list share it. */
export function MemberAvatar({
  name,
  avatar = null,
  className,
}: {
  name: string;
  avatar?: OwnerAvatar | null | undefined;
  className?: string | undefined;
}) {
  return <CustomerFace avatar={avatar} name={name} className={cn('size-9', className)} />;
}
