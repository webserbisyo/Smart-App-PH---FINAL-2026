import { landingWords } from '@smartapp/core/plan-words.js';
import { CLIPS } from '../media';
import { CheckList } from '../parts/check-list';
import { Clip } from '../parts/clip';
import { Screen } from '../parts/screen';
import { Section, Sub, Title } from '../parts/section';

const W = landingWords.counter;
const S = landingWords.screens;

/** Walk-ins: the counter on the devices a shop already has. */
export function Counter() {
  return (
    <Section
      tone="land-fill-cream"
      edge="2"
      className="grid land-cols-55 items-center gap-x-17.5 gap-y-8"
    >
      <div>
        <Title strip={W.strip}>{W.title}</Title>
        <Sub>{W.line}</Sub>
        <CheckList points={W.points} layout="column" check="blue" className="mt-4" />
        <div className="relative mt-8.5 pb-10">
          <Screen file="ks_board_l" alt={S.boardLaptop} frame="land-laptop" />
          <Screen
            file="ks_new"
            alt={S.newOrder}
            frame="land-phone"
            className="absolute right-0 bottom-0 w-3/10 land-tilt-4"
          />
        </div>
      </div>
      <Clip
        clip={CLIPS.open}
        label={S.open}
        lines={landingWords.cues.open}
        words={landingWords.clip}
        frame="land-tablet"
        className="mx-auto max-w-102.5"
      />
    </Section>
  );
}
