import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { startWords, type StartStep } from '@smartapp/core';
import { cn } from 'cn';
import { useShop } from '@/app/shop';

/** The pages that have an example picture (public/start/<shop kind>/<page>.webp, and -dark). */
export type StartPicture =
  | 'home'
  | 'orders'
  | 'messages'
  | 'members'
  | 'insights'
  | 'items'
  | 'sell'
  | 'activity'
  | 'team'
  | 'drawers'
  | 'sales';

export interface StartPageProps {
  picture: StartPicture;
  // The page's name, for people who can't see the picture.
  page: string;
  title: string;
  body: string;
  steps: readonly StartStep[];
  // One icon for each step, in the same order.
  icons: readonly LucideIcon[];
  action?: React.ReactNode;
  className?: string | undefined;
}

/**
 * A page before its first order, member or item. Never a blank screen with a small icon: what the page will do
 * in three steps and the one thing to do now, beside a picture of the same page once it is full.
 */
export function StartPage({
  picture,
  page,
  title,
  body,
  steps,
  icons,
  action,
  className,
}: StartPageProps) {
  const titleId = React.useId();
  return (
    <div className={cn('@container flex flex-1 flex-col', className)}>
      <section
        aria-labelledby={titleId}
        className="grid overflow-hidden rounded-2xl border bg-card shadow-xs @2xl:max-h-160 @2xl:min-h-140 @2xl:flex-1 @2xl:grid-cols-2"
      >
        <div className="flex flex-col justify-center gap-6 p-5 @2xl:p-8 @4xl:p-10">
          <div className="flex flex-col gap-1.5">
            <h2 id={titleId} className="text-2xl leading-tight font-extrabold text-balance">
              {title}
            </h2>
            <p className="text-muted-foreground">{body}</p>
          </div>
          <ol className="flex flex-col gap-4">
            {steps.map((s, i) => {
              const Icon = icons[i];
              return (
                <li key={s.title} className="flex items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
                  >
                    {Icon ? <Icon className="size-5" /> : null}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-bold">{s.title}</span>
                    <span className="text-sm text-muted-foreground">{s.body}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          {action ? <div className="flex flex-wrap gap-2 max-sm:*:grow">{action}</div> : null}
        </div>
        <StartExample
          picture={picture}
          page={page}
          className="order-first h-52 @2xl:order-last @2xl:h-auto"
        />
      </section>
    </div>
  );
}

/** The page once it is full, cut off at the edge like something that goes on. */
export function StartExample({
  picture,
  page,
  className,
}: {
  picture: StartPicture;
  page: string;
  className?: string | undefined;
}) {
  const { kind } = useShop();
  const base = `${import.meta.env.BASE_URL}start/${kind}/${picture}`;
  const look = 'size-full object-cover object-left-top';
  return (
    <figure className={cn('relative overflow-hidden bg-primary-soft', className)}>
      <div className="absolute inset-x-5 top-5 bottom-0 overflow-hidden rounded-t-2xl border border-b-0 bg-background shadow-lg @2xl:inset-y-8 @2xl:right-0 @2xl:left-8 @2xl:rounded-l-2xl @2xl:rounded-tr-none @2xl:border-r-0 @2xl:border-b">
        <img
          src={`${base}.webp`}
          alt={startWords.exampleOf(page)}
          width={930}
          height={1020}
          loading="lazy"
          className={cn(look, 'dark:hidden')}
        />
        <img
          src={`${base}-dark.webp`}
          alt=""
          width={930}
          height={1020}
          loading="lazy"
          className={cn(look, 'hidden dark:block')}
        />
      </div>
      <figcaption className="absolute right-3 bottom-3 rounded-full border bg-card px-3 py-1 text-xs font-bold shadow-sm @2xl:right-4 @2xl:bottom-12">
        {startWords.example}
      </figcaption>
    </figure>
  );
}
