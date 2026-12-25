import type { ReactNode } from 'react';
import { landingWords } from '@smartapp/core/plan-words.js';
import { CLIPS } from '../media';
import { Clip } from '../parts/clip';
import { QuestionTabs } from '../parts/question-tabs';
import { Screen } from '../parts/screen';
import { Section, Sub, Title } from '../parts/section';

const W = landingWords.oras;
const S = landingWords.screens;
const cues = landingWords.cues;
const clip = landingWords.clip;

function Answer({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <>
      <div>
        <h3 className="mb-2.5 land-head land-size-4 uppercase">{title}</h3>
        <p>{line}</p>
      </div>
      {children}
    </>
  );
}

/** The questions a shop types answers to every day, and who answers them now. */
export function Oras() {
  return (
    <Section id="oras" tone="land-fill-mint" edge="2">
      <Title strip={W.strip} end={W.titleEnd}>
        {W.title}
      </Title>
      <Sub>{W.line}</Sub>
      <QuestionTabs
        label={W.group}
        items={[
          {
            ask: W.price.ask,
            answer: (
              <Answer {...W.price}>
                <Screen
                  file="ks_menu"
                  alt={S.menu}
                  frame="land-phone"
                  className="mx-auto max-w-59"
                />
              </Answer>
            ),
          },
          {
            ask: W.stock.ask,
            answer: (
              <Answer {...W.stock}>
                <Clip
                  clip={CLIPS.soldOut}
                  label={S.soldOut}
                  lines={cues.soldOut}
                  words={clip}
                  frame="land-tablet"
                  className="mx-auto max-w-75"
                />
              </Answer>
            ),
          },
          {
            ask: W.paid.ask,
            answer: (
              <Answer {...W.paid}>
                <Clip
                  clip={CLIPS.pay}
                  label={S.pay}
                  lines={cues.pay}
                  words={clip}
                  frame="land-laptop"
                />
              </Answer>
            ),
          },
          {
            ask: W.sales.ask,
            answer: (
              <Answer {...W.sales}>
                <Clip
                  clip={CLIPS.dashboard}
                  label={S.dashboard}
                  lines={cues.dashboard}
                  words={clip}
                  frame="land-laptop"
                />
              </Answer>
            ),
          },
        ]}
      />
    </Section>
  );
}
