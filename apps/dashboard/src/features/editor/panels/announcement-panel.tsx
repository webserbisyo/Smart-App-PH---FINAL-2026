import * as React from 'react';
import {
  CalendarIcon,
  CheckCircle2Icon,
  InfoIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  ANNOUNCEMENT_TONES,
  addDays,
  editorWords,
  formatManila,
  manilaDate,
  manilaToDate,
  withSection,
  type Announcement,
  type AnnouncementTone,
  type StorefrontContent,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { Textarea } from '@smartapp/ui/components/textarea';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { CountedLabel } from './field-count.js';
import { PanelBody } from './panel-body.js';
import { SEGMENT_GROUP, SEGMENT_ITEM } from './segment.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.announcement;
const MAX = 200;
const IDEAS = ['closed', 'delivery', 'item', 'soldOut'] as const;
const HIDES = ['tonight', 'tomorrow', 'pick', 'never'] as const;
type Hide = (typeof HIDES)[number];

const TONE_ICONS: Record<AnnouncementTone, typeof InfoIcon> = {
  info: InfoIcon,
  warning: TriangleAlertIcon,
  success: CheckCircle2Icon,
};

function withAnnouncement(c: StorefrontContent, next: Announcement | null): StorefrontContent {
  // Writing a message shows the part; it is the only reason to write one.
  const shown =
    c.look.announcement === null && next !== null ? withSection(c, 'announcement', true) : c;
  return { ...shown, look: { ...shown.look, announcement: next } };
}

/** The end of a Manila day, when the message hides itself. */
const endOf = (day: string) => manilaToDate(day, '24:00').toISOString();
// "24:00" is the next day's first moment, so a minute earlier is the day the owner picked.
const dayOf = (endsAt: string) => manilaDate(new Date(new Date(endsAt).getTime() - 60_000));
const dayText = (day: string) => formatManila(manilaToDate(day, '12:00'), 'date');

/** A message near the top of Home (T207): a starter to edit, how it looks, and when it hides itself. */
export function AnnouncementPanel({ content, update }: PanelProps) {
  const current = content.look.announcement;
  const today = manilaDate(new Date());
  const tomorrow = addDays(today, 1);
  const day = current?.endsAt ? dayOf(current.endsAt) : null;
  // "Pick a day" stays picked while its date is still tonight's or tomorrow's.
  const [picking, setPicking] = React.useState(false);
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  let hide: Hide = 'pick';
  if (day === null) hide = 'never';
  else if (!picking && day === today) hide = 'tonight';
  else if (!picking && day === tomorrow) hide = 'tomorrow';

  const set = (patch: Partial<Announcement>, key: string) =>
    update((c) => {
      const base = c.look.announcement ?? { text: '', tone: 'info', endsAt: null };
      const next = { ...base, ...patch };
      return withAnnouncement(c, next.text.trim() ? next : null);
    }, key);

  const start = (idea: (typeof IDEAS)[number]) => {
    const { text, tone } = W.ideas[idea];
    const until = idea === 'closed' ? tomorrow : today;
    set(
      { text: text(dayText(tomorrow)), tone, endsAt: idea === 'item' ? null : endOf(until) },
      `announcement-idea-${idea}`,
    );
    setPicking(false);
    // Ready to finish the sentence, at its end.
    window.requestAnimationFrame(() => {
      const box = textRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  };

  const hideOn = (next: Hide) => {
    setPicking(next === 'pick');
    if (next === 'never') set({ endsAt: null }, 'announcement-ends');
    else if (next === 'tonight') set({ endsAt: endOf(today) }, 'announcement-ends');
    else set({ endsAt: endOf(day ?? tomorrow) }, 'announcement-ends');
    if (next === 'tomorrow') set({ endsAt: endOf(tomorrow) }, 'announcement-ends');
  };

  return (
    <PanelBody>
      <Field>
        <CountedLabel htmlFor="editor-announcement" used={current?.text.length ?? 0} max={MAX}>
          {W.text}
        </CountedLabel>
        <Textarea
          ref={textRef}
          id="editor-announcement"
          value={current?.text ?? ''}
          maxLength={MAX}
          rows={3}
          placeholder={W.placeholder}
          onChange={(e) => set({ text: e.target.value }, 'announcement-text')}
        />
        <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label={W.ideasLabel}>
          {IDEAS.map((idea) => (
            <Button
              key={idea}
              variant="outline"
              className="h-10 rounded-full px-3.5 font-semibold pointer-coarse:h-11"
              onClick={() => start(idea)}
            >
              {W.ideas[idea].label}
            </Button>
          ))}
        </div>
      </Field>
      {current ? null : <p className="text-sm text-muted-foreground">{W.needsText}</p>}
      <Field>
        <FieldLabel>{W.tone}</FieldLabel>
        <ToggleGroup
          aria-label={W.tone}
          value={current ? [current.tone] : []}
          disabled={!current}
          onValueChange={(value) => {
            const tone = ANNOUNCEMENT_TONES.find((t) => t === value[0]);
            if (tone) set({ tone }, 'announcement-tone');
          }}
          className={SEGMENT_GROUP}
        >
          {ANNOUNCEMENT_TONES.map((tone) => {
            const Icon = TONE_ICONS[tone];
            return (
              <ToggleGroupItem key={tone} value={tone} className={SEGMENT_ITEM}>
                <Icon aria-hidden />
                {W.tones[tone]}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </Field>
      <Field>
        <FieldLabel>{W.ends}</FieldLabel>
        <ToggleGroup
          aria-label={W.ends}
          value={current ? [hide] : []}
          disabled={!current}
          onValueChange={(value) => {
            const next = HIDES.find((h) => h === value[0]);
            if (next) hideOn(next);
          }}
          className={SEGMENT_GROUP}
        >
          {HIDES.map((h) => (
            <ToggleGroupItem key={h} value={h} className={SEGMENT_ITEM}>
              {W.hides[h]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {current && hide === 'pick' ? (
          <InputGroup className="mt-1 h-11">
            <InputGroupAddon>
              <CalendarIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="date"
              aria-label={W.pickDay}
              min={today}
              value={day ?? ''}
              onChange={(e) => {
                if (e.target.value) set({ endsAt: endOf(e.target.value) }, 'announcement-ends');
              }}
            />
          </InputGroup>
        ) : null}
        {day ? <FieldDescription>{W.endsHelp(dayText(day))}</FieldDescription> : null}
      </Field>
      {current ? (
        <Button
          variant="ghost"
          className="h-11 self-start text-destructive hover:text-destructive md:h-9"
          onClick={() => update((c) => withAnnouncement(c, null), 'announcement-remove')}
        >
          <Trash2Icon />
          {W.remove}
        </Button>
      ) : null}
    </PanelBody>
  );
}
