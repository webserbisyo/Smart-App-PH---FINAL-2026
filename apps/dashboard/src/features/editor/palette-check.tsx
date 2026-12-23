import { CheckCircle2Icon, InfoIcon, TriangleAlertIcon } from 'lucide-react';
import {
  PALETTE_BLACK,
  contrastRatio,
  editorWords,
  hexToOklch,
  parseOklch,
  shopPalette,
  type ShopLook,
} from '@smartapp/core';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { cn } from 'cn';

const W = editorWords.brand;

/** True when the button colour is the owner's own colour, not a deeper shade of it. */
function keptExact(brandHex: string, shop10: string): boolean {
  const brand = hexToOklch(brandHex);
  const used = parseOklch(shop10);
  if (!brand || !used) return false;
  return Math.abs(brand.l - used.l) < 0.01;
}

/** Whether customers can read the colours (rule E7): one line, and each check with its ratio behind Details. */
export function PaletteCheck({ look }: { look: ShopLook }) {
  const p = shopPalette(look.brandColor, look.surface, look.pageColor, look.cardColor);
  // Links sit on cards and on the page; the harder of the two is the one that counts.
  const linkRatio = Math.min(
    contrastRatio(p.shop10Text, p.shop30),
    p.mixed ? contrastRatio(p.page.link, p.shop60) : contrastRatio(p.shop10Text, p.shop60),
  );
  const checks = [
    { label: W.checks.buttons, ratio: contrastRatio(p.shop10Foreground, p.shop10), min: 4.5 },
    { label: W.checks.links, ratio: linkRatio, min: 4.5 },
    { label: W.checks.body, ratio: contrastRatio(p.page.foreground, p.shop60), min: 4.5 },
    { label: W.checks.cards, ratio: contrastRatio(p.foreground, p.shop30), min: 4.5 },
    // A shape, not words: 3:1 is enough to see it (WCAG 1.4.11).
    { label: W.checks.standOut, ratio: contrastRatio(p.shop10, p.shop60), min: 3, shape: true },
  ].map((check) => ({ ...check, ok: check.ratio >= check.min - 0.05 }));
  let note: string = W.adjusted;
  if (p.shop10Foreground === PALETTE_BLACK) note = W.exactBlack;
  else if (keptExact(look.brandColor, p.shop10)) note = W.exactWhite;

  const allOk = checks.every((check) => check.ok);

  return (
    <Collapsible className="flex w-full flex-col gap-3">
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className={cn(
              'group flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3.5 text-left text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              allOk ? 'bg-success-soft text-success-text' : 'bg-warning-soft text-warning-text',
            )}
          />
        }
      >
        {allOk ? (
          <CheckCircle2Icon className="size-4.5 shrink-0" aria-hidden />
        ) : (
          <TriangleAlertIcon className="size-4.5 shrink-0" aria-hidden />
        )}
        <span className="min-w-0 flex-1">{allOk ? W.allReadable : W.someHard}</span>
        <span className="underline underline-offset-2 group-data-panel-open:hidden">
          {W.details}
        </span>
        <span className="hidden underline underline-offset-2 group-data-panel-open:inline">
          {W.hideDetails}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex max-h-vh-40 flex-col gap-3 overflow-y-auto">
        <ul className="flex flex-col gap-1.5">
          {checks.map((check) => (
            <li key={check.label} className="flex items-center gap-2 text-sm">
              {check.ok ? (
                <CheckCircle2Icon className="size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <TriangleAlertIcon className="size-4 shrink-0 text-warning-text" aria-hidden />
              )}
              <span className="min-w-0 flex-1">{check.label}</span>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {W.ratio(check.ratio)}
              </span>
              <span
                className={cn(
                  'text-xs font-medium',
                  check.ok ? 'text-success-text' : 'text-warning-text',
                )}
              >
                {check.ok ? (check.shape ? W.seen : W.passes) : check.shape ? W.hardToSee : W.hard}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex gap-2 text-xs text-muted-foreground">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            {note} {W.statusFixed}
          </span>
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}
