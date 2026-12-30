import * as React from 'react';
import { z } from 'zod';
import {
  AiReadingSchema,
  aiItemProblem,
  findSameItem,
  type AiItem,
  type AiItemProblem,
  type AiReading,
  type OwnerItem,
} from '@smartapp/core';

export const PARTS = ['menu', 'shop', 'hours', 'delivery', 'look'] as const;
export type Part = (typeof PARTS)[number];

const SAME = ['update', 'skip'] as const;
export type SameChoice = (typeof SAME)[number];

const DraftSchema = z.object({
  reading: AiReadingSchema,
  // What to do with an item the shop already sells, by the draft item's id.
  same: z.record(z.string(), z.enum(SAME)),
  // New items are visible to customers at once, or stay hidden.
  show: z.boolean(),
  posted: z.number().int().min(0),
  // Saved to the shop, and not changed here since.
  done: z.array(z.enum(PARTS)),
  // Parts the founder leaves out of Post all.
  left: z.array(z.enum(PARTS)),
});
export type SetupDraft = z.infer<typeof DraftSchema>;

export const newDraft = (reading: AiReading): SetupDraft => ({
  reading,
  same: {},
  show: false,
  posted: 0,
  done: [],
  left: [],
});

const keyOf = (slug: string) => `smartapp.ai-setup.${slug}`;

function load(slug: string): SetupDraft | null {
  try {
    const raw = localStorage.getItem(keyOf(slug));
    if (!raw) return null;
    const parsed = DraftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function store(slug: string, draft: SetupDraft | null): void {
  try {
    if (!draft) localStorage.removeItem(keyOf(slug));
    // A half-typed name does not fit the shape: the last good copy stays until it does.
    else if (DraftSchema.safeParse(draft).success)
      localStorage.setItem(keyOf(slug), JSON.stringify(draft));
  } catch {
    // Private mode or a full phone: the draft still works until the page closes.
  }
}

export interface DraftApi {
  draft: SetupDraft | null;
  set: (draft: SetupDraft | null) => void;
  update: (change: (draft: SetupDraft) => SetupDraft) => void;
  // Changes one part of the reading; the part needs saving again.
  edit: (part: Part, change: (reading: AiReading) => AiReading) => void;
}

/** The one draft of a shop, kept on this device so a closed tab loses nothing (T254). */
export function useSetupDraft(slug: string): DraftApi {
  const [draft, setDraft] = React.useState<SetupDraft | null>(() => load(slug));
  React.useEffect(() => {
    const id = setTimeout(() => store(slug, draft), 300);
    return () => {
      clearTimeout(id);
      store(slug, draft);
    };
  }, [slug, draft]);
  return React.useMemo(
    () => ({
      draft,
      set: setDraft,
      update: (change) => setDraft((d) => (d ? change(d) : d)),
      edit: (part, change) =>
        setDraft((d) =>
          d
            ? {
                ...d,
                reading: change(d.reading),
                done: d.done.filter((p) => p !== part),
                left: d.left.filter((p) => p !== part),
              }
            : d,
        ),
    }),
    [draft],
  );
}

// ---------- where one item stands ----------

export type ItemState =
  | { kind: 'problem'; problem: AiItemProblem }
  | { kind: 'ask' }
  | { kind: 'same'; id: string }
  | { kind: 'skip'; id: string }
  | { kind: 'update'; id: string }
  | { kind: 'new' };

export function itemStateOf(
  item: AiItem,
  draft: SetupDraft,
  shopItems: readonly OwnerItem[],
): ItemState {
  const id = findSameItem(item.name, shopItems);
  const choice = draft.same[item.id];
  if (id && choice === 'skip') return { kind: 'skip', id };
  const problem = aiItemProblem(item, draft.reading.items);
  if (problem) return { kind: 'problem', problem };
  if (id && !choice) return { kind: 'same', id };
  if (item.ask) return { kind: 'ask' };
  return id ? { kind: 'update', id } : { kind: 'new' };
}

/** Waits for the founder: it stays in the draft until answered. */
export const needsYou = (state: ItemState): boolean =>
  state.kind === 'problem' || state.kind === 'ask' || state.kind === 'same';

export const isPartEmpty = (reading: AiReading, part: Part): boolean =>
  part === 'menu' ? reading.items.length === 0 : reading[part] === null;
