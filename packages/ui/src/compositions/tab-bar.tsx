'use client';

import { createContext, use, type ComponentProps } from 'react';
import { cn } from 'cn';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@smartapp/ui/components/tabs';

/**
 * The one tab bar for screens (decision T161b). Screens import Tabs from here, never from the installed
 * `components/tabs` (a guard test in `tooling/tab-bar-guard.test.ts` fails the build if they do).
 *
 * Why: the installed list has a fixed 32 px height, but our tab buttons are taller (44 px touch target on
 * a phone, docs/ux.md). Every screen had to remember a hidden `h-auto` on the list; when one forgot, the
 * white pill stuck out of the grey bar. Here the bar always grows with its buttons, and the buttons get
 * their height from the look:
 * - `panel` (dashboard): 44 px on a phone, 36 px from md, the installed rounded corners.
 * - `pill` (storefront): 44 px at every width, fully rounded, 16 px text, like the shop's other buttons.
 */
export type TabBarLook = 'panel' | 'pill';

const LookContext = createContext<TabBarLook>('panel');

type TabBarProps = ComponentProps<typeof TabsList> & { look?: TabBarLook };

function TabBar({ look = 'panel', className, ...props }: TabBarProps) {
  return (
    <LookContext value={look}>
      <TabsList
        className={cn(
          'group-data-horizontal/tabs:h-auto',
          look === 'pill' ? 'rounded-full p-1' : null,
          className,
        )}
        {...props}
      />
    </LookContext>
  );
}

function TabBarItem({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
  const look = use(LookContext);
  return (
    <TabsTrigger
      className={cn(look === 'pill' ? 'h-11 rounded-full text-base' : 'h-11 md:h-9', className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabBar, TabBarItem };
