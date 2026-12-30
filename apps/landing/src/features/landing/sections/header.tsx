import { landingWords } from '@smartapp/core/plan-words.js';
import { links } from '../links';
import { mediaUrl } from '../media';
import { StartLink } from '../parts/start-link';

const W = landingWords.nav;

/** Our mark and name. It opens the top of the page. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <a
      href="#top"
      className="inline-flex min-h-11 items-center gap-2 text-lg font-extrabold tracking-tight whitespace-nowrap"
    >
      <img src={mediaUrl('mark.webp')} alt="" width={34} height={34} />
      <span>
        Smart App <b className={onDark ? undefined : 'text-land-blue'}>PH</b>
      </span>
    </a>
  );
}

export function Header() {
  const pages = [
    { href: '#how', label: W.how },
    { href: '#benefits', label: W.benefits },
    { href: '#samples', label: W.samples },
    { href: '#price', label: W.price },
    { href: '#questions', label: W.questions },
  ];
  return (
    <header className="sticky top-0 z-20 border-b-2 border-land-ink bg-land-cream">
      <div className="land-wrap flex min-h-15.5 items-center gap-4 lg:gap-5.5">
        <Logo />
        <nav
          aria-label={W.label}
          className="mr-auto ml-1 hidden gap-4 text-sm font-bold whitespace-nowrap land:flex lg:ml-3 lg:gap-5"
        >
          {pages.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-11 min-w-11 items-center justify-center last:hidden lg:last:inline-flex"
            >
              {label}
            </a>
          ))}
        </nav>
        <a
          href={links.login}
          className="hidden min-h-11 items-center px-1 text-sm font-bold whitespace-nowrap land:inline-flex"
        >
          {W.login}
        </a>
        <StartLink href={links.start} size="sm" className="ml-auto whitespace-nowrap land:ml-0">
          {W.start}
        </StartLink>
      </div>
    </header>
  );
}
