import { MinusIcon, PlusIcon } from 'lucide-react';
import { landingWords } from '@smartapp/core/plan-words.js';
import { Section, Title } from '../parts/section';

const W = landingWords.questions;
const icon = 'size-6 flex-none stroke-4 text-land-red-deep';

/** Questions before sign up. Plain <details>: they open without JavaScript. */
export function Questions({ trialDays }: { trialDays: number }) {
  return (
    <Section
      id="questions"
      tone="land-fill-cream"
      edge="2"
      flip
      className="grid land-cols-questions gap-x-15 gap-y-7.5"
    >
      <Title>{W.title}</Title>
      <div>
        {W.items(trialDays).map(({ q, a }) => (
          <details key={q} className="group border-b-2 border-land-ink">
            <summary className="flex min-h-15.5 cursor-pointer list-none items-center justify-between gap-3 py-4 text-lg leading-snug font-extrabold">
              {q}
              <PlusIcon aria-hidden="true" className={`${icon} group-open:hidden`} />
              <MinusIcon aria-hidden="true" className={`${icon} hidden group-open:block`} />
            </summary>
            <p className="pr-7.5 pb-5">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
