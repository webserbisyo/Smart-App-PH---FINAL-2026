import type { ComponentType, ReactNode, SVGProps } from 'react';
import {
  BadgePercentIcon,
  BellRingIcon,
  BikeIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CheckIcon,
  ChevronDownIcon,
  ConciergeBellIcon,
  GiftIcon,
  GlobeIcon,
  HeartHandshakeIcon,
  ImagesIcon,
  LifeBuoyIcon,
  MailIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  PaletteIcon,
  PrinterIcon,
  QrCodeIcon,
  ReceiptTextIcon,
  RocketIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  SparklesIcon,
  StampIcon,
  StoreIcon,
  UsersRoundIcon,
  WalletIcon,
} from 'lucide-react';
import { SAMPLES_PATH } from '@smartapp/core';
import {
  PLATFORM_CONTACT_EMAIL,
  PLATFORM_PRIVACY_PATH,
  PLATFORM_TERMS_PATH,
} from '@smartapp/core/legal-words.js';
import { planWords, starterPrices } from '@smartapp/core/plan-words.js';
import { buttonVariants } from '@smartapp/ui/components/button';
import { BrandLockup } from '@smartapp/ui/compositions/brand-lockup';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { cn } from '@smartapp/ui/lib/utils';
import { dashboardOrigin } from '@/env';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const W = planWords;

// One Lucide icon per line of the page (T168), keyed by the ids in plan-words.ts.
const PLAN_ICONS: Record<string, Icon> = {
  stamp: StampIcon,
  prize: GiftIcon,
  members: UsersRoundIcon,
  news: MegaphoneIcon,
  welcome: SparklesIcon,
  app: RocketIcon,
  link: GlobeIcon,
  install: SmartphoneIcon,
  look: PaletteIcon,
  menu: BookOpenIcon,
  orders: ReceiptTextIcon,
  alerts: BellRingIcon,
  paid: WalletIcon,
  counter: ConciergeBellIcon,
  delivery: BikeIcon,
  print: PrinterIcon,
  know: ChartColumnIcon,
  sales: ChartColumnIcon,
  calendar: CalendarDaysIcon,
  messenger: MessageCircleIcon,
  help: HeartHandshakeIcon,
  setup: LifeBuoyIcon,
  posters: QrCodeIcon,
  storage: ImagesIcon,
  yours: ShieldCheckIcon,
};

function iconOf(id: string): Icon {
  return PLAN_ICONS[id] ?? CheckIcon;
}

const HERO_ICONS: readonly Icon[] = [StoreIcon, BadgePercentIcon, SmartphoneIcon];

// The sample stamp card: 5 of 8, the last tile is the prize.
const SAMPLE_NEEDED = 8;
const SAMPLE_STAMPED = 5;

function Tile({ icon: IconPart, tone }: { icon: Icon; tone: 'brand' | 'soft' | 'member' }) {
  return (
    <span
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-xl',
        tone === 'brand' && 'bg-primary text-primary-foreground',
        tone === 'soft' && 'bg-info-soft text-primary',
        tone === 'member' && 'bg-card text-member-text ring-1 ring-member/30',
      )}
    >
      <IconPart aria-hidden="true" className="size-5" />
    </span>
  );
}

function FeatureLine({
  id,
  title,
  line,
  tone,
}: {
  id: string;
  title: string;
  line: string;
  tone: 'soft' | 'member';
}) {
  return (
    <li className="flex items-start gap-3.5">
      <Tile icon={iconOf(id)} tone={tone} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="text-sm text-muted-foreground">{line}</span>
      </span>
    </li>
  );
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
      {children}
    </h2>
  );
}

