import { createElement } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, CircleAlertIcon } from 'lucide-react';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import type { SettingsSection } from './sections.js';
import type { SectionStatus, StatusTone } from './status.js';

const TONE_TEXT: Record<StatusTone, string> = {
  ok: 'text-muted-foreground',
  warning: 'text-warning-text',
  danger: 'text-destructive-text',
};

/**
 * One settings section (T194): its icon, its name and one line on what is set now. Laptops and tablets list them
 * on the left with the open one lit; a phone lists them as the Settings page, each with an arrow.
 */
export function SectionLink({
  section,
  status,
  active = false,
  arrow = false,
  className,
}: {
  section: SettingsSection;
  status: SectionStatus | null;
  active?: boolean;
  arrow?: boolean;
  className?: string | undefined;
}) {
  const alert = status !== null && status.tone !== 'ok';
  return (
    <Item
      render={createElement(Link, {
        to: section.to,
        'aria-current': active ? 'page' : undefined,
      })}
      className={cn(
        'min-h-14 flex-nowrap gap-3 px-3 py-1.5',
        active && 'bg-primary-soft hover:bg-primary-soft!',
        className,
      )}
    >
      <ItemMedia
        className={cn(
          'size-9 translate-y-0! self-center! rounded-lg [&_svg]:size-4.5',
          active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
        )}
      >
        {createElement(section.icon, { 'aria-hidden': true })}
      </ItemMedia>
      <ItemContent className="min-w-0 gap-0">
        <ItemTitle className={cn('font-bold', active && 'text-primary')}>{section.label}</ItemTitle>
        {status ? (
          <ItemDescription
            className={cn('flex items-center gap-1 text-xs', TONE_TEXT[status.tone])}
          >
            {alert ? <CircleAlertIcon className="size-3.5 shrink-0" aria-hidden /> : null}
            <span className="truncate">{status.line}</span>
          </ItemDescription>
        ) : (
          <Skeleton className="mt-1 h-3 w-32" />
        )}
      </ItemContent>
      {arrow ? (
        <ItemActions>
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
        </ItemActions>
      ) : null}
    </Item>
  );
}
