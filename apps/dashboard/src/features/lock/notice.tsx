import type * as React from 'react';
import type { LucideIcon } from 'lucide-react';

/** One plain message in the middle of the lock screen: paused, logged out, nobody yet, an ended link. */
export function LockNotice({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="motion-safe:animate-in motion-safe:fade-in flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border bg-card p-6 text-center shadow-xs motion-safe:duration-300 md:p-8">
      <span
        aria-hidden="true"
        className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary"
      >
        <Icon className="size-8" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl leading-tight font-extrabold text-balance">{title}</h1>
        <p className="text-balance text-muted-foreground">{body}</p>
      </div>
      {action ? <div className="flex w-full flex-col gap-2 pt-1">{action}</div> : null}
    </section>
  );
}
