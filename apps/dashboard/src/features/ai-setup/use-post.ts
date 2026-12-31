import * as React from 'react';
import {
  aiItemDraft,
  aiPriceUpdate,
  aiSetupWords,
  errorWords,
  findCategory,
  guessIconKey,
  sameNameKey,
  type AiItem,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOwnerCategories,
  useOwnerItems,
  useOwnerOptionGroups,
  useOwnerSettings,
  usePublishStorefront,
  useSaveCategory,
  useSaveDelivery,
  useSaveHours,
  useSaveItem,
  useSaveOptionGroup,
  useSaveOrdering,
  useSaveShopFacts,
  useSaveStorefrontDraft,
  useStorefrontDraft,
  useUploadImage,
} from '@smartapp/data';
import { shopIconStyle } from '@/app/catalog/icon-style';
import { shopFactsOf } from '@/app/shop-facts';
import {
  isPartEmpty,
  itemStateOf,
  needsYou,
  type DraftApi,
  type Part,
  type SetupDraft,
} from './draft.js';
import { iconPhoto } from './icon-photo.js';
import { deliveryWith, lookWith, partHasProblem, shopWith } from './part-values.js';

export interface PostRun {
  done: number;
  all: number;
  // What is going in now.
  now: string;
  failed: readonly { name: string; why: string }[];
  finished: boolean;
}

interface Job {
  name: string;
  run: () => Promise<unknown>;
}

const BUSY_WAIT_MS = 8000;
const BUSY_TRIES = 8;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The API asks for a pause after many saves in a minute: a long menu waits for it instead of failing. */
async function patiently<T>(run: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await run();
    } catch (err) {
      if (errorCodeOf(err) !== 'rate_limited' || tries >= BUSY_TRIES) throw err;
      await pause(BUSY_WAIT_MS);
    }
  }
}

/** What Post would do with the menu, counted before anything is saved. */
export interface MenuPlan {
  fresh: AiItem[];
  updates: AiItem[];
  waiting: number;
  categories: string[];
  addOns: string[];
  icons: number;
}

