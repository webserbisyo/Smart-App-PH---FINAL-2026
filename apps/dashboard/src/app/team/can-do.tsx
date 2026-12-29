import { CheckIcon, EyeIcon, EyeOffIcon, HandIcon, type LucideIcon } from 'lucide-react';
import { useShopKind } from '../shop.js';
import { teamWords, type CashierLimit, type StaffJob } from '@smartapp/core';
import { cn } from 'cn';
import { abilities, ACCESSES, type Access } from './job-look.js';

export const ACCESS_LOOK: Readonly<
  Record<Access, { icon: LucideIcon; label: string; tone: string }>
> = {
  yes: { icon: CheckIcon, label: teamWords.access.yes, tone: 'bg-success-soft text-success-text' },
  ask: { icon: HandIcon, label: teamWords.access.ask, tone: 'bg-warning-soft text-warning-text' },
  see: { icon: EyeIcon, label: teamWords.access.see, tone: 'bg-info-soft text-info-text' },
  no: { icon: EyeOffIcon, label: teamWords.access.no, tone: 'bg-muted text-muted-foreground' },
};

/** What one job can do, in short groups of icon chips: alone, with help, only looking, and hidden. */
export function CanDo({
  job,
  limit,
  className,
}: {
  job: StaffJob;
  limit: CashierLimit;
  className?: string | undefined;
}) {
  const rows = abilities(limit, useShopKind());
  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      {ACCESSES.map((access) => {
        const list = rows.filter((r) => r.access[job] === access);
        if (list.length === 0) return null;
        const look = ACCESS_LOOK[access];
        const Icon = look.icon;
        return (
          <section key={access} className="flex flex-col gap-2">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-md',
                  look.tone,
                )}
              >
                <Icon className="size-3.5" strokeWidth={3} />
              </span>
              {look.label}
            </h4>
            <ul className="flex flex-wrap gap-1.5">
              {list.map((r) => (
                <li
                  key={r.id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold',
                    access === 'ask' && 'border-warning/40 bg-warning-soft/50',
                    access === 'no' && 'border-dashed text-muted-foreground',
                  )}
                >
                  <r.icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  {r.label}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
