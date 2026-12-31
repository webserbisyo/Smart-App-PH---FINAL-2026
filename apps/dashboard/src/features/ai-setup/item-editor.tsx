import * as React from 'react';
import {
  CircleAlertIcon,
  HelpCircleIcon,
  PlusIcon,
  RefreshCwIcon,
  SmileIcon,
  XIcon,
} from 'lucide-react';
import {
  aiSetupWords,
  formatPeso,
  guessIconKey,
  sameNameKey,
  VARIANT_LIMITS,
  type AiItem,
  type OwnerItem,
} from '@smartapp/core';
import { useOwnerCategories, useOwnerOptionGroups } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Label } from '@smartapp/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@smartapp/ui/components/select';
import { Textarea } from '@smartapp/ui/components/textarea';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { IconGrid } from '@/app/catalog/icon-grid';
import { CHOICE_CHIP, ChoiceChips } from '@/app/choice-chips';
import { ImageUploadRow } from '@/app/image-upload-row';
import { PesoInput } from '@/app/peso-input';
import type { DraftApi, ItemState, SetupDraft } from './draft.js';
import { ItemFace } from './item-face.js';
import { PriceRows } from './price-rows.js';

const M = aiSetupWords.menu;
const I = aiSetupWords.item;
const PHOTO_SIDE = 1200;
const NEW = '__new__';

export interface ItemEditorProps {
  item: AiItem;
  state: ItemState;
  draft: SetupDraft;
  api: DraftApi;
  shopItems: readonly OwnerItem[];
}

