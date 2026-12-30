import * as React from 'react';
import { EraserIcon } from 'lucide-react';
import {
  LOGO_BACKGROUNDS,
  LOGO_SHAPES,
  editorWords,
  errorWords,
  type LogoBackground,
  type LogoShape,
  type StorefrontContent,
} from '@smartapp/core';
import { errorCodeOf, useOwnerSettings, useSaveShopFacts } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@smartapp/ui/components/input-group';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { LOGO_BACKGROUND_CLASS } from '@smartapp/ui/lib/logo-background';
import { cn } from 'cn';
import { ImageUploadRow, useImageUpload } from '@/app/image-upload-row';
import { useShop } from '@/app/shop';
import { useOnlineStatus } from '@/app/use-online-status';
import { LogoPlaces } from '../logo-places.js';
import { lookVars } from '../style-card.js';
import { removeWhiteBackground, squareLogo } from '../logo-tools.js';
import { pictureRef, pictureSrc } from '../picture.js';
import { useLogoColours } from '../use-logo-colours.js';
import { CountedLabel, orNull } from './field-count.js';
import { PanelBody } from './panel-body.js';
import type { LiveHost, PanelProps } from '../panel-types.js';
import { useLiveEdit } from './use-live-edit.js';

const W = editorWords.brand;
const TAGLINE_MAX = 80;

/** The shop's name (T207): it stands on receipts and chats too, so it has its own Save beside it. */
function NameField({ live }: { live: LiveHost }) {
  const shop = useShop();
  const settings = useOwnerSettings().data;
  const online = useOnlineStatus();
  const { mutateAsync, isPending } = useSaveShopFacts();
  const saved = settings?.shop.name ?? shop.name;
  const [typed, setTyped] = React.useState<string | null>(null);
  const value = typed ?? saved;
  const name = value.trim();
  const dirty = name !== saved;
  const empty = name === '';

  const save = async (): Promise<boolean> => {
    if (!settings || empty) return false;
    try {
      await mutateAsync({ ...settings.shop, name });
      live.saved({ name });
      setTyped(null);
      notify({ title: W.nameSaved, tone: 'success' });
      return true;
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
      return false;
    }
  };
  useLiveEdit(live, { part: 'brand', dirty, live: empty ? null : { name }, save });

  return (
    <Field data-invalid={empty ? true : undefined}>
      <FieldLabel htmlFor="editor-name">{W.name}</FieldLabel>
      <InputGroup className="h-11">
        <InputGroupInput
          id="editor-name"
          value={value}
          maxLength={60}
          readOnly={!settings}
          autoComplete="organization"
          aria-invalid={empty ? true : undefined}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && dirty && !empty && online) void save();
          }}
        />
        {/* Only with something to save: a disabled button greys the whole box, as if it can't be typed in. */}
        {dirty && !empty ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              className="h-9 px-3 text-sm font-semibold text-primary pointer-coarse:h-11"
              disabled={!online || isPending}
              onClick={() => void save()}
            >
              {isPending ? <Spinner /> : null}
              {W.nameSave}
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {empty ? <FieldError>{W.nameRequired}</FieldError> : null}
      <FieldDescription>{W.nameHelp}</FieldDescription>
    </Field>
  );
}

