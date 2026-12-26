import { ArrowLeftRightIcon, ChevronsUpDownIcon, EyeOffIcon } from 'lucide-react';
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
import { useShop } from '../shop.js';
import { ABILITIES, roleLook } from './people.js';
import { StaffFace } from './staff-face.js';
import { usePro } from './store.js';
import { useMe } from './use-pro.js';

/**
 * Where the owner has their account menu, staff have this: who they are and one big way out. "Switch person"
 * locks the tablet, so nobody sells under another name.
 */
export function StaffMenu({ placement }: { placement: 'sidebar' | 'top-bar' }) {
  const me = useMe();
  const shop = useShop();
  const lock = usePro((s) => s.lock);
  const look = roleLook(me.role, shop.kind);
  const hidden = ABILITIES.flatMap((g) => g.rows)
    .filter((r) => r.access[me.role] === 'no')
    .map((r) => r.label);
  const lines = (
    <span className="grid flex-1 text-left text-sm leading-tight">
      <span className="truncate font-bold">{me.person.name}</span>
      <span className="truncate text-xs text-muted-foreground">{look.name}</span>
    </span>
  );
  return (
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
          <StaffFace person={me.person} size="sm" />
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
              aria-label={`${me.person.first}, ${look.name}`}
            />
          }
        >
          <StaffFace person={me.person} className="size-9" />
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent
        side={placement === 'sidebar' ? 'right' : 'bottom'}
        align="end"
        sideOffset={6}
        className="w-72"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 p-2 text-foreground">
            <StaffFace person={me.person} />
            {lines}
          </DropdownMenuLabel>
          <DropdownMenuLabel className="flex items-start gap-2 px-2 pb-2 text-xs font-normal text-muted-foreground">
            <EyeOffIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            Not shown to you: {hidden.slice(0, 3).join(', ').toLowerCase()}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11 font-bold" onClick={lock}>
          <ArrowLeftRightIcon aria-hidden="true" />
          Switch person
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
