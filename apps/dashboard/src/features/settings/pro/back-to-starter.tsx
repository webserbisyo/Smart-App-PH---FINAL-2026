import { CheckIcon, CircleStopIcon } from 'lucide-react';
import { planTimeLeft, type Plan } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro } from '@/app/pro/store';
import { usePeople } from '@/app/pro/use-pro';
import { dayLabel } from '../status.js';

const STOPS = [
  'Sales page, kitchen screen and stock counts',
  'New vouchers. Ones already shared work until they end',
  'New points. Customers can still use what they have',
] as const;
const STAYS = [
  'Your app, menu, orders and messages',
  'Members and their stamps',
  'Past sales, activity and drawers, to read anytime',
  'Your stock numbers, if you come back',
] as const;

/** Going back down, said plainly before anything happens: what stops, what stays, and from which day. */
export function BackToStarter({
  plan,
  open,
  onOpenChange,
}: {
  plan: Plan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const staff = usePeople().filter((p) => p.role !== 'owner');
  const setMoving = usePro((s) => s.setMoving);
  const until = planTimeLeft(plan, new Date().toISOString())?.until;
  const day = until ? dayLabel(until) : 'the end of this month';
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Go back to Starter?"
      description={`Pro stays open until ${day}. Then ₱399 a month.`}
      scroll
    >
      <div className="flex flex-col gap-5">
        <List title="These stop" stop>
          {staff.length > 0 ? (
            <li className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
              <span className="flex shrink-0 -space-x-2">
                {staff.slice(0, 5).map((p) => (
                  <StaffFace
                    key={p.id}
                    person={p}
                    size="sm"
                    badge={false}
                    className="ring-2 ring-popover"
                  />
                ))}
              </span>
              <span className="text-sm font-bold">
                {staff.length} {staff.length === 1 ? 'person' : 'people'} can’t log in anymore
              </span>
            </li>
          ) : null}
          {STOPS.map((t) => (
            <Row key={t} text={t} stop />
          ))}
        </List>
        <List title="These stay">
          {STAYS.map((t) => (
            <Row key={t} text={t} />
          ))}
        </List>
        <ResponsiveDialogFooter>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-12 px-2 font-bold"
              onClick={() => {
                setMoving('down');
                notify({ title: `Starter from ${day}`, tone: 'info' });
                onOpenChange(false);
              }}
            >
              Go back on {day}
            </Button>
            <Button className="h-12 text-base font-bold" onClick={() => onOpenChange(false)}>
              Keep Pro
            </Button>
          </div>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}

function List({
  title,
  stop = false,
  children,
}: {
  title: string;
  stop?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3
        className={cn('text-sm font-extrabold', stop ? 'text-warning-text' : 'text-success-text')}
      >
        {title}
      </h3>
      <ul className="flex flex-col gap-2.5">{children}</ul>
    </section>
  );
}

function Row({ text, stop = false }: { text: string; stop?: boolean }) {
  const Icon = stop ? CircleStopIcon : CheckIcon;
  return (
    <li className="flex items-start gap-2.5 text-sm font-medium">
      <Icon
        aria-hidden="true"
        className={cn('mt-0.5 size-4 shrink-0', stop ? 'text-warning-text' : 'text-success-text')}
      />
      {text}
    </li>
  );
}