/** The shop's name, tagline and logo (T207). Colours and fonts are their own parts. */
export function BrandPanel({ content, update, live }: PanelProps) {
  const shop = useShop();
  const look = content.look;
  const tagline = content.tagline ?? '';
  const logoSrc = pictureSrc(content.logo, 512);
  const logo = useLogoColours(logoSrc);
  const [clearing, setClearing] = React.useState(false);
  const logoUpload = useImageUpload('logo', 512);

  const clearWhite = async () => {
    if (!logoSrc) return;
    setClearing(true);
    try {
      const file = await removeWhiteBackground(logoSrc);
      const done = await logoUpload.upload(file);
      if (done) {
        const ref = await pictureRef(done);
        update((c) => ({ ...c, logo: ref }), 'logo');
        notify({ title: W.whiteRemoved, tone: 'success' });
      }
    } catch {
      notify({ title: W.whiteFailed, tone: 'error' });
    } finally {
      setClearing(false);
    }
  };

  return (
    <PanelBody>
      <NameField live={live} />
      <Field>
        <CountedLabel htmlFor="editor-tagline" used={tagline.length} max={TAGLINE_MAX}>
          {W.tagline}
        </CountedLabel>
        <Input
          id="editor-tagline"
          className="h-11"
          value={tagline}
          maxLength={TAGLINE_MAX}
          placeholder={W.taglinePlaceholder}
          onChange={(e) =>
            update((c): StorefrontContent => ({ ...c, tagline: orNull(e.target.value) }), 'tagline')
          }
        />
        <FieldDescription>{W.taglineHelp}</FieldDescription>
      </Field>

      <section className="flex flex-col gap-3 border-t pt-5">
        <ImageUploadRow
          id="editor-logo"
          kind="logo"
          maxSide={512}
          label={W.logo}
          src={logoSrc}
          shape={look.logoShape}
          pickLabel={W.uploadLogo}
          replaceLabel={W.replaceLogo}
          prepare={squareLogo}
          // T156: the shape said before picking. No crop step: squareLogo already trims and squares it
          // and keeps a see-through background.
          frame={{ shape: look.logoShape === 'circle' ? 'circle' : 'square', minSide: 512 }}
          onUploaded={(upload) => {
            void pictureRef(upload).then((ref) => update((c) => ({ ...c, logo: ref }), 'logo'));
          }}
          onRemove={content.logo ? () => update((c) => ({ ...c, logo: null }), 'logo') : undefined}
        />
        {content.logo ? null : <p className="text-sm text-muted-foreground">{W.noLogo}</p>}
        {logo.status === 'ready' && logo.reading.whiteBox ? (
          <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-3">
            <p className="text-sm">{W.whiteBox}</p>
            <Button
              variant="outline"
              className="h-11 self-start md:h-9"
              disabled={clearing}
              onClick={() => void clearWhite()}
            >
              {clearing ? <Spinner /> : <EraserIcon />}
              {clearing ? W.removingWhite : W.removeWhite}
            </Button>
          </div>
        ) : null}
        <ToggleGroup
          aria-label={W.shape}
          value={[look.logoShape]}
          onValueChange={(value) => {
            const shape = LOGO_SHAPES.find((s): s is LogoShape => s === value[0]);
            if (shape)
              update((c) => ({ ...c, look: { ...c.look, logoShape: shape } }), 'logo-shape');
          }}
          className="grid w-full grid-cols-2 gap-2.5"
        >
          {LOGO_SHAPES.map((shape) => (
            <ToggleGroupItem
              key={shape}
              value={shape}
              className="h-13 gap-2.5 rounded-2xl border border-border bg-card px-2 text-sm font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-primary"
            >
              <span
                aria-hidden
                style={cssVars({ '--swatch': look.brandColor })}
                className={cn(
                  'size-6 shrink-0 bg-(--swatch)',
                  shape === 'circle' ? 'rounded-full' : 'rounded-md',
                )}
              />
              {W.shapes[shape]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {content.logo ? (
          <Field>
            <FieldLabel id="editor-logo-background">{W.background}</FieldLabel>
            <ToggleGroup
              aria-labelledby="editor-logo-background"
              value={[look.logoBackground]}
              onValueChange={(value) => {
                const logoBackground = LOGO_BACKGROUNDS.find(
                  (b): b is LogoBackground => b === value[0],
                );
                if (logoBackground)
                  update((c) => ({ ...c, look: { ...c.look, logoBackground } }), 'logo-background');
              }}
              style={cssVars(lookVars(look).vars)}
              className="grid w-full grid-cols-3 gap-2.5"
            >
              {LOGO_BACKGROUNDS.map((background) => (
                <ToggleGroupItem
                  key={background}
                  value={background}
                  className="h-auto flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 py-2.5 text-xs font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-primary"
                >
                  <span
                    aria-hidden
                    className="flex size-11 items-center justify-center overflow-hidden rounded-xl border border-border bg-(--sp-60)"
                  >
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt=""
                        className={cn(
                          'size-8 object-cover',
                          look.logoShape === 'circle' ? 'rounded-full' : 'rounded-md',
                          background === 'soft'
                            ? 'bg-(--sp-soft)'
                            : LOGO_BACKGROUND_CLASS[background],
                        )}
                      />
                    ) : null}
                  </span>
                  {W.backgrounds[background]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>{W.backgroundHelp}</FieldDescription>
          </Field>
        ) : null}
      </section>

      <div className="border-t pt-5">
        <LogoPlaces look={look} logo={logoSrc} name={shop.name} />
      </div>
    </PanelBody>
  );
}
