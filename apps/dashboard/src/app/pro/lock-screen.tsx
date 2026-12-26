import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeftIcon, CheckIcon } from 'lucide-react';
import { formatClock, formatManila } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { useNow } from '../orders/use-now.js';
import { ShopMark } from '../shell/shop-status.js';
import { useShop } from '../shop.js';
import { roleLook, ROLE_HOME, type StaffPerson } from './people.js';
import { PinPad } from './pin-pad.js';
import { StaffFace } from './staff-face.js';
import { usePro } from './store.js';
import { findPerson, usePeople } from './use-pro.js';

/**
 * The counter tablet between two people: tap your face, type your PIN, and your own first page opens. A
 * cashier with no open drawer counts the starting cash first.
 */
export function LockScreen() {
  const shop = useShop();
  const people = usePeople();
  const now = useNow(10_000);
  const navigate = useNavigate();
  const enter = usePro((s) => s.enter);
  const open = usePro((s) => s.open);
  const [picked, setPicked] = React.useState<StaffPerson | null>(null);
  const [ok, setOk] = React.useState(false);

  // On now first, the owner last: the counter tablet is mostly for staff.
  const faces = [...people].sort(
    (a, b) =>
      Number(a.role === 'owner') - Number(b.role === 'owner') ||
      Number(b.shift?.on ?? false) - Number(a.shift?.on ?? false),
  );

  const go = () => {
    if (!picked) return;
    setOk(true);
    window.setTimeout(() => {
      const hasDrawer = open.some((d) => findPerson(people, d.who).id === picked.id);
      const to = picked.role === 'cashier' && !hasDrawer ? '/shift' : ROLE_HOME[picked.role];
      void navigate({ to }).then(() => enter(picked.role, picked.id));
    }, 450);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Who is here?"
      data-slot="lock-screen"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background pt-safe"
    >
      <header className="flex items-center gap-3 px-5 py-4 md:px-8 md:py-6">
        <ShopMark shop={shop} />
        <span className="min-w-0 flex-1 truncate font-bold">{shop.name}</span>
        <span className="text-right">
          <span className="block text-2xl leading-none font-extrabold tabular-nums">
            {formatClock(now)}
          </span>
          <span className="text-xs text-muted-foreground">{formatManila(now, 'date')}</span>
        </span>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-5 pb-12">
        {picked ? (
          <div
            key={picked.id}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 flex w-full flex-col items-center gap-5"
          >
            <span className="relative">
              <StaffFace person={picked} className="size-28" badge={false} />
              {ok ? (
                <span
                  aria-hidden="true"
                  className="motion-safe:animate-in motion-safe:zoom-in-50 absolute inset-0 flex items-center justify-center rounded-full bg-success/90 text-success-foreground"
                >
                  <CheckIcon className="size-14" strokeWidth={3} />
                </span>
              ) : null}
            </span>
            <div className="text-center">
              <h1 className="text-2xl font-extrabold">Hi {picked.first}</h1>
              <p className="text-muted-foreground">Type your PIN</p>
            </div>
            <PinPad label="PIN" onDone={go} />
            <Button
              variant="ghost"
              className="h-11 gap-1.5 text-muted-foreground"
              onClick={() => setPicked(null)}
            >
              <ArrowLeftIcon aria-hidden="true" />
              Not {picked.first}
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold md:text-4xl">Who’s here?</h1>
            <ul className="grid w-full max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:justify-center md:gap-4">
              {faces.map((p, i) => (
                <li key={p.id} className={cn(staggerIn(i), 'md:w-44')}>
                  <button
                    type="button"
                    onClick={() => setPicked(p)}
                    className="flex w-full flex-col items-center gap-2 rounded-3xl border bg-card p-4 shadow-xs transition-transform outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring active:scale-95 md:p-6"
                  >
                    <StaffFace person={p} className="size-20 md:size-24" />
                    <span className="flex flex-col items-center">
                      <span className="text-lg font-extrabold">{p.first}</span>
                      <span className="text-sm text-muted-foreground">
                        {roleLook(p.role, shop.kind).name}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
