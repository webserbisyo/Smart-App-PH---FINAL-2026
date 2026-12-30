import * as React from 'react';
import { GripVerticalIcon, ImagesIcon, InfoIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import {
  COVER_MIDDLE,
  UPLOAD_ACCEPT,
  catalogWords,
  coverOf,
  editorWords,
  imageSources,
  type CoverPhoto,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { FileUpload, FileUploadTrigger } from '@smartapp/ui/components/file-upload';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ShopCover } from '@smartapp/ui/compositions/shop-cover';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { ShopTheme } from '@smartapp/ui/compositions/shop-theme';
import { useCoverDrag } from '@smartapp/ui/hooks/use-cover-drag';
import { cn } from 'cn';
import { useImageUpload } from '@/app/image-upload-row';
import { PhotoPicker } from '@/app/photo-picker';
import { useShop } from '@/app/shop';
import { env } from '@/app/env';
import { pictureRef, pictureSrc } from '../picture.js';
import { PanelBody, PanelHeading } from './panel-body.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.cover;
// As wide as a banner, so one upload is sharp on a phone and in the laptop's Shop info.
const COVER_WIDTH = 1600;
const SHOWN = 6;
const KEY_STEP = 5;

/** The cover photo on top of Shop info (T206): upload one, or use a photo the shop already has. */
export function CoverPanel({ content, update, shop, phone }: PanelProps) {
  const { name } = useShop();
  const { look } = content;
  const { upload, busy, problem } = useImageUpload('banner', COVER_WIDTH);
  const [picking, setPicking] = React.useState(false);
  const cover = look.cover;
  const shown = coverOf(look);

  const setCover = (next: CoverPhoto | null, key: string) =>
    update((c) => ({ ...c, look: { ...c.look, cover: next } }), key);
  const pickPhoto = (ref: string) => setCover({ ref, y: COVER_MIDDLE }, 'cover');
  const move = (y: number) => {
    if (cover) setCover({ ...cover, y: Math.min(100, Math.max(0, y)) }, 'cover-move');
  };
  const { dragging, canMove, handlers } = useCoverDrag({
    y: cover?.y ?? COVER_MIDDLE,
    onMove: move,
  });

  // The photos most likely to fit: the banners, then the menu's own.
  const photos = [
    ...(cover ? [cover.ref] : []),
    ...look.banners.map((banner) => banner.ref),
    ...(shop?.catalog.items ?? []).flatMap((item) => item.photos.slice(0, 1)),
  ].filter((ref, i, all) => all.indexOf(ref) === i);
  // Their order stays while the owner tries them, so nothing jumps under the finger.
  const [order, setOrder] = React.useState(photos);
  const missing = photos.filter((ref) => !order.includes(ref));
  if (missing.length > 0) setOrder([...order, ...missing]);

  const onFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const done = await upload(file);
    if (!done) return;
    const ref = await pictureRef(done);
    setOrder((list) => [ref, ...list]);
    pickPhoto(ref);
  };

  return (
    <PanelBody>
      {phone ? null : (
        <ShopTheme
          brandColor={look.brandColor}
          surface={look.surface}
          pageColor={look.pageColor}
          cardColor={look.cardColor}
          className="rounded-2xl bg-transparent"
        >
          <div className="relative pb-5">
            <div
              {...(cover
                ? {
                    role: 'slider',
                    tabIndex: 0,
                    'aria-label': W.moveAria,
                    'aria-orientation': 'vertical',
                    'aria-valuemin': 0,
                    'aria-valuemax': 100,
                    'aria-valuenow': cover.y,
                    ...handlers,
                    onKeyDown: (event: React.KeyboardEvent) => {
                      const step =
                        event.key === 'ArrowDown'
                          ? KEY_STEP
                          : event.key === 'ArrowUp'
                            ? -KEY_STEP
                            : 0;
                      if (step === 0) return;
                      event.preventDefault();
                      move(cover.y + step);
                    },
                  }
                : {})}
              className={cn(
                'relative overflow-hidden rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                cover && canMove && 'touch-none',
                cover && canMove && (dragging ? 'cursor-grabbing' : 'cursor-grab'),
              )}
            >
              <ShopCover
                src={imageSources(shown?.ref ?? null, env.VITE_STOREFRONT_URL)}
                y={shown?.y ?? COVER_MIDDLE}
                sizes="360px"
                priority
                className="h-48"
              />
              {cover && canMove ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-full bg-scrim px-3 py-1.5 text-xs font-semibold text-on-scrim"
                >
                  <GripVerticalIcon className="size-3.5" />
                  {W.move}
                </span>
              ) : null}
            </div>
            <ShopLogo
              name={name}
              src={imageSources(content.logo, env.VITE_STOREFRONT_URL)}
              size="lg"
              shape={look.logoShape === 'circle' ? 'round' : 'square'}
              background={look.logoBackground}
              className="pointer-events-none absolute bottom-0 left-4 size-19 ring-4 ring-background"
            />
          </div>
        </ShopTheme>
      )}
      {cover || phone ? null : (
        <p className="-mt-2 text-sm font-medium">{shown ? W.fallbackBanner : W.fallbackColour}</p>
      )}

      <FileUpload
        accept={UPLOAD_ACCEPT}
        label={W.upload}
        disabled={busy !== null}
        onAccept={(files) => {
          setPicking(false);
          void onFiles(files);
        }}
        className="gap-3"
      >
        <div className="grid grid-cols-2 gap-2.5">
          <FileUploadTrigger
            render={<Button type="button" className="h-11.5 rounded-xl font-semibold" />}
          >
            {busy ? <Spinner /> : <UploadIcon aria-hidden />}
            {W.upload}
          </FileUploadTrigger>
          <Button
            type="button"
            variant="outline"
            className="h-11.5 rounded-xl font-semibold"
            onClick={() => setPicking(true)}
          >
            <ImagesIcon aria-hidden />
            {W.mine}
          </Button>
        </div>
        <PhotoPicker
          open={picking}
          onOpenChange={setPicking}
          taken={cover ? [cover.ref] : []}
          onPick={(ref) => {
            setPicking(false);
            pickPhoto(ref);
          }}
        />
      </FileUpload>
      {problem ? (
        <p role="alert" className="text-sm font-medium text-destructive-text">
          {problem}
        </p>
      ) : null}

      {order.length > 0 ? (
        <section className="flex flex-col gap-3">
          <PanelHeading>{W.reuse}</PanelHeading>
          <ul className="grid grid-cols-3 gap-2.5">
            {order.slice(0, SHOWN).map((ref, i) => {
              const on = cover?.ref === ref;
              return (
                <li key={ref}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={W.pickAria(catalogWords.photoAlt(i + 1))}
                    onClick={() => (on ? undefined : pickPhoto(ref))}
                    className={cn(
                      'block aspect-3/2 w-full overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      on && 'ring-3 ring-primary',
                    )}
                  >
                    <img
                      src={pictureSrc(ref, 320) ?? undefined}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="size-full object-cover"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-3 border-t pt-4">
        <p className="flex gap-3 text-sm text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
          {phone && cover ? W.notePhone : W.note}
        </p>
        {cover ? (
          <Button
            variant="ghost"
            className="h-11 self-start text-destructive hover:text-destructive md:h-9"
            onClick={() => setCover(null, 'cover')}
          >
            <Trash2Icon />
            {W.remove}
          </Button>
        ) : null}
      </div>
    </PanelBody>
  );
}
