'use client';

import type { ReactNode } from 'react';
import { useNow } from '@smartapp/data';

// Home is kept ready-made until the shop changes, so the page alone can't tell that an announcement's
// "Until" day has passed. The phone's own clock takes it off (T210).
export function UntilGate({
  endsAt,
  children,
}: {
  readonly endsAt: string | null;
  readonly children: ReactNode;
}) {
  const now = useNow();
  if (endsAt && now && new Date(now).getTime() > new Date(endsAt).getTime()) return null;
  return children;
}
