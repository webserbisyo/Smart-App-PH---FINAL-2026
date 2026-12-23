import { useState } from 'react';
import type { Category, CategoryIcon, IconKey } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { FileUpload } from '@smartapp/ui/components/file-upload';
import { CategoryChips } from '@/app/catalog/category-chips';
import { CategoryMark } from '@/app/catalog/category-mark';
import { ItemPicker } from '@/app/catalog/item-picker';
import { ALL_CATEGORIES } from '@/app/catalog/picker-items';
import { ChoiceChips } from '@/app/choice-chips';
import { PhotoPicker } from '@/app/photo-picker';
import { KitSection } from './kit-section.js';

const icon = (key: IconKey): CategoryIcon => ({
  kind: 'fluent',
  key,
  style: 'flat',
});
const CATEGORIES: { category: Category; count: number }[] = [
  { category: { id: 'burgers', name: 'Smash Burgers', sort: 0, icon: icon('burger') }, count: 5 },
  { category: { id: 'sides', name: 'Sides', sort: 1, icon: icon('fries') }, count: 4 },
  { category: { id: 'drinks', name: 'Drinks', sort: 2, icon: icon('soda') }, count: 4 },
];

const STAMPS = ['6', '8', '10', '12'] as const;
const STATUSES = ['On', 'Paused', 'Off'] as const;

function ChipsDemo() {
  const [solid, setSolid] = useState(ALL_CATEGORIES);
  const [outline, setOutline] = useState('burgers');
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <CategoryChips
        look="solid"
        label="New order categories"
        allLabel="All"
        categories={CATEGORIES}
        value={solid}
        onChange={setSolid}
      />
      <CategoryChips
        label="Picker categories"
        allLabel="All"
        total={13}
        categories={CATEGORIES}
        value={outline}
        onChange={setOutline}
      />
      <div className="flex items-center gap-4">
        <CategoryMark icon={icon('burger')} />
        <CategoryMark icon={icon('burger')} size="md" />
        <CategoryMark icon={icon('burger')} size="lg" />
      </div>
    </div>
  );
}

function ChoicesDemo() {
  const [stamps, setStamps] = useState<(typeof STAMPS)[number]>('8');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('On');
  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <ChoiceChips
        label="Stamps"
        choices={STAMPS.map((value) => ({ value, label: value }))}
        value={stamps}
        onChange={setStamps}
      />
      <ChoiceChips
        look="segments"
        label="Stamp card"
        choices={STATUSES.map((value) => ({ value, label: value }))}
        value={status}
        onChange={setStatus}
      />
    </div>
  );
}

function PickerDemo() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ itemId: string; variantId: string | null } | null>(null);
  return (
    <>
      <Button variant="outline" className="h-11" onClick={() => setOpen(true)}>
        Pick an item
      </Button>
      <ItemPicker
        open={open}
        onOpenChange={setOpen}
        kind="food"
        title="Pick the prize"
        itemId={picked?.itemId ?? null}
        variantId={picked?.variantId ?? null}
        withVariants
        actionLabel="Use as prize"
        onUse={(item, variantId) => {
          setPicked({ itemId: item.id, variantId });
          setOpen(false);
        }}
      />
    </>
  );
}

function PhotosDemo() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  return (
    <FileUpload label="Photo" className="w-fit">
      <Button type="button" variant="outline" className="h-11" onClick={() => setOpen(true)}>
        My photos ({count} picked)
      </Button>
      <PhotoPicker
        open={open}
        onOpenChange={setOpen}
        taken={[]}
        onPick={() => {
          setCount((n) => n + 1);
          setOpen(false);
        }}
      />
    </FileUpload>
  );
}

/** The parts Stamp card, News, New order and Menu share (T200). */
export function ItemPickerSections() {
  return (
    <>
      <KitSection
        title="Item picker (T200)"
        library="composition of shadcn Dialog and Drawer, DiceUI Scroller, SearchField, ChoiceChips"
        path="apps/dashboard/src/app/catalog/item-picker.tsx"
        usedIn="Stamp card prize, Write news"
      >
        <PickerDemo />
      </KitSection>
      <KitSection
        title="Category chips and icons (T200)"
        library="composition of shadcn Toggle Group, DiceUI Scroller, CategoryIcon"
        path="apps/dashboard/src/app/catalog/category-chips.tsx, category-mark.tsx"
        usedIn="New order (solid), item picker (outline), Menu, Categories"
      >
        <ChipsDemo />
      </KitSection>
      <KitSection
        title="Choice chips (T200)"
        library="composition of shadcn Toggle Group"
        path="apps/dashboard/src/app/choice-chips.tsx"
        usedIn="Stamp card, Write news, Categories icon style, item picker sizes, Settings (Hours, Ordering, Payments), Order times (T204)"
      >
        <ChoicesDemo />
      </KitSection>
      <KitSection
        title="Photo picker (T205)"
        library="composition of shadcn Dialog and Drawer, DiceUI File Upload, ChoiceChips"
        path="apps/dashboard/src/app/photo-picker.tsx"
        usedIn="Menu item photos"
      >
        <PhotosDemo />
      </KitSection>
    </>
  );
}
