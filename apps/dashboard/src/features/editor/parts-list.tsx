import { SparklesIcon } from 'lucide-react';
import {
  editorWords,
  sectionIsOn,
  withSection,
  type EditorSection,
  type PublicShop,
  type StorefrontContent,
} from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { PART_GROUPS, PART_ICONS, partNote, stampCardOff } from './parts.js';

const L = editorWords.list;

export interface PartsListProps {
  content: StorefrontContent;
  shop: PublicShop | undefined;
  selected: EditorSection | null;
  onSelect: (section: EditorSection) => void;
  onHover: (section: EditorSection | null) => void;
  update: (fn: (content: StorefrontContent) => StorefrontContent, key?: string) => void;
  /** Example content in the preview's empty parts (T166). */
  examples: boolean;
  onExamples: (on: boolean) => void;
  /** Phones: the sheet's title row with Done. */
  onDone?: (() => void) | undefined;
}

/** Every part of the shop in one short list, with its switch and what is missing (decisions T72, T207). */
export function PartsList({
  content,
  shop,
  selected,
  onSelect,
  onHover,
  update,
  examples,
  onExamples,
  onDone,
}: PartsListProps) {
  const now = useNow();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {onDone ? (
        <div className="flex shrink-0 items-center justify-between border-b px-4 pb-3">
          <h2 className="text-lg font-bold">{editorWords.phone.sections}</h2>
          <Button variant="ghost" className="h-11 px-3 font-semibold text-primary" onClick={onDone}>
            {editorWords.phone.done}
          </Button>
        </div>
      ) : null}
      <ScrollHint className="touch-pan-y">
        <nav aria-label={L.title} className="flex flex-col gap-2 px-2.5 pt-2.5 pb-2">
          {PART_GROUPS.map((group) => (
            <section key={group.id}>
              <h3 className="px-3 pb-0.5 text-xs font-medium text-muted-foreground">
                {L.groups[group.id]}
              </h3>
              <ul>
                {group.parts.map((section) => {
                  const Icon = PART_ICONS[section];
                  const on = sectionIsOn(content, section);
                  const locked = section === 'rewards' && stampCardOff(shop);
                  const name = editorWords.sections[section];
                  const isSelected = selected === section;
                  const note =
                    on === false && !locked ? null : partNote(section, content, shop, now);
                  return (
                    <li
                      key={section}
                      className={cn(
                        'flex items-center gap-1 rounded-xl pr-3 transition-colors duration-base',
                        isSelected ? 'bg-primary-soft' : 'hover-hover:hover:bg-muted',
                      )}
                      onPointerEnter={() => onHover(section)}
                      onPointerLeave={() => onHover(null)}
                    >
                      <button
                        type="button"
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl pl-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => onSelect(section)}
                        onFocus={() => onHover(section)}
                        onBlur={() => onHover(null)}
                      >
                        <Icon
                          className={cn(
                            'size-4.5 shrink-0',
                            isSelected ? 'text-primary' : 'text-muted-foreground',
                          )}
                          aria-hidden
                        />
                        <span
                          className={cn(
                            'truncate text-sm font-medium',
                            isSelected && 'text-primary',
                            !isSelected && on === false && 'text-muted-foreground',
                          )}
                        >
                          {name}
                        </span>
                        {note ? (
                          <span
                            className={cn(
                              'ml-auto shrink-0 text-xs',
                              note.missing
                                ? 'rounded-full bg-warning-soft px-2 py-0.5 font-semibold text-warning-text'
                                : 'text-muted-foreground',
                            )}
                          >
                            {note.text}
                          </span>
                        ) : null}
                      </button>
                      {on === null ? null : (
                        <Switch
                          checked={on && !locked}
                          disabled={locked}
                          aria-label={L.show(name)}
                          onCheckedChange={(checked) =>
                            update((c) => withSection(c, section, checked), `switch-${section}`)
                          }
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </ScrollHint>
      <div className="mx-2.5 flex min-h-12 shrink-0 items-center gap-3 border-t px-3">
        <SparklesIcon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
        <label htmlFor="editor-examples" className="min-w-0 flex-1 text-sm font-medium">
          {L.examples}
        </label>
        <Switch
          id="editor-examples"
          checked={examples}
          onCheckedChange={onExamples}
          aria-describedby="editor-examples-hint"
        />
        <span id="editor-examples-hint" className="sr-only">
          {L.examplesHint}
        </span>
      </div>
    </div>
  );
}
