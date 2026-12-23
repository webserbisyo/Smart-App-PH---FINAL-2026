import { ChevronLeftIcon, SendIcon, XIcon, ZapIcon } from 'lucide-react';
import { editorWords, sectionIsOn, withSection, type EditorSection } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { cn } from 'cn';
import { AboutPanel } from './panels/about-panel.js';
import { AnnouncementPanel } from './panels/announcement-panel.js';
import { BannersPanel } from './panels/banners-panel.js';
import { BestSellersPanel } from './panels/best-sellers-panel.js';
import { BrandPanel } from './panels/brand-panel.js';
import { CategoriesPanel } from './panels/categories-panel.js';
import { ColoursPanel } from './panels/colours-panel.js';
import { ContactPanel } from './panels/contact-panel.js';
import { CoverPanel } from './panels/cover-panel.js';
import { FontsPanel } from './panels/fonts-panel.js';
import { HoursPanel } from './panels/hours-panel.js';
import { InfoPanel } from './panels/info-panel.js';
import { FavouritesPanel, MembersCountPanel } from './panels/owned-panels.js';
import { OpeningPanel } from './panels/opening-panel.js';
import { StampCardPanel } from './panels/stamp-card-panel.js';
import type { PanelProps } from './panel-types.js';
import { partTag, stampCardOff } from './parts.js';

const L = editorWords.list;

function PanelFields({ section, ...props }: PanelProps & { section: EditorSection }) {
  switch (section) {
    case 'brand':
      return <BrandPanel {...props} />;
    case 'colours':
      return <ColoursPanel {...props} />;
    case 'fonts':
      return <FontsPanel {...props} />;
    case 'opening':
      return <OpeningPanel {...props} />;
    case 'banners':
      return <BannersPanel {...props} />;
    case 'announcement':
      return <AnnouncementPanel {...props} />;
    case 'rewards':
      return <StampCardPanel {...props} />;
    case 'categories':
      return <CategoriesPanel {...props} />;
    case 'bestSellers':
      return <BestSellersPanel {...props} />;
    case 'favourites':
      return <FavouritesPanel />;
    case 'membersCount':
      return <MembersCountPanel {...props} />;
    case 'info':
      return <InfoPanel {...props} />;
    case 'cover':
      return <CoverPanel {...props} />;
    case 'about':
      return <AboutPanel {...props} />;
    case 'hours':
      return <HoursPanel {...props} />;
    case 'contact':
      return <ContactPanel {...props} />;
  }
}

/** Which way the part goes live (T207), so an owner never wonders if customers see it yet. */
function LiveTag({ section }: { section: EditorSection }) {
  const tag = partTag(section);
  if (!tag) return null;
  const waits = tag === 'publish';
  const Icon = waits ? SendIcon : ZapIcon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        waits ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success-text',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {editorWords.tag[tag]}
    </span>
  );
}

/** The picked part: its name, how it goes live and its switch on top, then what can change (T72, T207). */
export function PartPanel({
  section,
  onBack,
  onClose,
  onDone,
  ...props
}: PanelProps & {
  section: EditorSection;
  /** Tablets and phones: back to the list. */
  onBack?: (() => void) | undefined;
  /** Computers: back to Your shop page. */
  onClose?: (() => void) | undefined;
  /** Phones: closes the sheet. Parts with their own Save have that instead. */
  onDone?: (() => void) | undefined;
}) {
  const name = editorWords.sections[section];
  const on = sectionIsOn(props.content, section);
  const locked = section === 'rewards' && stampCardOff(props.shop);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          'flex shrink-0 items-center gap-3 px-4 md:px-5',
          props.phone ? 'border-b pb-3' : 'pt-4 pb-1',
        )}
      >
        {onBack ? (
          <Button
            variant="secondary"
            size="icon"
            className="size-11 shrink-0 rounded-xl"
            aria-label={editorWords.phone.backToList}
            onClick={onBack}
          >
            <ChevronLeftIcon />
          </Button>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <h2 className="max-w-full truncate text-lg leading-tight font-bold">{name}</h2>
          <LiveTag section={section} />
        </div>
        {on === null ? null : (
          <Switch
            checked={on && !locked}
            disabled={locked}
            aria-label={L.show(name)}
            onCheckedChange={(checked) =>
              props.update((c) => withSection(c, section, checked), `switch-${section}`)
            }
          />
        )}
        {onDone && partTag(section) !== 'live' ? (
          <Button
            variant="ghost"
            className="-mr-2 h-11 px-3 font-semibold text-primary"
            onClick={onDone}
          >
            {editorWords.phone.done}
          </Button>
        ) : null}
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2 size-9 shrink-0 text-muted-foreground pointer-coarse:size-11"
            aria-label={editorWords.phone.close}
            onClick={onClose}
          >
            <XIcon />
          </Button>
        ) : null}
      </div>
      <PanelFields section={section} {...props} />
    </div>
  );
}
