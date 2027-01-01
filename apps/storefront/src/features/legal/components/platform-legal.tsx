import { LanguagesIcon, MailIcon } from 'lucide-react';
import { artPath, formatManila, PLAN_TRIAL_DAYS } from '@smartapp/core';
import {
  PLATFORM_CONTACT_EMAIL,
  PLATFORM_LEGAL_UPDATED_AT,
  PLATFORM_PRIVACY_PATH,
  PLATFORM_TERMS_PATH,
  legalWords,
  termsWords,
  type LegalPageWords,
  type LegalSection,
} from '@smartapp/core/legal-words.js';
import { buttonVariants } from '@smartapp/ui/components/button';
import { cn } from '@smartapp/ui/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@smartapp/ui/components/reui/alert';

const W = legalWords;

function sectionId(page: 'terms' | 'privacy', id: string): string {
  return `${page}-${id}`;
}

function Section({ page, section }: { page: 'terms' | 'privacy'; section: LegalSection }) {
  const id = sectionId(page, section.id);
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-24 flex-col gap-2 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
    >
      <h2 id={`${id}-title`} className="text-lg font-bold">
        {section.title}
      </h2>
      {section.items ? (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted-foreground marker:text-primary">
          {section.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {section.body?.map((line) => (
        <p key={line} className="text-muted-foreground">
          {line}
        </p>
      ))}
      {section.id === 'contact' ? (
        // A plain link, not InfoList: its Separator is client code, and any client part on these pages
        // regroups the shop pages' first JavaScript past the 300 KB budget (T31).
        <a
          href={`mailto:${PLATFORM_CONTACT_EMAIL}`}
          className="flex min-h-11 items-center gap-3 rounded-2xl bg-muted/50 px-3 py-2 hover:bg-muted"
        >
          <MailIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">{W.contactLabel}</span>
            <span className="text-sm break-all text-muted-foreground">
              {PLATFORM_CONTACT_EMAIL}
            </span>
          </span>
        </a>
      ) : null}
    </section>
  );
}

/**
 * Smart App PH's own Terms or Privacy notice for shop owners (T165): a Filipino summary on top, a list of
 * parts, then each part. Static text from core; the other page and the platform home sit at the end.
 */
export function PlatformLegal({
  page,
  trialDays,
}: {
  page: 'terms' | 'privacy';
  // The free trial days from Super Admin › Setup (T261); only the Terms say them.
  trialDays?: number;
}) {
  const words: LegalPageWords =
    page === 'terms' ? termsWords(trialDays ?? PLAN_TRIAL_DAYS) : W.privacy;
  const other =
    page === 'terms'
      ? { href: PLATFORM_PRIVACY_PATH, label: W.otherPrivacy }
      : { href: PLATFORM_TERMS_PATH, label: W.otherTerms };
  const sections = words.sections;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6 pb-10">
      <header className="flex items-center gap-4">
        <img
          src={artPath('privacy')}
          alt=""
          width={72}
          height={72}
          decoding="async"
          className="size-16 shrink-0 object-contain drop-shadow-md"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-semibold text-primary">{W.brand}</p>
          <h1 className="text-2xl font-bold tracking-tight">{words.title}</h1>
          <p className="text-sm text-muted-foreground">{words.intro}</p>
        </div>
      </header>

      <Alert variant="info" lang="fil">
        <LanguagesIcon aria-hidden="true" />
        <AlertTitle>{words.filipinoTitle}</AlertTitle>
        <AlertDescription>
          <ul className="flex list-disc flex-col gap-1 pl-4">
            {words.filipino.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>

      <nav aria-label={W.contents} className="flex flex-col gap-2 px-1">
        <h2 className="text-sm font-semibold text-muted-foreground">{W.contents}</h2>
        <ul className="flex flex-wrap gap-2">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${sectionId(page, section.id)}`}
                className="inline-flex min-h-11 items-center rounded-full bg-card px-4 text-sm font-medium ring-1 ring-foreground/10 hover:bg-muted"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {sections.map((section) => (
        <Section key={section.id} page={page} section={section} />
      ))}

      <footer className="flex flex-col items-center gap-3 pt-2 text-center">
        <p className="text-sm text-balance text-muted-foreground">{W.temporary}</p>
        <p className="text-sm text-muted-foreground">
          {W.lastUpdated(formatManila(PLATFORM_LEGAL_UPDATED_AT, 'date'))}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <a
            href={other.href}
            className={cn(buttonVariants({ variant: 'outline' }), 'h-11 rounded-full px-6')}
          >
            {other.label}
          </a>
          <a
            href="/"
            className={cn(buttonVariants({ variant: 'ghost' }), 'h-11 rounded-full px-6')}
          >
            {W.home}
          </a>
        </div>
      </footer>
    </main>
  );
}
