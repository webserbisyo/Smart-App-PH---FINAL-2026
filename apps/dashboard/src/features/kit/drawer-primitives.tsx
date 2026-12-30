import * as React from 'react';
import type { CashCount as Count } from '@smartapp/core';
import { CashCount } from '@/app/drawers/cash-count';
import { DrawerResult } from '@/app/drawers/drawer-result';
import { KitSection } from './kit-section.js';

/** The parts of the cash drawer (T232). */
export function DrawerPrimitiveSections() {
  const [count, setCount] = React.useState<Count>({ 100_000: 1, 10_000: 3, 2_000: 4 });
  return (
    <>
      <KitSection
        title="Count the cash (T232)"
        library="composition of shadcn Button, ReUI Number Field and Count up"
        path="apps/dashboard/src/app/drawers/cash-count.tsx"
        usedIn="My drawer: the count at the start, at the end and when somebody takes over"
      >
        <div className="mx-auto max-w-2xl">
          <CashCount count={count} onChange={setCount} />
        </div>
      </KitSection>
      <KitSection
        title="What a count says (T232)"
        library="ReUI Badge"
        path="apps/dashboard/src/app/drawers/drawer-result.tsx"
        usedIn="Team, Drawers: each closed drawer and its window"
      >
        <div className="flex flex-wrap gap-2">
          <DrawerResult gap={0} />
          <DrawerResult gap={-5_000} />
          <DrawerResult gap={500} />
          <DrawerResult gap={null} />
        </div>
      </KitSection>
    </>
  );
}
