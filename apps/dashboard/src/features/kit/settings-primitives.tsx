import * as React from 'react';
import {
  PAYMENT_METHODS,
  OWNER_FACE_SEEDS,
  STARTING_MAKE,
  avatarSvgSrc,
  type AvatarMake,
  type FaceRecipe,
  type OwnerAvatar,
} from '@smartapp/core';
import { Avatar, AvatarFallback, AvatarImage } from '@smartapp/ui/components/avatar';
import {
  CompareSlider,
  CompareSliderAfter,
  CompareSliderBefore,
  CompareSliderHandle,
  CompareSliderLabel,
} from '@smartapp/ui/components/compare-slider';
import {
  Gauge,
  GaugeIndicator,
  GaugeLabel,
  GaugeRange,
  GaugeTrack,
  GaugeValueText,
} from '@smartapp/ui/components/gauge';
import { Slider } from '@smartapp/ui/components/slider';
import {
  TimePicker,
  TimePickerContent,
  TimePickerHour,
  TimePickerInput,
  TimePickerInputGroup,
  TimePickerLabel,
  TimePickerMinute,
  TimePickerPeriod,
  TimePickerSeparator,
  TimePickerTrigger,
} from '@smartapp/ui/components/time-picker';
import { AvatarMaker } from '@smartapp/ui/compositions/avatar-maker';
import { BRAND_MARKS, BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { ContactTiles } from '@smartapp/ui/compositions/contact-tiles';
import { FaceCustomiser } from '@smartapp/ui/compositions/face-customiser';
import { FacePicker } from '@smartapp/ui/compositions/face-picker';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { PersonAvatar } from '@smartapp/ui/compositions/person-avatar';
import { ShopTheme } from '@smartapp/ui/compositions/shop-theme';
import { KitSection } from './kit-section.js';

function SliderDemo() {
  const [km, setKm] = React.useState(2.5);
  return (
    <div className="flex max-w-sm flex-col gap-1 text-sm font-semibold tabular-nums">
      {km} km
      <Slider
        value={[km]}
        onValueChange={(next) => {
          const value = Array.isArray(next) ? next[0] : next;
          if (typeof value === 'number') setKm(value);
        }}
        min={0.5}
        max={7}
        step={0.5}
        aria-label="Distance in km"
        className="*:h-11 *:*:last:size-5"
      />
    </div>
  );
}

function MakerDemo() {
  const [made, setMade] = React.useState<{ make: AvatarMake; svg: string | null }>({
    make: STARTING_MAKE,
    svg: null,
  });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Avatar className="size-20 bg-avatar-sky">
        {made.svg ? <AvatarImage src={avatarSvgSrc(made.svg)} alt="" /> : null}
        <AvatarFallback className="bg-avatar-sky">JM</AvatarFallback>
      </Avatar>
      <AvatarMaker
        value={made.make}
        tileClassName="bg-avatar-sky"
        onChange={(make, svg) => setMade({ make, svg })}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        Saved as {JSON.stringify(made.make)} and a {Math.round((made.svg?.length ?? 0) / 1000)} KB
        drawing
      </p>
    </div>
  );
}

function CustomiserDemo() {
  const [made, setMade] = React.useState<{ recipe: FaceRecipe; svg: string | null }>({
    recipe: { style: 'soft', seed: OWNER_FACE_SEEDS[0], parts: {} },
    svg: null,
  });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Avatar className="size-20 bg-avatar-mint">
        {made.svg ? <AvatarImage src={avatarSvgSrc(made.svg)} alt="" /> : null}
        <AvatarFallback className="bg-avatar-mint">JM</AvatarFallback>
      </Avatar>
      <FaceCustomiser
        value={made.recipe}
        tileClassName="bg-avatar-mint"
        onChange={(recipe, svg) => setMade({ recipe, svg })}
      />
    </div>
  );
}

function FacePickerDemo() {
  const [avatar, setAvatar] = React.useState<OwnerAvatar>({
    kind: 'face',
    style: 'people',
    face: 2,
    theme: 'sky',
  });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <PersonAvatar avatar={avatar} name="Juan Morales" className="size-20 text-xl" />
      <FacePicker value={avatar} name="Juan Morales" onChange={setAvatar} />
    </div>
  );
}

function TimeDemo() {
  const [value, setValue] = React.useState('09:00');
  return (
    <div className="flex flex-col gap-2">
      <TimePicker
        value={value}
        onValueChange={setValue}
        locale="en-PH"
        minuteStep={5}
        className="w-40"
      >
        <TimePickerLabel>Monday opens</TimePickerLabel>
        <TimePickerInputGroup className="h-9">
          <TimePickerInput segment="hour" />
          <TimePickerSeparator />
          <TimePickerInput segment="minute" />
          <TimePickerInput segment="period" />
          <TimePickerTrigger />
        </TimePickerInputGroup>
        <TimePickerContent>
          <TimePickerHour />
          <TimePickerMinute />
          <TimePickerPeriod />
        </TimePickerContent>
      </TimePicker>
      <p className="text-xs text-muted-foreground tabular-nums">Saved as {value}</p>
    </div>
  );
}

function GaugeDemo({ used, tone }: { used: number; tone: string }) {
  return (
    <Gauge value={used} max={500} size={140} thickness={12} startAngle={-120} endAngle={120}>
      <GaugeIndicator>
        <GaugeTrack />
        <GaugeRange className={tone} />
      </GaugeIndicator>
      <GaugeValueText>{used} MB</GaugeValueText>
      <GaugeLabel>of 500 MB</GaugeLabel>
    </Gauge>
  );
}

