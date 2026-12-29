import { teamWords, type TeamPerson } from '@smartapp/core';
import { cn } from 'cn';
import { dayOrClock, sinceText } from '@/app/team/when';

/** On now and where, or when they were last here. */
export function PersonLine({
  person,
  now,
  className,
}: {
  person: TeamPerson;
  now: Date;
  className?: string | undefined;
}) {
  if (person.onNow)
    return (
      <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
        <span className="shrink-0 font-semibold text-success-text">{teamWords.onNow}</span>
        {person.where ? (
          <span className="truncate text-muted-foreground">· {person.where}</span>
        ) : null}
      </span>
    );
  return (
    <span className={cn('truncate text-muted-foreground', className)}>
      {person.offAt
        ? teamWords.offSince(dayOrClock(person.offAt, now))
        : person.lastSeenAt
          ? teamWords.lastHere(sinceText(person.lastSeenAt, now))
          : teamWords.neverIn}
    </span>
  );
}
