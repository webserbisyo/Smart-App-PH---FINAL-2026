import { landingWords, type StarterPrices } from '@smartapp/core/plan-words.js';
import { cn } from '@smartapp/ui/lib/utils';
import { Section, Title } from '../parts/section';

const W = landingWords.days;

/** What happens in the free days, one paper note per step. */
export function Days({ prices }: { prices: StarterPrices }) {
  const steps = [
    W.today,
    W.menu,
    { ...W.live, line: W.live.line(prices.trialDays) },
    { ...W.end, when: W.end.when(prices.trialDays), line: W.end.line(prices.monthly) },
  ];
  return (
    <Section id="start" tone="land-fill-red text-land-white" edge="2" dots>
      <Title strip={W.strip(prices.trialDays)}>{W.title}</Title>
      <ol className="mt-8.5 grid gap-4.5 text-land-ink sm:grid-cols-2 land:grid-cols-4">
        {steps.map(({ when, title, line }, i) => (
          <li
            key={title}
            className={cn(
              'bg-land-cream px-4.5 pt-5 pb-5.5 shadow-lg',
              i % 2 === 0 ? '-land-tilt-1' : 'land-tilt-1 sm:translate-y-3.5',
            )}
          >
            <b className="block land-hand text-2xl leading-none text-land-blue">{when}</b>
            <h3 className="my-1.75 land-head land-size-2 uppercase">{title}</h3>
            <p className="text-base/snug">{line}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
