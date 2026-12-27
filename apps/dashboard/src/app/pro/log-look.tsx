import {
  BanknoteIcon,
  CameraIcon,
  CircleXIcon,
  Clock3Icon,
  EyeIcon,
  GiftIcon,
  HandCoinsIcon,
  KeyRoundIcon,
  LockIcon,
  LockOpenIcon,
  PackagePlusIcon,
  PackageXIcon,
  ShieldCheckIcon,
  StampIcon,
  TagIcon,
  TicketPercentIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import type { StaffPerson } from './people.js';
import { StaffFace } from './staff-face.js';
import { usePro, type LogKind, type LogLine } from './store.js';
import { whenText } from './time.js';
import { findPerson } from './use-pro.js';

export type LogGroup = 'money' | 'orders' | 'stamps' | 'stock' | 'people';

const MONEY = 'bg-warning-soft text-warning-text';
const MEMBER = 'bg-member-soft text-member-text';
const QUIET = 'bg-muted text-muted-foreground';

export const LOG_LOOK: Readonly<
  Record<LogKind, { icon: LucideIcon; tone: string; group: LogGroup }>
> = {
  give_back: { icon: HandCoinsIcon, tone: MONEY, group: 'money' },
  discount: { icon: TicketPercentIcon, tone: MONEY, group: 'money' },
  cash_out: { icon: BanknoteIcon, tone: MONEY, group: 'money' },
  drawer_open: { icon: LockOpenIcon, tone: QUIET, group: 'money' },
  drawer_close: { icon: LockIcon, tone: QUIET, group: 'money' },
  sold_out: { icon: PackageXIcon, tone: QUIET, group: 'stock' },
  stock: { icon: PackagePlusIcon, tone: QUIET, group: 'stock' },
  price: { icon: TagIcon, tone: QUIET, group: 'stock' },
  stamp: { icon: StampIcon, tone: MEMBER, group: 'stamps' },
  prize: { icon: GiftIcon, tone: MEMBER, group: 'stamps' },
  voucher: { icon: TicketPercentIcon, tone: MEMBER, group: 'stamps' },
  later: { icon: Clock3Icon, tone: MONEY, group: 'money' },
  limit: { icon: ShieldCheckIcon, tone: QUIET, group: 'people' },
  cancel: { icon: CircleXIcon, tone: QUIET, group: 'orders' },
  photo: { icon: CameraIcon, tone: QUIET, group: 'orders' },
  login: { icon: KeyRoundIcon, tone: QUIET, group: 'people' },
};

/** One thing someone did, as a sentence with their face: "Jen gave money back ₱189". */
export function LogRow({
  line,
  people,
  now,
  face = true,
}: {
  line: LogLine;
  people: readonly StaffPerson[];
  now: number;
  // Left out on the person's own page.
  face?: boolean;
}) {
  const looked = usePro((s) => s.looked);
  const who = findPerson(people, line.who);
  const look = LOG_LOOK[line.kind];
  const Icon = look.icon;
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="relative shrink-0">
        {face ? <StaffFace person={who} badge={false} /> : null}
        <span
          aria-hidden="true"
          className={cn(
            'flex items-center justify-center rounded-full',
            look.tone,
            face
              ? 'absolute -right-1.5 -bottom-1 size-6 ring-2 ring-card *:size-3.5'
              : 'size-9 *:size-4.5',
          )}
        >
          <Icon />
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm">
          <span className="font-bold">{who.first}</span> {line.text}
          {line.amount !== null ? (
            <span className="font-extrabold tabular-nums"> {formatPeso(line.amount)}</span>
          ) : null}
        </p>
        {line.detail ? <p className="text-xs text-muted-foreground">{line.detail}</p> : null}
        {line.look ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-1.5 h-11 w-fit gap-1.5 font-bold md:h-8"
            onClick={() => looked(line.id)}
          >
            <EyeIcon aria-hidden="true" />I checked this
          </Button>
        ) : null}
      </div>
      <time className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">
        {whenText(line.at, now)}
      </time>
    </li>
  );
}