/** One item of the draft, every part of it in one place (T254): the question first, then name to add-ons. */
export function ItemEditor({ item, state, draft, api, shopItems }: ItemEditorProps) {
  const { data: categories } = useOwnerCategories();
  const { data: groups } = useOwnerOptionGroups();
  const [picking, setPicking] = React.useState(false);
  const [naming, setNaming] = React.useState(false);
  const id = React.useId();

  const set = (patch: Partial<AiItem>) =>
    api.edit('menu', (r) => ({
      ...r,
      items: r.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)),
    }));

  const names = uniqueNames([
    ...(categories ?? []).map((c) => c.name),
    ...draft.reading.categories.map((c) => c.name),
    ...draft.reading.items.map((i) => i.category),
  ]);
  const addOns = uniqueNames([
    ...(groups ?? []).map((g) => g.name),
    ...draft.reading.addOns.map((g) => g.name),
  ]);
  const old = 'id' in state ? shopItems.find((i) => i.id === state.id) : undefined;
  // Already in the menu: only its prices can change from here, so only those are asked.
  const pricesOnly = old !== undefined;

  return (
    <div className="flex flex-col gap-5">
      {old ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-info/20 bg-info-soft p-3.5">
          <div className="flex items-start gap-2.5 text-sm">
            <RefreshCwIcon className="mt-0.5 size-4 shrink-0 text-info-text" aria-hidden="true" />
            <div>
              <p className="font-semibold">{M.sameAsk}</p>
              <p className="text-muted-foreground">{M.sameNow(formatPeso(old.basePrice))}</p>
            </div>
          </div>
          <ChoiceChips
            label={M.sameAsk}
            value={draft.same[item.id] ?? null}
            choices={[
              { value: 'update', label: M.sameUpdate },
              { value: 'skip', label: M.sameSkip },
            ]}
            onChange={(choice) =>
              api.update((d) => ({ ...d, same: { ...d.same, [item.id]: choice } }))
            }
          />
        </section>
      ) : null}
      {item.ask && state.kind !== 'skip' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-3.5">
          <div className="flex items-start gap-2.5 text-sm">
            <HelpCircleIcon
              className="mt-0.5 size-4 shrink-0 text-warning-text"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-warning-text">{I.question}</p>
              <p>{item.ask}</p>
            </div>
          </div>
          <Button
            variant="outline"
            className="h-11 self-start bg-card md:h-9"
            disabled={item.price === null}
            onClick={() => set({ ask: null })}
          >
            {I.answered}
          </Button>
        </section>
      ) : null}
      {state.kind === 'problem' && state.problem !== 'no_price' ? (
        <p className="flex items-center gap-2 text-sm font-medium text-destructive-text">
          <CircleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          {M.problems[state.problem]}
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        <div className={pricesOnly ? 'hidden' : 'col-span-2 flex flex-col gap-1.5'}>
          <Label htmlFor={`${id}-name`}>{I.name}</Label>
          <Input
            id={`${id}-name`}
            value={item.name}
            maxLength={80}
            className="h-11 md:h-9"
            aria-invalid={item.name.trim() === '' || undefined}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-price`}>{I.price}</Label>
          <PesoInput
            id={`${id}-price`}
            value={item.price ?? 0}
            invalid={item.price === null}
            onChange={(price) => set({ price: price > 0 ? price : null })}
          />
        </div>
      </div>

      {pricesOnly ? null : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-category`}>{I.category}</Label>
            {naming ? (
              <Input
                id={`${id}-category`}
                autoFocus
                maxLength={40}
                placeholder={I.newCategory}
                className="h-11 md:h-9"
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (name) set({ category: name });
                  setNaming(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            ) : (
              <Select
                items={names.map((name) => ({ value: name, label: name }))}
                value={names.find((n) => sameNameKey(n) === sameNameKey(item.category)) ?? null}
                onValueChange={(value) => {
                  if (value === NEW) setNaming(true);
                  else if (value) set({ category: value });
                }}
              >
                <SelectTrigger id={`${id}-category`} className="h-11! w-full md:h-9!">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {names.map((name) => (
                    <SelectItem key={name} value={name} className="min-h-11 md:min-h-9">
                      {name}
                    </SelectItem>
                  ))}
                  <SelectItem value={NEW} className="min-h-11 text-primary md:min-h-9">
                    <PlusIcon aria-hidden="true" />
                    {I.newCategory}
                  </SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-about`}>{I.description}</Label>
            <Textarea
              id={`${id}-about`}
              value={item.description ?? ''}
              maxLength={300}
              placeholder={I.descriptionHint}
              className="min-h-16"
              onChange={(e) => set({ description: e.target.value || null })}
            />
          </div>

          <section className="flex flex-col gap-3 rounded-2xl border p-3.5">
            {item.photo ? null : (
              <div className="flex items-center gap-3">
                <ItemFace item={item} className="size-16 rounded-2xl" />
                <p className="min-w-0 flex-1 text-sm text-muted-foreground">{I.iconNow}</p>
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  aria-expanded={picking}
                  onClick={() => setPicking((v) => !v)}
                >
                  <SmileIcon aria-hidden="true" />
                  {I.changeIcon}
                </Button>
              </div>
            )}
            {picking && !item.photo ? (
              <IconGrid
                selected={item.icon}
                iconStyle="3d"
                suggestions={suggestionsFor(item, draft)}
                onPick={(icon) => {
                  set({ icon });
                  setPicking(false);
                }}
              />
            ) : null}
            <ImageUploadRow
              id={`${id}-photo`}
              kind="item"
              maxSide={PHOTO_SIDE}
              label={I.photo}
              src={item.photo}
              crop={{ aspect: 1, side: PHOTO_SIDE }}
              pickLabel={I.addPhoto}
              replaceLabel={I.changePhoto}
              onUploaded={(up) => set({ photo: up.sample ? up.preview : up.ref })}
              onRemove={() => set({ photo: null })}
            />
          </section>
        </>
      )}

      <section
        className={pricesOnly && item.choices.length === 0 ? 'hidden' : 'flex flex-col gap-3'}
      >
        <h3 className="text-sm font-bold">{I.choices}</h3>
        {item.choices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{I.choiceHint}</p>
        ) : null}
        {item.choices.map((choice, at) => (
          <div key={at} className="flex flex-col gap-2 rounded-2xl border p-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label={I.choiceName}
                placeholder={I.choiceName}
                value={choice.name}
                maxLength={VARIANT_LIMITS.nameLength}
                className="h-11 flex-1 font-semibold md:h-9"
                aria-invalid={choice.name.trim() === '' || undefined}
                onChange={(e) =>
                  set({
                    choices: item.choices.map((c, i) =>
                      i === at ? { ...c, name: e.target.value } : c,
                    ),
                  })
                }
              />
              <Button
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground md:size-9"
                aria-label={I.removeChoice}
                onClick={() => set({ choices: item.choices.filter((_, i) => i !== at) })}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </div>
            <PriceRows
              rows={choice.values}
              max={VARIANT_LIMITS.values}
              nameMax={VARIANT_LIMITS.valueLength}
              onChange={(values) =>
                set({ choices: item.choices.map((c, i) => (i === at ? { ...c, values } : c)) })
              }
            />
          </div>
        ))}
        {!pricesOnly && item.choices.length < VARIANT_LIMITS.axes ? (
          <Button
            variant="outline"
            className="h-11 self-start md:h-9"
            onClick={() =>
              set({
                choices: [...item.choices, { name: '', values: [{ name: '', priceDelta: 0 }] }],
              })
            }
          >
            <PlusIcon aria-hidden="true" />
            {I.addChoice}
          </Button>
        ) : null}
      </section>

      {pricesOnly ? null : (
        <section className="flex flex-col gap-3">
          <h3 id={`${id}-addons`} className="text-sm font-bold">
            {I.addOns}
          </h3>
          {addOns.length === 0 ? (
            <p className="text-sm text-muted-foreground">{I.noAddOns}</p>
          ) : (
            <ToggleGroup
              multiple
              value={addOns.filter((n) =>
                item.addOns.some((a) => sameNameKey(a) === sameNameKey(n)),
              )}
              onValueChange={(next) => set({ addOns: addOns.filter((n) => next.includes(n)) })}
              aria-labelledby={`${id}-addons`}
              spacing={2}
              className="w-full flex-wrap"
            >
              {addOns.map((name) => (
                <ToggleGroupItem key={name} value={name} className={CHOICE_CHIP}>
                  {name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </section>
      )}
    </div>
  );
}

/** Each name once, however it is written. */
export function uniqueNames(names: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const name of names) if (!seen.has(sameNameKey(name))) seen.set(sameNameKey(name), name);
  return Array.from(seen.values());
}

function suggestionsFor(item: AiItem, draft: SetupDraft) {
  const guess = [guessIconKey(item.name), guessIconKey(item.category)].filter((k) => k !== null);
  return Array.from(
    new Set([
      ...guess,
      ...draft.reading.items.map((i) => i.icon),
      ...draft.reading.categories.map((c) => c.icon),
    ]),
  );
}