function PriceCard() {
  const p = starterPrices();
  const C = W.card;
  return (
    <section
      id="start"
      aria-labelledby="start-title"
      className="flex w-full max-w-md flex-col gap-5 rounded-3xl bg-card p-6 shadow-lg ring-1 ring-foreground/8 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <Tile icon={RocketIcon} tone="soft" />
          <h2 id="start-title" className="text-2xl font-extrabold">
            {C.name}
          </h2>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-member-soft px-3 py-1.5 text-sm font-bold text-member-soft-foreground">
          <GiftIcon aria-hidden="true" className="size-4" />
          {C.trialBadge(p.trialDays)}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-1.5">
          <span className="text-5xl font-extrabold tracking-tight tabular">{p.monthly}</span>
          <span className="text-muted-foreground">{C.perMonth}</span>
        </p>
        <p className="text-sm text-muted-foreground">{C.perDay(p.perDay)}</p>
      </div>
      <div className="flex flex-col gap-1 rounded-2xl bg-muted/60 p-4">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {C.sixTitle(p.six)}
          {p.freeMonths > 0 ? (
            <span className="rounded-full bg-member px-2 py-0.5 text-xs font-bold text-member-foreground">
              {C.sixBadge}
            </span>
          ) : null}
        </p>
        <p className="text-sm text-muted-foreground">{C.sixLine(p.freeMonths, p.sixPerMonth)}</p>
      </div>
      <a
        href={`${dashboardOrigin}/signup`}
        className={cn(buttonVariants({ size: 'lg' }), 'h-12 w-full text-base')}
      >
        {C.start(p.trialDays)}
      </a>
      <ul className="flex flex-col gap-2.5">
        {C.promises.map((line) => (
          <li key={line} className="flex items-center gap-2.5 text-sm">
            <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-member-text" />
            {line}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center gap-2 border-t pt-4 text-sm text-muted-foreground">
        {C.payWith}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-chip px-2.5 py-1 font-semibold text-foreground ring-1 ring-brand-chip-edge">
          <BrandMark name="gcash" />
          GCash
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-chip px-2.5 py-1 font-semibold text-foreground ring-1 ring-brand-chip-edge">
          <BrandMark name="maya" />
          <span className="sr-only">Maya</span>
        </span>
      </p>
    </section>
  );
}

function SampleStampCard() {
  const S = W.suki;
  const tiles = Array.from({ length: SAMPLE_NEEDED }, (_, index) => index);
  return (
    <figure className="flex w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-card shadow-lg ring-1 ring-member/20">
      {/* The logo gradient as the loyalty card strip (T35): decoration only, no text on it. */}
      <div aria-hidden="true" className="h-2 brand-gradient" />
      <div className="flex flex-col gap-4 p-5">
        <figcaption className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-sm text-muted-foreground">{S.sampleShop}</span>
            <span className="text-lg font-extrabold">
              {S.sampleCount(SAMPLE_STAMPED, SAMPLE_NEEDED)}
            </span>
          </span>
          <StampIcon aria-hidden="true" className="size-7 text-member-text" />
        </figcaption>
        <ul aria-hidden="true" className="grid grid-cols-4 gap-3">
          {tiles.map((index) => {
            const stamped = index < SAMPLE_STAMPED;
            const prize = index === SAMPLE_NEEDED - 1;
            return (
              <li
                key={index}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-full text-sm font-semibold tabular',
                  stamped && 'bg-member text-member-foreground',
                  !stamped &&
                    !prize &&
                    'border-2 border-dashed border-member/40 text-muted-foreground',
                  prize && 'bg-member-soft text-member-text ring-2 ring-member/40',
                )}
              >
                {stamped ? (
                  <StampIcon className="size-5" />
                ) : prize ? (
                  <GiftIcon className="size-5" />
                ) : (
                  index + 1
                )}
              </li>
            );
          })}
        </ul>
        <p className="flex items-center gap-2 rounded-xl bg-member-soft px-3 py-2.5 text-sm font-semibold text-member-soft-foreground">
          <GiftIcon aria-hidden="true" className="size-4 shrink-0" />
          {S.samplePrize(SAMPLE_NEEDED - SAMPLE_STAMPED - 1)}
        </p>
      </div>
    </figure>
  );
}

/**
 * The public Starter plan page (T168): price card, the stamp card first, everything in Starter in four
 * groups with one icon per line, how it works, questions and one last call. Static and server-only: no
 * client part, so it adds nothing to the shop pages' first JavaScript (T31). Questions use <details>.
 */
export function PlansScreen() {
  const p = starterPrices();
  const signup = `${dashboardOrigin}/signup`;
  const steps = [
    W.steps.signup,
    { title: W.steps.live.title(p.trialDays), line: W.steps.live.line },
    { title: W.steps.pay.title(p.monthly), line: W.steps.pay.line },
  ];
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <a href="/" className="inline-flex min-h-11 items-center" aria-label={W.brand}>
            <BrandLockup name="Smart App PH" size="sm" />
          </a>
          <nav aria-label={W.title} className="flex flex-wrap items-center gap-1">
            <a
              href={SAMPLES_PATH}
              className={cn(buttonVariants({ variant: 'ghost' }), 'h-11 max-sm:hidden')}
            >
              {W.nav.samples}
            </a>
            <a
              href={`${dashboardOrigin}/login`}
              className={cn(buttonVariants({ variant: 'ghost' }), 'h-11')}
            >
              {W.nav.login}
            </a>
            <a href={signup} className={cn(buttonVariants(), 'h-11 px-4')}>
              {W.nav.start}
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 py-10 sm:gap-16 sm:px-6 sm:py-14">
        <section className="flex flex-col items-center gap-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex max-w-xl flex-col gap-5">
            <p className="inline-flex items-center gap-2 self-start rounded-full bg-info-soft px-3 py-1.5 text-sm font-bold text-info-soft-foreground">
              <SparklesIcon aria-hidden="true" className="size-4" />
              {W.eyebrow}
            </p>
            <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl">
              {W.headline}
            </h1>
            <p className="text-lg text-muted-foreground">{W.intro}</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {W.heroFacts.map((fact, index) => {
                const FactIcon = HERO_ICONS[index] ?? CheckIcon;
                return (
                  <li key={fact} className="inline-flex items-center gap-2 text-sm font-medium">
                    <FactIcon aria-hidden="true" className="size-4 text-primary" />
                    {fact}
                  </li>
                );
              })}
            </ul>
          </div>
          <PriceCard />
        </section>

        <section
          aria-labelledby="suki-title"
          className="flex flex-col items-center gap-8 rounded-3xl bg-member-soft p-6 sm:p-10 lg:flex-row lg:items-center"
        >
          <SampleStampCard />
          <div className="flex min-w-0 flex-1 flex-col gap-6">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold tracking-wide text-member-text uppercase">
                {W.suki.eyebrow}
              </p>
              <SectionTitle id="suki-title">{W.suki.title}</SectionTitle>
              <p className="text-muted-foreground">{W.suki.intro}</p>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2">
              {W.suki.lines.map((line) => (
                <FeatureLine key={line.id} {...line} tone="member" />
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="everything-title" className="flex flex-col gap-7">
          <div className="flex max-w-2xl flex-col gap-2">
            <SectionTitle id="everything-title">{W.everything.title}</SectionTitle>
            <p className="text-muted-foreground">{W.everything.intro}</p>
          </div>
          <div className="grid items-start gap-5 md:grid-cols-2">
            {W.groups.map((group) => (
              <section
                key={group.id}
                aria-labelledby={`group-${group.id}`}
                className="flex flex-col gap-5 rounded-2xl bg-card p-6 shadow-xs ring-1 ring-foreground/8"
              >
                <div className="flex items-center gap-3">
                  <Tile icon={iconOf(group.id)} tone="brand" />
                  <span className="flex flex-col">
                    <h3 id={`group-${group.id}`} className="text-xl font-bold">
                      {group.title}
                    </h3>
                    <span className="text-sm text-muted-foreground">{group.subtitle}</span>
                  </span>
                </div>
                <ul className="flex flex-col gap-4">
                  {group.lines.map((line) => (
                    <FeatureLine key={line.id} {...line} tone="soft" />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="steps-title"
          className="flex flex-col gap-6 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-foreground/8 sm:p-10"
        >
          <h2 id="steps-title" className="text-2xl font-extrabold tracking-tight">
            {W.steps.title}
          </h2>
          <ol className="grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.line} className="flex gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-extrabold text-primary-foreground tabular">
                  {index + 1}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold">{step.title}</span>
                  <span className="text-sm text-muted-foreground">{step.line}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="questions-title" className="flex flex-col gap-8 lg:flex-row">
          <div className="flex flex-col gap-4 lg:w-80 lg:shrink-0">
            <h2 id="questions-title" className="text-2xl font-extrabold tracking-tight">
              {W.questions.title}
            </h2>
            <p className="text-muted-foreground">{W.questions.intro}</p>
            <div className="flex flex-col gap-2 rounded-2xl bg-info-soft p-5">
              <p className="font-semibold text-info-soft-foreground">{W.questions.moreTitle}</p>
              <p className="text-sm text-muted-foreground">{W.questions.moreLine}</p>
              <a
                href={`mailto:${PLATFORM_CONTACT_EMAIL}`}
                className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-2 hover:underline"
              >
                <MailIcon aria-hidden="true" className="size-4" />
                {W.questions.moreLink}
              </a>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col border-t">
            {W.questions.items.map((item) => (
              <details key={item.q} className="group border-b">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-4 font-semibold">
                  {item.q}
                  <ChevronDownIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <p className="pb-5 text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="closing-title"
          className="flex flex-col items-start gap-6 rounded-3xl bg-foreground p-7 text-background sm:p-12 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex max-w-xl flex-col gap-2">
            <h2 id="closing-title" className="text-3xl font-extrabold tracking-tight">
              {W.closing.title(p.trialDays)}
            </h2>
            <p className="text-background/80">{W.closing.line}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={signup} className={cn(buttonVariants({ size: 'lg' }), 'h-12 px-6 text-base')}>
              {W.closing.start}
            </a>
            <a
              href={SAMPLES_PATH}
              className={cn(
                buttonVariants({ size: 'lg', variant: 'outline' }),
                'h-12 border-background/30 bg-transparent px-6 text-base text-background hover:bg-background/10 hover:text-background',
              )}
            >
              {W.closing.sample}
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-muted-foreground sm:px-6">
          <span>{W.brand}</span>
          <nav aria-label={W.brand} className="flex flex-wrap gap-x-4">
            <a
              href={PLATFORM_TERMS_PATH}
              className="inline-flex min-h-11 items-center hover:text-foreground"
            >
              {W.footer.terms}
            </a>
            <a
              href={PLATFORM_PRIVACY_PATH}
              className="inline-flex min-h-11 items-center hover:text-foreground"
            >
              {W.footer.privacy}
            </a>
            <a
              href={`mailto:${PLATFORM_CONTACT_EMAIL}`}
              className="inline-flex min-h-11 items-center hover:text-foreground"
            >
              {PLATFORM_CONTACT_EMAIL}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
