import type * as React from 'react';
import { useOwnerLiveRefresh } from '@smartapp/data';
import { StaffContext, type StaffHere } from '../me.js';
import { ShopContext, type CurrentShop } from '../shop.js';
import { SupportBanner } from './support-banner.js';
import { UpdateBar } from './update-bar.js';
import { useAutoLock } from './use-lock.js';

/**
 * What the kitchen or packing screen needs around it (T228). Not the dashboard's shell: that one reads the orders, the
 * shop and the menu, and a kitchen login may read none of them.
 */
export function BoardShell({
  shop,
  staff,
  teamDevice,
  children,
}: {
  shop: CurrentShop;
  staff: StaffHere | null;
  teamDevice: boolean;
  children: React.ReactNode;
}) {
  return (
    <ShopContext value={shop}>
      <StaffContext value={staff}>
        <Watch teamDevice={teamDevice && staff?.person.role !== 'kitchen'} />
        {/* Exactly the screen: only the tickets scroll. */}
        <div className="flex h-dvh flex-col bg-background">
          <SupportBanner />
          {children}
        </div>
        <UpdateBar aboveDock={false} />
      </StaffContext>
    </ShopContext>
  );
}

/**
 * A kitchen login stays open: its hands are full, and the board has nothing to protect. Anyone else on the team's
 * tablet can reach orders and money from here, so for them it locks like every other page.
 */
function Watch({ teamDevice }: { teamDevice: boolean }) {
  useAutoLock(teamDevice);
  useOwnerLiveRefresh();
  return null;
}
