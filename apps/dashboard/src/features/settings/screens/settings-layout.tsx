import { useState } from 'react';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { settingsWords } from '@smartapp/core';
import { ItemGroup } from '@smartapp/ui/components/item';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { PaneTitle } from '@/app/shell/page-bar';
import { SaveSlot } from '../save-slot.js';
import { SectionLink } from '../section-link.js';
import { SETTINGS_GROUPS } from '../sections.js';
import { useSettingsSections } from '../use-sections.js';
import { useSectionStatuses } from '../use-status.js';

/**
 * Tablet and laptop (T194): the sections on the left with one line on what is set now, the open one on the right.
 * On a laptop the two are panes from top to bottom, each scrolling on its own. A phone shows just the open page
 * (its list is /settings).
 */
export function SettingsLayout() {
  const formFactor = useFormFactor();
  if (formFactor === 'phone') return <Outlet />;
  return <SettingsPanes laptop={formFactor === 'desktop'} />;
}

function SettingsPanes({ laptop }: { laptop: boolean }) {
  const sections = useSettingsSections();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const current = sections.find((section) => section.to === pathname);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  return (
    <div className={cn('flex', laptop ? 'h-dvh min-h-105' : 'flex-1')}>
      <div className="flex w-64 shrink-0 flex-col border-r border-border">
        {laptop ? <PaneTitle title={settingsWords.title} /> : null}
        <SectionNav
          pathname={pathname}
          className={laptop ? 'min-h-0 flex-1 overflow-y-auto pb-4' : 'sticky top-16 py-4'}
        />
      </div>
      <SaveSlot value={slot}>
        <div className="flex min-w-0 flex-1 flex-col">
          {laptop ? (
            <div className="flex h-shell-header shrink-0 items-center gap-3 px-6">
              <h2 className="min-w-0 flex-1 truncate text-xl font-extrabold">
                {current?.label ?? settingsWords.title}
              </h2>
              <div ref={setSlot} />
            </div>
          ) : null}
          {/* A new section starts at its top. */}
          <div
            key={pathname}
            className={cn('flex flex-col', laptop ? 'min-h-0 flex-1 overflow-y-auto' : 'flex-1')}
          >
            <Outlet />
          </div>
        </div>
      </SaveSlot>
    </div>
  );
}

function SectionNav({ pathname, className }: { pathname: string; className: string }) {
  const sections = useSettingsSections();
  const statusOf = useSectionStatuses();
  return (
    <nav aria-label={settingsWords.sections} className={cn('flex flex-col gap-4 px-3', className)}>
      {SETTINGS_GROUPS.map((group) => (
        <section
          key={group.id}
          aria-labelledby={`settings-group-${group.id}`}
          className="flex flex-col gap-1"
        >
          <h3
            id={`settings-group-${group.id}`}
            className="px-3 text-xs font-bold text-muted-foreground"
          >
            {group.label}
          </h3>
          <ItemGroup className="gap-0.5">
            {sections
              .filter((section) => section.group === group.id)
              .map((section) => (
                <SectionLink
                  key={section.id}
                  section={section}
                  status={statusOf(section.id)}
                  active={pathname === section.to}
                />
              ))}
          </ItemGroup>
        </section>
      ))}
      <p className="px-3 text-xs text-muted-foreground">{settingsWords.elsewhere}</p>
    </nav>
  );
}
