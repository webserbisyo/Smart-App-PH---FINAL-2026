import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  CheckIcon,
  PackageIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { Progress } from '@smartapp/ui/components/progress';
import { cn } from 'cn';
import { CARD } from '../home/home-card.js';
import { usePro } from './store.js';
import { usePeople } from './use-pro.js';

type StepId = 'team' | 'limit' | 'stock';

interface Step {
  id: StepId;
  icon: LucideIcon;
  tone: string;
  title: string;
  line: string;
  done: string;
}

const STEPS: readonly Step[] = [
  {
    id: 'team',
    icon: UsersIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    title: 'Add your team',
    line: 'A face and a PIN each. About a minute per person',
    done: 'Your team is in',
  },
  {
    id: 'limit',
    icon: ShieldCheckIcon,
    tone: 'bg-warning-soft text-warning-text',
    title: 'Pick the money limit',
    line: 'How much a cashier can give back without you',
    done: 'Limit picked',
  },
  {
    id: 'stock',
    icon: PackageIcon,
    tone: 'bg-success-soft text-success-text',
    title: 'Count your stock',
    line: 'Start with the few items that run out',
    done: 'Counting started',
  },
];

function StepLink({
  step,
  ...props
}: { step: StepId } & Pick<React.ComponentProps<'a'>, 'className' | 'children'>) {
  switch (step) {
    case 'team':
      return <Link {...props} to="/team" />;
    case 'limit':
      return <Link {...props} to="/team/jobs" />;
    case 'stock':
      return <Link {...props} to="/catalog/stock" />;
  }
}

/** The first day on Pro: three short steps on Home. It goes away by itself once they are done. */
export function FirstDayCard() {
  const team = usePeople().length > 1;
  const limit = usePro((s) => s.limitSeen);
  const stock = usePro((s) => s.counting === null || s.counting.length > 0);
  const isDone: Readonly<Record<StepId, boolean>> = { team, limit, stock };
  const done = STEPS.filter((s) => isDone[s.id]).length;
  const next = STEPS.find((s) => !isDone[s.id]);
  if (!next) return null;
  return (
    <section aria-labelledby="first-day" className={cn(CARD, 'gap-4')}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"
        >
          <SparklesIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 id="first-day" className="text-base font-extrabold">
            {done === 0 ? 'Welcome to Pro' : `${STEPS.length - done} more to go`}
          </h2>
          <Progress
            value={done}
            max={STEPS.length}
            aria-label="Setting up Pro"
            className="max-w-xs"
          />
        </div>
      </div>
      <ol className="grid gap-2 lg:grid-cols-3">
        {STEPS.map((s) => {
          const ok = isDone[s.id];
          const now = s.id === next.id;
          return (
            <li key={s.id}>
              <StepLink
                step={s.id}
                className={cn(
                  'flex h-full min-h-20 items-center gap-3 rounded-2xl border p-3.5 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring',
                  now && 'border-primary bg-primary-soft hover:bg-primary-soft',
                  ok && 'border-transparent bg-muted/50',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-11 shrink-0 items-center justify-center rounded-xl',
                    ok ? 'bg-success text-success-foreground' : s.tone,
                  )}
                >
                  {ok ? (
                    <CheckIcon className="size-5" strokeWidth={3} />
                  ) : (
                    <s.icon className="size-5" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-bold">{ok ? s.done : s.title}</span>
                  {ok ? null : <span className="text-sm text-muted-foreground">{s.line}</span>}
                </span>
                {ok ? null : (
                  <ArrowRightIcon
                    aria-hidden="true"
                    className={cn(
                      'size-4 shrink-0',
                      now ? 'text-primary' : 'text-muted-foreground',
                    )}
                  />
                )}
              </StepLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
