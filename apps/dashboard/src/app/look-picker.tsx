import { APPEARANCES, settingsWords, type Appearance } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { setAppearance, useAppearance, type Look } from './appearance.js';

const W = settingsWords.account;

// A tiny page in the look's own tokens: side nav with its blue button, the page, one card. `className` clips
// the second half of System.
function MiniPage({ look, className }: { look: Look; className?: string }) {
  return (
    <span
      data-appearance={look}
      className={cn(
        'absolute inset-0 flex bg-background',
        look === 'light' ? 'light' : 'dark',
        className,
      )}
    >
      <span className="w-1/4 border-r border-sidebar-border bg-sidebar p-1">
        <span className="block h-1 rounded-full bg-primary" />
      </span>
      <span className="flex-1 p-1.5">
        <span className="block h-full rounded-sm border border-border bg-card" />
      </span>
    </span>
  );
}

/** The mini page for one choice; System shows half of each look it can turn into. */
export function LookPreview({ appearance }: { appearance: Appearance }) {
  return (
    <span
      aria-hidden="true"
      className="relative block h-12 w-full overflow-hidden rounded-md border border-border"
    >
      {appearance === 'system' ? (
        <>
          <MiniPage look="light" />
          <MiniPage look="dark" className="left-1/2" />
        </>
      ) : (
        <MiniPage look={appearance} />
      )}
    </span>
  );
}

/** The four looks as small pictures (T211): Settings, Your shop and /kit. The page changes at once. */
export function LookPicker({ className }: { className?: string }) {
  const appearance = useAppearance();
  return (
    <ToggleGroup
      aria-label={W.appearanceCard}
      value={[appearance]}
      onValueChange={(value) => {
        const next = APPEARANCES.find((a) => a === value[0]);
        if (next) setAppearance(next);
      }}
      className={cn('grid w-full grid-cols-2 sm:grid-cols-4', className)}
    >
      {APPEARANCES.map((a) => (
        <ToggleGroupItem
          key={a}
          value={a}
          variant="outline"
          className="h-auto flex-col items-stretch gap-2 rounded-xl p-2 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
        >
          <LookPreview appearance={a} />
          <span className="truncate">{W.appearance[a]}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
