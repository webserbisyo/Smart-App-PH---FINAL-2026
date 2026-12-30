'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@smartapp/ui/lib/utils';
import { watchStage } from '../stage';

/** The bar at the bottom of a phone: there while the first screen's own Start button is out of sight. */
export function PhoneBar({ watchId, children }: { watchId: string; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const start = document.getElementById(watchId);
    return start ? watchStage(start, 0.01, (on) => setShown(!on)) : undefined;
  }, [watchId]);
  return (
    <div
      inert={!shown}
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t-2 border-land-ink bg-land-cream pb-safe transition-transform duration-slow md:hidden',
        shown ? 'translate-y-0' : 'translate-y-full',
      )}
    >
      <div className="flex items-center gap-3 px-4 py-2.5">{children}</div>
    </div>
  );
}
