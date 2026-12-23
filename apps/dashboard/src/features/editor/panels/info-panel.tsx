import { ChevronRightIcon, EyeIcon } from 'lucide-react';
import {
  coverOf,
  editorWords,
  formatPhPhone,
  manilaDate,
  todayHoursText,
  words,
  type EditorSection,
} from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { PART_ICONS } from '../parts.js';
import { PanelBody } from './panel-body.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.info;
const ROWS = [
  'cover',
  'hours',
  'contact',
  'about',
  'membersCount',
] as const satisfies readonly EditorSection[];

/** The Shop info card (T207): what is on it, each one tap from being changed. */
export function InfoPanel({ content, shop, onSelect, onPage }: PanelProps) {
  const now = useNow();
  const lines: Record<(typeof ROWS)[number], string> = {
    cover: content.look.cover ? W.coverSet : coverOf(content.look) ? W.coverNone : W.coverColour,
    hours: shop && now ? W.hours(todayHoursText(shop.storefront, manilaDate(now))) : '',
    contact: shop?.storefront.info.contact.phone
      ? formatPhPhone(shop.storefront.info.contact.phone)
      : W.noPhone,
    about: W.letters((content.about ?? '').trim().length),
    membersCount: shop ? words.storefrontShell.home.membersCount(shop.storefront.membersCount) : '',
  };
  return (
    <PanelBody>
      <p className="text-sm text-muted-foreground">{W.intro}</p>
      <ul className="-mt-2 divide-y">
        {ROWS.map((section) => {
          const Icon = PART_ICONS[section];
          return (
            <li key={section}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                onClick={() => onSelect(section)}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold">{editorWords.sections[section]}</span>
                  <span className="truncate text-sm text-muted-foreground">{lines[section]}</span>
                </span>
                <ChevronRightIcon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="outline"
        className="h-12 w-full rounded-xl font-semibold"
        onClick={() => onPage('about')}
      >
        <EyeIcon aria-hidden />
        {W.open}
      </Button>
    </PanelBody>
  );
}
