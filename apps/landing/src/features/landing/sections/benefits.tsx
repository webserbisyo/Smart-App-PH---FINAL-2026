import { landingWords } from '@smartapp/core/plan-words.js';
import { cn } from '@smartapp/ui/lib/utils';
import { Section, Sub, Title } from '../parts/section';

const W = landingWords.benefits;
const cards = [
  { href: '#pera', look: 'bg-land-yellow -land-tilt-1', ...W.pera },
  { href: '#stamps', look: 'bg-land-pink land-tilt-1', ...W.suki },
  { href: '#oras', look: 'bg-land-mint -land-tilt-0.5', ...W.oras },
];

/** The three things a shop keeps: each card opens its own section below. */
export function Benefits() {
  return (
    <Section id="benefits" tone="land-fill-ink text-land-white" flip>
      <Title strip={W.strip}>{W.title}</Title>
      <Sub>{W.line}</Sub>
      <ul className="mt-8.5 grid gap-3 md:grid-cols-3 lg:gap-6">
        {cards.map(({ href, look, title, line }) => (
          <li key={href}>
            <a
              href={href}
              className={cn(
                'block px-5 pt-5.5 pb-6 text-land-ink transition-transform duration-base land-scrap hover:-translate-y-1.5',
                look,
              )}
            >
              <b className="block land-title land-size-5">{title}</b>
              <span className="mt-2.5 block leading-snug font-bold">{line}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
