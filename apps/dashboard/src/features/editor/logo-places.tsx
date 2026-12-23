import type { LogoShape } from '@smartapp/core';
import { editorWords } from '@smartapp/core';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { PanelHeading } from './panels/panel-body.js';
import { lookVars } from './style-card.js';

const W = editorWords.brand;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

function Mark({
  logo,
  name,
  shape,
  className,
}: {
  logo: string | null;
  name: string;
  shape: LogoShape;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden bg-(--sp-10) font-semibold text-(--sp-10-fg)',
        shape === 'circle' ? 'rounded-full' : 'rounded-xl',
        className,
      )}
    >
      {logo ? <img src={logo} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}

/** The logo where customers see it outside the page (decisions T76 C7, T207), in the shop's own colours. */
export function LogoPlaces({
  look,
  logo,
  name,
}: {
  look: Parameters<typeof lookVars>[0] & { logoShape: LogoShape };
  logo: string | null;
  name: string;
}) {
  const tile = 'flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-muted/60 px-1 pt-3 pb-2.5';
  const caption = 'text-center text-xs font-medium';
  const picture = 'flex h-12 items-center justify-center';
  return (
    <section className="flex flex-col gap-3">
      <PanelHeading>{W.places}</PanelHeading>
      <div className="grid grid-cols-3 gap-2.5" style={cssVars(lookVars(look).vars)}>
        <div className={tile}>
          <span className={picture}>
            <Mark
              logo={logo}
              name={name}
              shape="rounded"
              className="size-11.5 rounded-xl text-sm"
            />
          </span>
          <span className={caption}>{W.placeIcon}</span>
        </div>
        <div className={tile}>
          <span className={picture}>
            <span className="flex h-12 w-8 items-center justify-center rounded-lg border border-border bg-(--sp-60)">
              <Mark logo={logo} name={name} shape="rounded" className="size-5 rounded-sm text-xs" />
            </span>
          </span>
          <span className={caption}>{W.placeSplash}</span>
        </div>
        <div className={tile}>
          <span className={picture}>
            <span className="flex items-center gap-1.5 rounded-lg border border-border bg-card p-1.5">
              <Mark logo={logo} name={name} shape="rounded" className="size-7 rounded-md text-xs" />
              <span aria-hidden className="flex flex-col gap-1">
                <span className="h-1 w-7 rounded-full bg-muted-foreground/60" />
                <span className="h-1 w-4 rounded-full bg-muted-foreground/30" />
              </span>
            </span>
          </span>
          <span className={caption}>{W.placeShare}</span>
        </div>
      </div>
      {/* iPhone never updates an added app's icon (2026-12-05), so a new logo needs a word here. */}
      <p className="text-xs text-muted-foreground">{W.iconNote}</p>
    </section>
  );
}
