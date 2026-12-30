import * as React from 'react';
import {
  ArrowLeftRightIcon,
  BellRingIcon,
  ChevronsUpDownIcon,
  EyeOffIcon,
  LockIcon,
  MonitorIcon,
  PackageXIcon,
  SmartphoneIcon,
} from 'lucide-react';
import { doorWords, jobText, ringWords, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { SidebarMenuButton } from '@smartapp/ui/components/sidebar';
import type { NavItem } from '@smartapp/ui/lib/nav';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { RingSheet } from '../asks/ring-sheet.js';
import { useRingHere } from '../asks/use-ring-here.js';
import { useCan, type StaffHere } from '../me.js';
import { useShopKind } from '../shop.js';
import { StaffFace, staffName } from '../team/staff-face.js';
import { useOnlineStatus } from '../use-online-status.js';
import { useLock } from './use-lock.js';

// Loads the first time someone says what ran out.
const SoldOutSheet = React.lazy(() =>
  import('../catalog/sold-out-sheet.js').then((m) => ({ default: m.SoldOutSheet })),
);

/**
 * Where the owner has their account menu, the team has this (T227): who is logged in and one big way out. Switch
 * person locks the tablet, so nobody sells under another name.
 */
export function StaffMenu({
  staff,
  placement,
  more = [],
}: {
  staff: StaffHere;
  placement: 'sidebar' | 'top-bar';
  // The pages a phone's dock has no room for.
  more?: readonly NavItem[];
}) {
  const lock = useLock();
  const maySayOut = useCan('menu:sold_out');
  const online = useOnlineStatus();
  const [ranOut, setRanOut] = React.useState(false);
  const ring = useRingHere();
  const [ringOpen, setRingOpen] = React.useState(false);
  // Kept once opened, so it closes with its motion.
  const [sheetReady, setSheetReady] = React.useState(false);
  const { person, device } = staff;
  const job = jobText(person.role, useShopKind()).name;
  const own = device.kind === 'own';
  const DeviceIcon = own ? SmartphoneIcon : MonitorIcon;
  const lines = (
    <span className="grid min-w-0 flex-1 text-left text-sm leading-tight">
      <span className="truncate font-bold">{staffName(person)}</span>
      <span className="truncate text-xs text-muted-foreground">{job}</span>
    </span>
  );
  return (
    <>
      <DropdownMenu>
        {placement === 'sidebar' ? (
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="aria-expanded:bg-muted tablet-rail:size-11! tablet-rail:p-1.5!"
              />
            }
          >
            <StaffFace person={person} size="sm" />
            {lines}
            <ChevronsUpDownIcon className="ml-auto size-4 shrink-0" aria-hidden="true" />
          </DropdownMenuTrigger>
        ) : (
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-full"
                aria-label={`${staffName(person)}, ${job}`}
              />
            }
          >
            <StaffFace person={person} badge={false} className="size-9" />
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent
          side={placement === 'sidebar' ? 'right' : 'bottom'}
          align="end"
          sideOffset={6}
          className="w-72"
        >
          <RootMark mark="menu" />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center gap-3 p-2 text-foreground">
              <StaffFace person={person} />
              {lines}
            </DropdownMenuLabel>
            <Quiet icon={DeviceIcon}>{device.name}</Quiet>
            <Quiet icon={EyeOffIcon}>{doorWords.notShown}</Quiet>
          </DropdownMenuGroup>
          {more.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup aria-label={words.shell.mainNav}>
                {more.map((item) => (
                  <DropdownMenuItem key={item.id} className="min-h-11" render={item.link}>
                    {item.icon}
                    {item.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </>
          ) : null}
          {maySayOut ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-11"
                disabled={!online}
                onClick={() => {
                  setSheetReady(true);
                  setRanOut(true);
                }}
              >
                <PackageXIcon aria-hidden="true" />
                {doorWords.soldOut}
              </DropdownMenuItem>
            </>
          ) : null}
          {ring.may ? (
            <DropdownMenuItem className="min-h-11" onClick={() => setRingOpen(true)}>
              <BellRingIcon aria-hidden="true" />
              {ring.here.on ? ringWords.menuOn : ringWords.menuOff}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11 font-bold" onClick={() => lock()}>
            {own ? <LockIcon aria-hidden="true" /> : <ArrowLeftRightIcon aria-hidden="true" />}
            {own ? doorWords.lock : doorWords.switchPerson}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {ring.may ? <RingSheet here={ring.here} open={ringOpen} onOpenChange={setRingOpen} /> : null}
      {sheetReady ? (
        <React.Suspense fallback={null}>
          <SoldOutSheet open={ranOut} onOpenChange={setRanOut} />
        </React.Suspense>
      ) : null}
    </>
  );
}

function Quiet({ icon: Icon, children }: { icon: typeof LockIcon; children: React.ReactNode }) {
  return (
    <DropdownMenuLabel className="flex items-start gap-2 px-2 pt-0 pb-2 text-xs font-normal text-muted-foreground">
      <Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      {children}
    </DropdownMenuLabel>
  );
}
