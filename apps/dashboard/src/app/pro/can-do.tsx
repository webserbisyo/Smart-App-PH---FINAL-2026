import { CheckIcon, EyeIcon, EyeOffIcon, HandIcon, type LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import { limitOf } from './limit.js';
import { abilityRows, type Access, type StaffRole } from './people.js';
import { usePro } from './store.js';

export const ACCESS_LOOK: Readonly<
  Record<Access, { icon: LucideIcon; label: string; tone: string }>
> = {
  yes: { icon: CheckIcon, label: 'Does it alone', tone: 'bg-success-soft text-success-text' },
  ask: { icon: HandIcon, label: 'Asks for your yes', tone: 'bg-warning-soft text-warning-text' },
  see: { icon: EyeIcon, label: 'Only looks', tone: 'bg-info-soft text-info-text' },
  no: { icon: EyeOffIcon, label: 'Never sees it', tone: 'bg-muted text-muted-foreground' },
};
const SHOWN: readonly Access[] = ['yes', 'ask', 'see', 'no'];

/** What one job can do, in four short groups of icon chips: alone, with a yes, only looking, and hidden. */
export function CanDo({ role, className }: { role: StaffRole; className?: string | undefined }) {
  const limit = limitOf(usePro((s) => s.limit));
  const rows = abilityRows(role, limit.each);
  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      {SHOWN.map((access) => {
        const list = rows.filter((r) => r.access[role] === access);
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
