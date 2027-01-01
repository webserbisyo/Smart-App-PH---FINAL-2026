import { PLATFORM_CONTACT_EMAIL } from '@smartapp/core/legal-words.js';
import { landingWords } from '@smartapp/core/plan-words.js';
import { links } from '../links';
import { Section } from '../parts/section';
import { StartLink } from '../parts/start-link';
import { Logo } from './header';

const link = 'inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline';

/** The last word and the last Start button. */
export function End({ trialDays }: { trialDays: number }) {
  return (
    <Section tone="land-fill-red text-land-white" dots className="text-center">
      <h2 className="land-title land-size-end">
        {landingWords.end.title} <span className="land-strip">{landingWords.end.strip}</span>
      </h2>
      <StartLink href={links.start} className="mt-7">
        {landingWords.start(trialDays)}
      </StartLink>
    </Section>
  );
}

export function Footer() {
  return (
    <footer className="bg-land-ink pt-6.5 pb-24 text-sm text-land-mist md:pb-6.5">
      <div className="land-wrap flex flex-wrap items-center gap-x-6.5 gap-y-1">
        <div className="w-full text-land-white sm:mr-auto sm:w-auto">
          <Logo onDark />
        </div>
        {/* The top bar has Log in from tablets up; phones get it here. */}
        <a href={links.login} className={`${link} land:hidden`}>
          {landingWords.nav.login}
        </a>
        <a href={links.terms} className={link}>
          {landingWords.footer.terms}
        </a>
        <a href={links.privacy} className={link}>
          {landingWords.footer.privacy}
        </a>
        <a href={links.email} className={link}>
          {PLATFORM_CONTACT_EMAIL}
        </a>
      </div>
    </footer>
  );
}