// A shop's contact facts for the Contact tiles demo (kit only).
const KIT_CONTACT = {
  phone: '0917 123 4567',
  messengerUsername: 'kantosmash',
  facebookUrl: 'https://www.facebook.com/kantosmash',
  googleReviewUrl: null,
  address: '12 Kalayaan Ave, Quezon City',
  showAddress: true,
  pin: { lat: 14.65, lng: 121.05 },
  pickupNote: null,
};

/** Settings pieces on /kit (T64 to T66, T83): DiceUI Time Picker, Gauge, Compare Slider and the picture maker. */
export function SettingsPrimitiveSections() {
  return (
    <>
      <KitSection
        title="Picture maker"
        library="composition (Toggle Group, Skeleton, DiceBear Adventurer)"
        path="packages/ui/src/compositions/avatar-maker.tsx"
        usedIn="Kit only since T95 (members now pick with the Face Picker); older made pictures still show"
      >
        <MakerDemo />
      </KitSection>
      <KitSection
        title="Face Customiser"
        library="composition (DiceBear 9.4.3, one style loaded on demand)"
        path="packages/ui/src/compositions/face-customiser.tsx"
        usedIn="Settings Change picture and the storefront picture picker, Customise this face (T93, T95)"
      >
        <CustomiserDemo />
      </KitSection>
      <KitSection
        title="Face Picker"
        library="composition (Toggle Group, Scroller, Face Customiser, Person Avatar)"
        path="packages/ui/src/compositions/face-picker.tsx"
        usedIn="Settings Change picture, the storefront picture picker and Join More faces (T95)"
      >
        <FacePickerDemo />
      </KitSection>
      <KitSection
        title="Time Picker"
        library="DiceUI (base-nova)"
        path="packages/ui/src/components/time-picker.tsx"
        usedIn="Settings Hours with a mouse and keyboard; phones use the native time wheel (T64)"
      >
        <TimeDemo />
      </KitSection>
      <KitSection
        title="Gauge"
        library="DiceUI (base-nova)"
        path="packages/ui/src/components/gauge.tsx"
        usedIn="Kit only since T202 (Settings › Photos and storage draws one bar)"
      >
        <div className="flex flex-wrap gap-6">
          <GaugeDemo used={212} tone="text-primary" />
          <GaugeDemo used={486} tone="text-warning" />
          <GaugeDemo used={500} tone="text-destructive" />
        </div>
      </KitSection>
      <KitSection
        title="Brand marks"
        library="composition (static SVG files: Simple Icons CC0, GCash and Maya files)"
        path="packages/ui/src/compositions/brand-mark.tsx"
        usedIn="Settings › Your shop and Payments, storefront contact tiles and Review us on Google, Super Admin Setup, Plan › Pay, Home money card (T156)"
      >
        <div className="flex flex-wrap items-center gap-4">
          {BRAND_MARKS.map((name) => (
            <span key={name} className="flex flex-col items-center gap-1 text-xs">
              <span className="flex h-10 items-center rounded-lg bg-brand-chip px-2 ring-1 ring-brand-chip-edge">
                <BrandMark name={name} className={name === 'maya' ? undefined : 'size-6'} />
              </span>
              {name}
            </span>
          ))}
        </div>
      </KitSection>
      <KitSection
        title="Pay method badge"
        library="composition (Brand mark, Lucide)"
        path="packages/ui/src/compositions/pay-method-icon.tsx"
        usedIn="Storefront checkout pay options, Settings › Payments switches and preview (T156)"
      >
        <div className="flex flex-wrap gap-3">
          {PAYMENT_METHODS.map((m) => (
            <PayMethodBadge key={m} method={m} />
          ))}
        </div>
      </KitSection>
      <KitSection
        title="Contact tiles"
        library="composition (IconTile, Brand mark)"
        path="packages/ui/src/compositions/contact-tiles.tsx"
        usedIn="Storefront Shop info and Home info card, Settings › Your shop preview (T156)"
      >
        <ShopTheme brandColor="#D7372F" surface="light">
          <div className="max-w-sm rounded-xl bg-card p-3">
            <ContactTiles contact={KIT_CONTACT} facebook />
          </div>
        </ShopTheme>
      </KitSection>
      <KitSection
        title="Slider"
        library="shadcn (base-nova)"
        path="packages/ui/src/components/slider.tsx"
        usedIn="Settings › Delivery: try a distance (T204)"
      >
        <SliderDemo />
      </KitSection>
      <KitSection
        title="Compare Slider"
        library="DiceUI (base-nova)"
        path="packages/ui/src/components/compare-slider.tsx"
        usedIn="Upload row Compare and the Storage try-out: original against what we save (T65)"
      >
        <CompareSlider className="aspect-video w-full max-w-md overflow-hidden rounded-xl">
          <CompareSliderBefore>
            <div className="size-full bg-success-soft" />
          </CompareSliderBefore>
          <CompareSliderAfter>
            <div className="size-full bg-primary/30" />
          </CompareSliderAfter>
          <CompareSliderHandle />
          <CompareSliderLabel side="before">Original · 4.2 MB</CompareSliderLabel>
          <CompareSliderLabel side="after">Saved · 180 KB</CompareSliderLabel>
        </CompareSlider>
      </KitSection>
    </>
  );
}