export function useSetupPost(api: DraftApi) {
  const { data: categories } = useOwnerCategories();
  const { data: items } = useOwnerItems();
  const { data: groups } = useOwnerOptionGroups();
  const { data: settings } = useOwnerSettings();
  const { data: storefront } = useStorefrontDraft();
  const saveCategory = useSaveCategory().mutateAsync;
  const saveGroup = useSaveOptionGroup().mutateAsync;
  const saveItem = useSaveItem().mutateAsync;
  const upload = useUploadImage().mutateAsync;
  const saveShop = useSaveShopFacts().mutateAsync;
  const saveHours = useSaveHours().mutateAsync;
  const saveDelivery = useSaveDelivery().mutateAsync;
  const saveOrdering = useSaveOrdering().mutateAsync;
  const saveDraft = useSaveStorefrontDraft().mutateAsync;
  const publish = usePublishStorefront().mutateAsync;
  const [run, setRun] = React.useState<PostRun | null>(null);

  const ready =
    categories !== undefined &&
    items !== undefined &&
    groups !== undefined &&
    settings !== undefined &&
    storefront !== undefined;

  const planMenu = (draft: SetupDraft): MenuPlan => {
    const states = draft.reading.items.map((item) => ({
      item,
      state: itemStateOf(item, draft, items ?? []),
    }));
    const fresh = states.filter((s) => s.state.kind === 'new').map((s) => s.item);
    const missing = (names: readonly string[], have: readonly { name: string }[]) => {
      const seen = new Map<string, string>();
      for (const name of names)
        if (!have.some((h) => sameNameKey(h.name) === sameNameKey(name)))
          seen.set(sameNameKey(name), name);
      return Array.from(seen.values());
    };
    return {
      fresh,
      updates: states.filter((s) => s.state.kind === 'update').map((s) => s.item),
      waiting: states.filter((s) => needsYou(s.state)).length,
      categories: missing(
        fresh.map((i) => i.category),
        categories ?? [],
      ),
      addOns: missing(
        fresh.flatMap((i) => i.addOns),
        groups ?? [],
      ),
      icons: fresh.filter((i) => !i.photo).length,
    };
  };

  const menuJobs = (draft: SetupDraft): Job[] => {
    const plan = planMenu(draft);
    const style = shopIconStyle(categories);
    const colour = storefront?.published.look.brandColor ?? 'white';
    // Made once each, the first time an item needs them.
    const categoryIds = new Map<string, Promise<string>>();
    const groupIds = new Map<string, Promise<string | null>>();
    const pictures = new Map<string, Promise<string | null>>();
    const once = <T>(kept: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => {
      const had = kept.get(key);
      if (had) return had;
      const made = make();
      kept.set(key, made);
      // A failed one is tried again by the next item that needs it.
      made.catch(() => kept.delete(key));
      return made;
    };
    const categoryOf = (name: string) =>
      once(categoryIds, sameNameKey(name), async () => {
        const have = findCategory(name, categories ?? []);
        if (have) return have;
        const read = draft.reading.categories.find(
          (c) => sameNameKey(c.name) === sameNameKey(name),
        );
        const key = read?.icon ?? guessIconKey(name) ?? 'other';
        const made = await patiently(() =>
          saveCategory({ name, icon: { kind: 'fluent', key, style } }),
        );
        return made.id;
      });
    const groupOf = (name: string) =>
      once(groupIds, sameNameKey(name), async () => {
        const have = groups?.find((g) => sameNameKey(g.name) === sameNameKey(name));
        if (have) return have.id;
        const read = draft.reading.addOns.find((g) => sameNameKey(g.name) === sameNameKey(name));
        if (!read) return null;
        const made = await patiently(() =>
          saveGroup({
            name: read.name,
            min: Math.min(read.min, read.options.length),
            max: read.max,
            options: read.options.map((o) => ({ ...o, isDefault: false, soldOut: false })),
          }),
        );
        return made.id;
      });
    const pictureOf = (item: AiItem) =>
      once(pictures, item.icon, async () => {
        const blob = await iconPhoto(item.icon, colour);
        if (!blob) return null;
        const sent = await patiently(() => upload({ kind: 'item', blob }));
        return sent.sample ? URL.createObjectURL(blob) : sent.ref;
      });
    const gone = (item: AiItem) =>
      api.update((d) => ({
        ...d,
        posted: d.posted + 1,
        reading: { ...d.reading, items: d.reading.items.filter((i) => i.id !== item.id) },
      }));

    return [
      ...plan.fresh.map((item) => ({
        name: item.name,
        run: async () => {
          const { price } = item;
          if (price === null) return;
          const categoryId = await categoryOf(item.category);
          const ids = await Promise.all(item.addOns.map(groupOf));
          const photo = item.photo ?? (await pictureOf(item));
          const draftItem = aiItemDraft(
            { ...item, price },
            {
              categoryId,
              optionGroupIds: ids.filter((id) => id !== null),
              photos: photo ? [photo] : [],
              show: draft.show,
            },
          );
          await patiently(() => saveItem({ draft: draftItem }));
          gone(item);
        },
      })),
      ...plan.updates.map((item) => ({
        name: item.name,
        run: async () => {
          const { price } = item;
          const state = itemStateOf(item, draft, items ?? []);
          const old = state.kind === 'update' ? items?.find((i) => i.id === state.id) : undefined;
          if (price === null || !old) return;
          await patiently(() =>
            saveItem({ id: old.id, draft: aiPriceUpdate({ ...item, price }, old) }),
          );
          gone(item);
        },
      })),
    ];
  };

  const partJob = (part: Exclude<Part, 'menu'>, draft: SetupDraft): Job => ({
    name: aiSetupWords.tabs[part],
    run: async () => {
      if (!settings || !storefront) return;
      const { reading } = draft;
      if (part === 'shop' && reading.shop)
        await patiently(() =>
          saveShop(shopFactsOf(shopWith(reading.shop ?? NO_SHOP, settings.shop))),
        );
      if (part === 'hours' && reading.hours) {
        const hours = reading.hours;
        await patiently(() => saveHours({ hours, closures: settings.hours.closures }));
      }
      if (part === 'delivery' && reading.delivery) {
        const next = deliveryWith(reading.delivery, settings.delivery);
        await patiently(() => saveDelivery(next));
        if (!settings.ordering.orderTypes.includes('delivery') && next.zones.length > 0)
          await patiently(() =>
            saveOrdering({
              ...settings.ordering,
              orderTypes: [...settings.ordering.orderTypes, 'delivery'],
            }),
          );
      }
      if (part === 'look' && reading.look) {
        const content = lookWith(reading.look, storefront.draft);
        const saved = await patiently(() =>
          saveDraft({ content, baseVersion: storefront.baseVersion }),
        );
        await patiently(() => publish({ baseVersion: saved.baseVersion }));
      }
      api.update((d) => ({ ...d, done: [...d.done.filter((p) => p !== part), part] }));
    },
  });

  /** Yes when everything went in; else the run stays, finished, with what failed and why. */
  const post = async (parts: readonly Part[]): Promise<boolean> => {
    const { draft } = api;
    if (!draft || !ready) return false;
    const jobs = parts.flatMap((part) =>
      part === 'menu' ? menuJobs(draft) : [partJob(part, draft)],
    );
    const failed: { name: string; why: string }[] = [];
    setRun({ done: 0, all: jobs.length, now: jobs[0]?.name ?? '', failed: [], finished: false });
    for (const [i, job] of jobs.entries()) {
      setRun((r) => (r ? { ...r, done: i, now: job.name } : r));
      try {
        await job.run();
      } catch (err) {
        failed.push({ name: job.name, why: errorWords(errorCodeOf(err)) });
      }
    }
    // The caller closes a good run together with its window, so neither flashes.
    if (failed.length === 0) return true;
    setRun({ done: jobs.length, all: jobs.length, now: '', failed, finished: true });
    return false;
  };

  /** The parts Post all sends: something was read, it is not in the shop yet, and nobody left it out. */
  const pending = (draft: SetupDraft): Part[] =>
    (['menu', 'shop', 'hours', 'delivery', 'look'] as const).filter((part) => {
      if (draft.left.includes(part) || draft.done.includes(part)) return false;
      if (isPartEmpty(draft.reading, part)) return false;
      if (part === 'menu') {
        const plan = planMenu(draft);
        return plan.fresh.length + plan.updates.length > 0;
      }
      return settings !== undefined && !partHasProblem(part, draft.reading, settings);
    });

  return { ready, run, post, planMenu, pending, close: () => setRun(null) };
}

const NO_SHOP = {
  phone: null,
  messenger: null,
  facebook: null,
  address: null,
  city: null,
  pickupNote: null,
};

export type SetupPost = ReturnType<typeof useSetupPost>;
