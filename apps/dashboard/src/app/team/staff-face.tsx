import { jobText, teamWords, type StaffFaceData, type StaffRole } from '@smartapp/core';
import { AvatarBadge } from '@smartapp/ui/components/avatar';
import { cn } from 'cn';
import { OwnerAvatarView } from '../owner-avatar.js';
import { useShopKind } from '../shop.js';
import { JOB_ICONS } from './job-look.js';

const SIZE = {
  sm: { face: 'size-8', badge: 'size-4! *:size-2.5!' },
  md: { face: 'size-11', badge: 'size-5! *:size-3!' },
  lg: { face: 'size-16', badge: 'size-6! *:size-3.5!' },
  xl: { face: 'size-20', badge: 'size-7! *:size-4!' },
} as const;

/** The name to show: an owner whose login has no name yet is "Owner". */
export const staffName = (person: Pick<StaffFaceData, 'name'>): string =>
  person.name || teamWords.owner;

/** A person of the team with their job on the corner, like the order type on a customer's face (T191). */
export function StaffFace({
  person,
  size = 'md',
  badge = true,
  className,
}: {
  person: StaffFaceData;
  size?: keyof typeof SIZE;
  badge?: boolean;
  className?: string | undefined;
}) {
  const look = SIZE[size];
  const Icon = JOB_ICONS[useShopKind()][person.role];
  return (
    <OwnerAvatarView
      avatar={person.avatar ?? { kind: 'initials', theme: 'sky' }}
      name={staffName(person)}
      className={cn('shrink-0', look.face, className)}
      badge={
        badge ? (
          <AvatarBadge
            aria-hidden="true"
            className={cn('-right-1 -bottom-1 bg-foreground text-background ring-card', look.badge)}
          >
            <Icon strokeWidth={2.5} />
          </AvatarBadge>
        ) : undefined
      }
    />
  );
}

/** "Cashier" with its icon, on one quiet line. */
export function JobTag({ job, className }: { job: StaffRole; className?: string | undefined }) {
  const kind = useShopKind();
  const Icon = JOB_ICONS[kind][job];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {jobText(job, kind).name}
    </span>
  );
}
