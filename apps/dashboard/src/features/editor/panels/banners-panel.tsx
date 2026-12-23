import * as React from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  GripVerticalIcon,
  ImagePlusIcon,
  ImageUpIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  BANNER_LINK_KINDS,
  UPLOAD_ACCEPT,
  actionWords,
  editorWords,
  errorWords,
  type Banner,
  type BannerLink,
  type PublicShop,
  type StorefrontContent,
} from '@smartapp/core';
import { cropImage, dataUrlToBlob, errorCodeOf } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Cropper,
  CropperArea,
  CropperImage,
  type CropperAreaData,
} from '@smartapp/ui/components/cropper';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@smartapp/ui/components/dialog';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { FileUpload, FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Input } from '@smartapp/ui/components/input';
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@smartapp/ui/components/native-select';
import { Sortable, SortableItem, SortableItemHandle } from '@smartapp/ui/components/reui/sortable';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { useImageUpload } from '@/app/image-upload-row';
import { useShop } from '@/app/shop';
import { withText } from '../banner-text.js';
import { pictureRef, pictureSrc } from '../picture.js';
import { CountedLabel } from './field-count.js';
import { PanelBody } from './panel-body.js';
import { SEGMENT_GROUP, SEGMENT_ITEM } from './segment.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.banners;
const MAX_BANNERS = 3;
const SECONDS = [3, 5, 7, 10] as const;
// Banners are 16:9 at 1600 px wide, so one photo fits phones and laptops (rule E10).
const BANNER_WIDTH = 1600;
const BANNER_HEIGHT = 900;

function withBanners(c: StorefrontContent, banners: Banner[]): StorefrontContent {
  return { ...c, look: { ...c.look, banners } };
}

/** A button's place as one value of the list: "rewards", "item:id", "category:id". */
function linkValue(link: BannerLink): string {
  return link.targetId ? `${link.kind}:${link.targetId}` : link.kind;
}

function linkOf(value: string): BannerLink | null {
  const [name, targetId] = value.split(':');
  const kind = BANNER_LINK_KINDS.find((k) => k === name);
  if (!kind) return null;
  return { kind, targetId: targetId ?? null };
}

// Read, not fetched: the live sites' rules block fetching a data: address.
function dataUrlToFile(dataUrl: string): File {
  const blob = dataUrlToBlob(dataUrl);
  return new File([blob], 'banner.webp', { type: blob.type });
}

interface CropTarget {
  src: string;
  // null adds a new banner; a number replaces that banner's photo.
  index: number | null;
}

function goesTo(banner: Banner): string {
  return W.goesTo[banner.link?.kind ?? 'none'];
}

