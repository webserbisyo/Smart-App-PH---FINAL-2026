import * as React from 'react';
import {
  AccessibilityIcon,
  HandHeartIcon,
  MinusIcon,
  PlusIcon,
  UsersRoundIcon,
  XIcon,
} from 'lucide-react';
import {
  CARD_KINDS,
  CARD_NAME_MAX,
  CARD_NO_MIN,
  cardNo,
  DISCOUNT_CARDS_MAX,
  DISCOUNT_PEOPLE_MAX,
  discountWords,
  type CardKind,
  type DiscountInput,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ChoiceChips } from '@/app/choice-chips';

const W = discountWords;
const KIND_ICON = { senior: HandHeartIcon, pwd: AccessibilityIcon } as const;

/** A card being typed in. */
export interface CardDraft {
  key: number;
  kind: CardKind;
  idNo: string;
  name: string;
}

export interface CardsDraft {
  cards: readonly CardDraft[];
  // Who the bill is shared by.
  people: number;
}

export const newCards = (kind: CardKind): CardsDraft => ({
  cards: [{ key: 0, kind, idNo: '', name: '' }],
  people: 1,
});

type Problem = { field: 'number' | 'name'; text: string };

/** What is still wrong with one card, the first thing only. */
function problemOf(card: CardDraft, all: readonly CardDraft[]): Problem | null {
  if (card.idNo.length < CARD_NO_MIN) return { field: 'number', text: W.numberShort };
  const same = all.find((c) => c.kind === card.kind && c.idNo === card.idNo);
  if (same && same.key !== card.key) return { field: 'number', text: W.twice };
  return card.name.trim() === '' ? { field: 'name', text: W.nameMissing } : null;
}

const fieldId = (key: number, field: Problem['field']) => `discount-card-${key}-${field}`;

/** The box to go to when the button is pressed too early; null when every card is ready. */
export function firstGap({ cards }: CardsDraft): string | null {
  for (const card of cards) {
    const problem = problemOf(card, cards);
    if (problem) return fieldId(card.key, problem.field);
  }
  return null;
}

export const cardsInput = ({ cards, people }: CardsDraft): DiscountInput => ({
  kind: 'cards',
  people,
  cards: cards.map(({ kind, idNo, name }) => ({ kind, idNo, name: name.trim() })),
});

/**
 * The senior and PWD cards of a sale (T231). The law gives each card holder 20% off their own share, and asks the shop
 * to keep the name and the number, so both are needed; the amount works itself out.
 */
export function CardsFields({
  value,
  onChange,
  tried,
}: {
  value: CardsDraft;
  onChange: (value: CardsDraft) => void;
  // The button was pressed: say what is missing.
  tried: boolean;
}) {
  const { cards, people } = value;
  const several = cards.length > 1;
  const change = (key: number, patch: Partial<CardDraft>) =>
    onChange({ ...value, cards: cards.map((c) => (c.key === key ? { ...c, ...patch } : c)) });
  const add = () => {
    const last = cards[cards.length - 1];
    const next = { key: (last?.key ?? 0) + 1, kind: last?.kind ?? 'senior', idNo: '', name: '' };
    onChange({ cards: [...cards, next], people: Math.max(people, cards.length + 1) });
    // Straight to its number, so nobody hunts for the new box.
    setTimeout(() => document.getElementById(fieldId(next.key, 'number'))?.focus(), 0);
  };
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {cards.map((card, index) => (
          <li
            key={card.key}
            className="motion-safe:animate-in motion-safe:fade-in flex flex-col gap-3 rounded-2xl border bg-card p-3"
          >
            {several ? (
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">{W.cardOf(index + 1)}</span>
                <ChoiceChips
                  label={W.cardOf(index + 1)}
                  look="segments"
                  value={card.kind}
                  onChange={(kind) => change(card.key, { kind })}
                  className="ml-auto w-auto"
                  choices={CARD_KINDS.map((kind) => {
                    const Icon = KIND_ICON[kind];
                    return {
                      value: kind,
                      label: (
                        <>
                          <Icon aria-hidden="true" />
                          {W.tiles[kind]}
                        </>
                      ),
                    };
                  })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 md:size-9"
                  aria-label={W.removeCard(index + 1)}
                  onClick={() => {
                    const left = cards.filter((c) => c.key !== card.key);
                    // Two cards for two people goes back to one; a number they picked by hand stays.
                    onChange({
                      cards: left,
                      people: people === cards.length ? left.length : people,
                    });
                  }}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            <CardFields
              card={card}
              problem={tried ? problemOf(card, cards) : null}
              onChange={(patch) => change(card.key, patch)}
            />
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{W.look}</p>
      <div className="flex items-center gap-3 rounded-2xl border bg-card p-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
        >
          <UsersRoundIcon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-bold">{W.share}</span>
          <span className="text-xs text-muted-foreground">
            {people === 1 ? W.shareLine.one : W.shareLine.many(cards.length, people)}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 rounded-full bg-card md:size-10"
            aria-label={W.less}
            disabled={people <= cards.length}
            onClick={() => onChange({ ...value, people: people - 1 })}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
          <span
            className="min-w-8 text-center text-lg font-extrabold tabular-nums"
            aria-live="polite"
            aria-label={W.people(people)}
          >
            {people}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 rounded-full bg-card md:size-10"
            aria-label={W.more}
            disabled={people >= DISCOUNT_PEOPLE_MAX}
            onClick={() => onChange({ ...value, people: people + 1 })}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </span>
      </div>
      {cards.length < DISCOUNT_CARDS_MAX ? (
        <Button
          type="button"
          variant="ghost"
          className="h-11 gap-2 self-start font-semibold text-primary"
          onClick={add}
        >
          <PlusIcon aria-hidden="true" />
          {W.another}
        </Button>
      ) : null}
    </div>
  );
}

function CardFields({
  card,
  problem,
  onChange,
}: {
  card: CardDraft;
  problem: Problem | null;
  onChange: (patch: Partial<CardDraft>) => void;
}) {
  const number = fieldId(card.key, 'number');
  const name = fieldId(card.key, 'name');
  const bad = (field: Problem['field']) => problem?.field === field;
  const error = (field: Problem['field'], id: string) =>
    bad(field) ? <FieldError id={`${id}-error`}>{problem?.text}</FieldError> : null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field data-invalid={bad('number') || undefined}>
        <FieldLabel htmlFor={number}>{W.cardNoOf[card.kind]}</FieldLabel>
        <Input
          id={number}
          value={card.idNo}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          aria-invalid={bad('number') || undefined}
          aria-describedby={bad('number') ? `${number}-error` : undefined}
          className="h-12 text-lg font-bold tabular-nums"
          onChange={(e) => onChange({ idNo: cardNo(e.target.value) })}
        />
        {error('number', number)}
      </Field>
      <Field data-invalid={bad('name') || undefined}>
        <FieldLabel htmlFor={name}>{W.cardName}</FieldLabel>
        <Input
          id={name}
          value={card.name}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={CARD_NAME_MAX}
          aria-invalid={bad('name') || undefined}
          aria-describedby={bad('name') ? `${name}-error` : undefined}
          className="h-12 text-lg font-bold"
          onChange={(e) => onChange({ name: e.target.value })}
        />
        {error('name', name)}
      </Field>
    </div>
  );
}
