import * as React from 'react';
import {
  ClockIcon,
  KeyRoundIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  StampIcon,
  UserXIcon,
  WalletIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { CanDo } from '@/app/pro/can-do';
import { LogRow } from '@/app/pro/log-look';
import { roleLook, type StaffPerson } from '@/app/pro/people';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro } from '@/app/pro/store';
import { findPerson } from '@/app/pro/use-pro';
import { useShop } from '@/app/shop';

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl bg-muted/60 px-1 py-2.5 text-center">
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      <span className="text-base font-extrabold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </li>
  );
}

function newPin(): string {
  return String(1000 + Math.floor(Math.random() * 9000));
}

/** One person: today in three numbers, what their job can do, their PIN and what they did last. */
export function PersonDock({
  person,
  people,
  now,
  onClose,
}: {
  person: StaffPerson;
  people: readonly StaffPerson[];
  now: number;
  onClose?: (() => void) | undefined;
}) {
  const shop = useShop();
  const log = usePro((s) => s.log);
  const look = roleLook(person.role, shop.kind);
  const [pin, setPin] = React.useState<string | null>(null);
  const mine = log.filter((l) => findPerson(people, l.who).id === person.id).slice(0, 4);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-3.5 border-b bg-muted/60 p-4">
        <StaffFace person={person} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-lg font-extrabold">{person.name}</h2>
          <p className="text-sm font-semibold text-muted-foreground">{look.name}</p>
          <p className="flex items-center gap-1.5 text-sm">
            {person.shift?.on ? (
              <>
                <span aria-hidden="true" className="size-2 rounded-full bg-success" />
                <span className="font-semibold text-success-text">On now</span>
                <span className="truncate text-muted-foreground"> · {person.where}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{person.where}</span>
            )}
          </p>
        </div>
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 self-start"
            aria-label="Close"
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <ScrollHint className="px-4">
        <div className="flex flex-col gap-5 py-4">
          {person.shift?.on ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-bold">Today</h3>
              <ul className="flex gap-2">
                <Fact
                  icon={ReceiptTextIcon}
                  value={String(person.orders)}
                  label={person.role === 'kitchen' ? 'made' : 'orders'}
                />
                {person.sales > 0 ? (
                  <Fact icon={WalletIcon} value={formatPeso(person.sales)} label="taken" />
                ) : null}
                <Fact icon={ClockIcon} value={`${person.minutes} min`} label="each" />
                {person.stamps > 0 ? (
                  <Fact icon={StampIcon} value={String(person.stamps)} label="stamps" />
                ) : null}
              </ul>
            </section>
          ) : null}
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-bold">What {person.first} can do</h3>
            <CanDo role={person.role} />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-bold">Login</h3>
            <div className="flex items-center gap-3 rounded-2xl border p-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
              >
                <KeyRoundIcon className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-bold">
                  {pin ? (
                    <>
                      New PIN: <span className="text-lg tracking-widest tabular-nums">{pin}</span>
                    </>
                  ) : (
                    'Own 4-number PIN'
                  )}
                </span>
                <span className="text-xs text-muted-foreground">
                  {pin
                    ? `Show it to ${person.first} now. It hides when you leave.`
                    : 'Only they know it'}
                </span>
              </span>
              <Button
                variant="outline"
                className="h-11 gap-1.5 font-bold md:h-9"
                onClick={() => setPin(newPin())}
              >
                <RefreshCwIcon aria-hidden="true" />
                New PIN
              </Button>
            </div>
          </section>
          {mine.length > 0 ? (
            <section className="flex flex-col">
              <h3 className="text-sm font-bold">Last things they did</h3>
              <ul className="divide-y">
                {mine.map((l) => (
                  <LogRow key={l.id} line={l} people={people} now={now} face={false} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </ScrollHint>
      <div className="flex shrink-0 gap-2 border-t p-3">
        <Button
          variant="outline"
          className="h-11 flex-1 gap-1.5 font-bold"
          onClick={() =>
            notify({ title: `${person.first} is logged out everywhere`, tone: 'success' })
          }
        >
          <SmartphoneIcon aria-hidden="true" />
          Log out
        </Button>
        <Button
          variant="outline"
          className="h-11 flex-1 gap-1.5 font-bold text-destructive-text"
          onClick={() =>
            notify({
              title: `${person.first} can no longer log in`,
              description: 'Their old orders keep their name.',
              tone: 'info',
              action: { label: 'Undo', onClick: () => undefined },
            })
          }
        >
          <UserXIcon aria-hidden="true" />
          Turn off
        </Button>
      </div>
    </div>
  );
}