function BannerCard({
  banner,
  index,
  count,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
  onReplace,
  shop,
}: {
  banner: Banner;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onChange: (banner: Banner, key: string) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onReplace: (file: File) => void;
  shop: PublicShop | undefined;
}) {
  const n = index + 1;
  const id = `editor-banner-${n}`;
  const [describing, setDescribing] = React.useState(false);
  const items = shop?.catalog.items.filter((i) => i.status === 'active') ?? [];
  const categories = shop?.catalog.categories ?? [];
  const link = banner.link ? linkValue(banner.link) : '';
  return (
    <div
      className={cn(
        'rounded-2xl border bg-card',
        open ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <div className="flex items-center gap-1 p-2.5">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          aria-label={W.open(n)}
          onClick={onToggle}
        >
          <img
            src={pictureSrc(banner.ref, 320) ?? undefined}
            alt=""
            draggable={false}
            className="aspect-video w-24 shrink-0 rounded-lg bg-muted object-cover"
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{banner.title ?? W.banner(n)}</span>
            <span className="truncate text-sm text-muted-foreground">
              {banner.link || banner.title ? goesTo(banner) : W.photoOnly}
            </span>
          </span>
        </button>
        {count > 1 ? (
          <SortableItemHandle
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 touch-none text-muted-foreground pointer-coarse:size-11"
                aria-label={W.dragAria(n)}
              />
            }
          >
            <GripVerticalIcon aria-hidden />
          </SortableItemHandle>
        ) : null}
        <ChevronDownIcon
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-base motion-reduce:transition-none',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </div>
      {open ? (
        <div id={`${id}-body`} className="flex flex-col gap-4 px-3.5 pt-1 pb-3.5">
          <Field>
            <CountedLabel htmlFor={`${id}-title`} used={banner.title?.length ?? 0} max={40}>
              {W.title}
            </CountedLabel>
            <Input
              id={`${id}-title`}
              className="h-11"
              maxLength={40}
              placeholder={W.titlePlaceholder}
              value={banner.title ?? ''}
              onChange={(e) => onChange(withText(banner, 'title', e.target.value), `${id}-title`)}
            />
          </Field>
          <Field>
            <CountedLabel htmlFor={`${id}-line`} used={banner.description?.length ?? 0} max={90}>
              {W.line}
            </CountedLabel>
            <Input
              id={`${id}-line`}
              className="h-11"
              maxLength={90}
              placeholder={W.linePlaceholder}
              value={banner.description ?? ''}
              onChange={(e) =>
                onChange(withText(banner, 'description', e.target.value), `${id}-line`)
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-link`}>{W.buttonTo}</FieldLabel>
            {/* One list for everything a button can open, so an item is one pick, not two (T207). */}
            <NativeSelect
              id={`${id}-link`}
              className="w-full [&_select]:h-11"
              value={link}
              onChange={(e) => {
                const next: Banner = { ...banner };
                const picked = linkOf(e.target.value);
                if (picked) next.link = picked;
                else delete next.link;
                onChange(next, `${id}-link`);
              }}
            >
              <NativeSelectOption value="">{W.noButton}</NativeSelectOption>
              <NativeSelectOption value="rewards">{W.linkKinds.rewards}</NativeSelectOption>
              {items.length > 0 ? (
                <NativeSelectOptGroup label={W.linkKinds.item}>
                  {items.map((item) => (
                    <NativeSelectOption key={item.id} value={`item:${item.id}`}>
                      {item.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ) : null}
              {categories.length > 0 ? (
                <NativeSelectOptGroup label={W.linkKinds.category}>
                  {categories.map((category) => (
                    <NativeSelectOption key={category.id} value={`category:${category.id}`}>
                      {category.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ) : null}
            </NativeSelect>
          </Field>
          {describing ? (
            <Field>
              <FieldLabel htmlFor={`${id}-alt`}>{W.alt}</FieldLabel>
              <Input
                id={`${id}-alt`}
                className="h-11"
                maxLength={120}
                value={banner.alt}
                onChange={(e) =>
                  // The photo always keeps a description; an empty box goes back to the shop's name.
                  onChange(
                    {
                      ...banner,
                      alt: e.target.value || W.defaultAlt(shop?.storefront.info.name ?? ''),
                    },
                    `${id}-alt`,
                  )
                }
              />
              <FieldDescription>{W.altHelp}</FieldDescription>
            </Field>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <FileUpload
              accept={UPLOAD_ACCEPT}
              maxFiles={1}
              label={W.replace}
              className="w-auto"
              onAccept={(files) => {
                const file = files[0];
                if (file) onReplace(file);
              }}
            >
              <FileUploadTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-xl px-3 font-semibold pointer-coarse:h-11"
                  />
                }
              >
                <ImageUpIcon />
                {W.replace}
              </FileUploadTrigger>
            </FileUpload>
            <Button
              variant="outline"
              aria-expanded={describing}
              className="h-10 rounded-xl px-3 font-semibold pointer-coarse:h-11"
              onClick={() => setDescribing((v) => !v)}
            >
              {W.describe}
            </Button>
            <Button
              variant="destructive"
              size="icon"
              className="ml-auto size-10 rounded-xl pointer-coarse:size-11"
              aria-label={W.removeAria(n)}
              onClick={onRemove}
            >
              <Trash2Icon />
            </Button>
          </div>
          {count > 1 ? (
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="ghost"
                className="h-10 rounded-xl pointer-coarse:h-11"
                aria-label={W.moveUp(n)}
                disabled={index === 0}
                onClick={() => onMove(index - 1)}
              >
                <ArrowUpIcon />
                {W.up}
              </Button>
              <Button
                variant="ghost"
                className="h-10 rounded-xl pointer-coarse:h-11"
                aria-label={W.moveDown(n)}
                disabled={index === count - 1}
                onClick={() => onMove(index + 1)}
              >
                <ArrowDownIcon />
                {W.down}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Up to 3 banners (T207): the open one has a blue edge, and dragging changes the order. */
export function BannersPanel({ content, update, shop, showBanner }: PanelProps) {
  const current = useShop();
  const banners = content.look.banners;
  const [openIndex, setOpenIndex] = React.useState<number | null>(banners.length ? 0 : null);
  const [cropTarget, setCropTarget] = React.useState<CropTarget | null>(null);
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [area, setArea] = React.useState<CropperAreaData | null>(null);
  const cropAction = useAsyncAction();
  const { upload, problem } = useImageUpload('banner', BANNER_WIDTH);

  // The carousel in the preview shows the banner being edited.
  React.useEffect(() => {
    if (openIndex !== null) showBanner(openIndex);
  }, [openIndex, showBanner]);

  const setBanners = (fn: (list: Banner[]) => Banner[], key: string) =>
    update((c) => withBanners(c, fn(c.look.banners)), key);

  const startCrop = (file: File, index: number | null) => {
    setCrop({ x: 0, y: 0 });
    setArea(null);
    setCropTarget({ src: URL.createObjectURL(file), index });
  };

  const closeCrop = () => {
    if (cropTarget) URL.revokeObjectURL(cropTarget.src);
    setCropTarget(null);
  };

  const applyCrop = async () => {
    if (!cropTarget || !area) return;
    const target = cropTarget;
    try {
      const done = await cropAction.run(async () => {
        const cropped = await cropImage(target.src, area, BANNER_WIDTH, BANNER_HEIGHT);
        const uploaded = await upload(dataUrlToFile(cropped));
        return uploaded ? pictureRef(uploaded) : null;
      });
      if (!done) return;
      if (target.index === null) {
        setBanners(
          (list) => [...list, { ref: done, alt: W.defaultAlt(current.name) }],
          'banner-add',
        );
        setOpenIndex(banners.length);
      } else {
        const at = target.index;
        setBanners(
          (list) => list.map((b, i) => (i === at ? { ...b, ref: done } : b)),
          `banner-photo-${at}`,
        );
      }
      closeCrop();
    } catch (err: unknown) {
      notify({ title: W.cropFailed, description: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  return (
    <PanelBody>
      {banners.length ? null : <p className="text-sm text-muted-foreground">{W.none}</p>}

      {banners.length ? (
        <Sortable
          value={banners.map((banner, index) => ({ banner, index }))}
          getItemValue={(entry) => String(entry.index)}
          onValueChange={(next) => {
            const from = openIndex;
            setBanners(() => next.map((entry) => entry.banner), 'banner-drag');
            if (from !== null) setOpenIndex(next.findIndex((entry) => entry.index === from));
          }}
          role="list"
          aria-label={editorWords.sections.banners}
          className="flex flex-col gap-2.5"
        >
          {banners.map((banner, index) => (
            <SortableItem key={index} value={String(index)} role="listitem" tabIndex={-1}>
              <BannerCard
                banner={banner}
                index={index}
                count={banners.length}
                open={openIndex === index}
                onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                onChange={(next, key) =>
                  setBanners((list) => list.map((b, i) => (i === index ? next : b)), key)
                }
                onMove={(to) => {
                  setBanners((list) => {
                    const next = [...list];
                    const [moved] = next.splice(index, 1);
                    if (moved) next.splice(to, 0, moved);
                    return next;
                  }, `banner-move-${index}-${to}`);
                  setOpenIndex(to);
                }}
                onRemove={() => {
                  setBanners(
                    (list) => list.filter((_, i) => i !== index),
                    `banner-remove-${index}`,
                  );
                  setOpenIndex(null);
                  notify({ title: W.removed, tone: 'success' });
                }}
                onReplace={(file) => startCrop(file, index)}
                shop={shop}
              />
            </SortableItem>
          ))}
        </Sortable>
      ) : null}

      {banners.length < MAX_BANNERS ? (
        <FileUpload
          accept={UPLOAD_ACCEPT}
          maxFiles={1}
          label={W.add}
          onAccept={(files) => {
            const file = files[0];
            if (file) startCrop(file, null);
          }}
        >
          <FileUploadTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="h-12 w-full rounded-2xl border-dashed font-semibold"
              />
            }
          >
            <ImagePlusIcon />
            {W.add}
          </FileUploadTrigger>
        </FileUpload>
      ) : (
        <p className="text-sm text-muted-foreground">{W.full}</p>
      )}
      {problem && cropTarget === null ? (
        <p className="text-sm text-destructive" role="alert">
          {problem}
        </p>
      ) : null}

      {banners.length > 1 ? (
        <Field>
          <FieldLabel>{W.seconds}</FieldLabel>
          <ToggleGroup
            value={[String(content.look.bannerSeconds)]}
            onValueChange={(value) => {
              const seconds = SECONDS.find((n) => String(n) === value[0]);
              if (seconds) {
                update((c) => ({ ...c, look: { ...c.look, bannerSeconds: seconds } }), 'seconds');
              }
            }}
            className={SEGMENT_GROUP}
          >
            {SECONDS.map((n) => (
              <ToggleGroupItem key={n} value={String(n)} className={SEGMENT_ITEM}>
                {W.secondsN(n)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldDescription>{W.motion}</FieldDescription>
        </Field>
      ) : null}

      <Dialog open={cropTarget !== null} onOpenChange={(open) => !open && closeCrop()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{W.cropTitle}</DialogTitle>
            <DialogDescription>{W.cropHelp}</DialogDescription>
          </DialogHeader>
          {cropTarget ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted">
              <Cropper
                aspectRatio={16 / 9}
                crop={crop}
                onCropChange={setCrop}
                onCropAreaChange={(_, pixels) => setArea(pixels)}
                className="size-full"
              >
                <CropperImage src={cropTarget.src} alt="" />
                <CropperArea />
              </Cropper>
            </div>
          ) : null}
          {/* The upload's own problem (too big, storage full) shows here, over the picture being cut. */}
          {problem ? (
            <p className="text-sm text-destructive-text" role="alert">
              {problem}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" className="h-11 md:h-9" onClick={closeCrop}>
              {W.cropCancel}
            </Button>
            <AsyncButton
              className="h-11 font-semibold md:h-9"
              status={cropAction.status}
              busyLabel={actionWords.applying}
              doneLabel={actionWords.applied}
              disabled={!area}
              onClick={() => void applyCrop()}
            >
              {W.cropDone}
            </AsyncButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PanelBody>
  );
}
