import { MEMBERS_PILL_MIN, membersPreviewAvatars, words } from '@smartapp/core';
import { Avatar, AvatarImage } from '@smartapp/ui/components/avatar';
import { AvatarGroup } from '@smartapp/ui/components/avatar-group';
import { cn } from 'cn';

// Members count with default faces (DiceUI avatar group, decision R11), never made-up initials. From
// MEMBERS_PILL_MIN members up (3, T152), and the real number at once (T77 part 7): a count-up from 0 read as "0 members".
// `plain` is the line inside the Shop info sheet: no pill around it (T206).
export function MembersPill({
  slug,
  count,
  plain = false,
  origin = '',
}: {
  slug: string;
  count: number;
  plain?: boolean | undefined;
  // Where the faces live when this is not the storefront itself (the dashboard's previews).
  origin?: string | undefined;
}) {
  if (count < MEMBERS_PILL_MIN) return null;
  const faces = membersPreviewAvatars(slug, Math.min(count, 4));
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2',
        !plain && 'rounded-full border bg-card py-1 pr-3 pl-1 shadow-xs',
      )}
    >
      <AvatarGroup size={28} max={4}>
        {faces.map((src) => (
          <Avatar key={src} className="size-7 ring-2 ring-card">
            <AvatarImage src={`${origin.replace(/\/+$/, '')}${src}`} alt="" />
          </Avatar>
        ))}
      </AvatarGroup>
      <span className="text-sm font-semibold">
        <span className="sr-only">{words.storefrontShell.home.membersCount(count)}</span>
        <span aria-hidden="true">
          <span className="tabular-nums">{count.toLocaleString('en-PH')}</span>{' '}
          {words.storefrontShell.home.membersWord}
        </span>
      </span>
    </div>
  );
}
