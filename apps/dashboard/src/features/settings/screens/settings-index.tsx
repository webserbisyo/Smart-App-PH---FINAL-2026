import { Navigate } from '@tanstack/react-router';
import { settingsWords } from '@smartapp/core';
import { ItemGroup } from '@smartapp/ui/components/item';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { PageHead } from '@/app/shell/page-bar';
import { SectionLink } from '../section-link.js';
import { SETTINGS_GROUPS } from '../sections.js';
import { useSettingsSections } from '../use-sections.js';
import { useSectionStatuses } from '../use-status.js';

/**
 * /settings: on a phone, every section in its group with one line on what is set now (decision T64). A tablet or
 * laptop already has that list on the left, so it opens the first section instead of showing it twice (T194).
 */
export function SettingsIndexScreen() {
  const formFactor = useFormFactor();
  if (formFactor !== 'phone') return <Navigate to="/settings/shop" replace />;
  return <SettingsList />;
}

function SettingsList() {
  const statusOf = useSectionStatuses();
  const sections = useSettingsSections();
  return (
    <div className="flex min-h-full flex-col pb-24">
      <PageHead title={settingsWords.title} />
      <nav aria-label={settingsWords.sections} className="flex w-full flex-col gap-5 px-4 pt-4">
        {SETTINGS_GROUPS.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`settings-group-${group.id}`}
            className="flex flex-col gap-2"
          >
            <h2
              id={`settings-group-${group.id}`}
              className="px-1 text-sm font-bold text-muted-foreground"
            >
              {group.label}
            </h2>
            <ItemGroup className="gap-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {sections
                .filter((section) => section.group === group.id)
                .map((section) => (
                  <SectionLink
                    key={section.id}
                    section={section}
                    status={statusOf(section.id)}
                    arrow
                    className="min-h-16 rounded-none border-x-0 border-t-0 last:border-b-0"
                  />
                ))}
            </ItemGroup>
          </section>
        ))}
        <p className="px-1 text-xs text-muted-foreground">{settingsWords.elsewhere}</p>
      </nav>
    </div>
  );
}
