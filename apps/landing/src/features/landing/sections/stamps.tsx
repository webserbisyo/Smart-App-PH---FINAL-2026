import { landingWords } from '@smartapp/core/plan-words.js';
import { formatPeso } from '@smartapp/core/rules/money.js';
import { CLIPS } from '../media';
import { Clip } from '../parts/clip';
import { Picture } from '../parts/picture';
import { Section, Sub, Title } from '../parts/section';
import { StampCard } from '../parts/stamp-card';
import { stampRule } from '../sample';

const W = landingWords.stamps;
const S = landingWords.screens;
const needed = stampRule.stampsNeeded;

/** The stamp card: one card filling up, and what the shop sold before it gives the prize. */
export function Stamps() {
  return (
    <Section id="stamps" tone="land-fill-pink">
      <div className="mb-3.5 flex items-center gap-3.5">
        <Picture
          file="joy"
          alt={W.owner}
          width={420}
          height={485}
          className="h-auto w-22 md:w-26"
        />
        <p className="land-hand land-size-3">{W.quote}</p>
      </div>
      <Title>{W.title}</Title>
      <Sub>{W.line(formatPeso(stampRule.minOrderTotal))}</Sub>
      <StampCard
        needed={needed}
        minOrder={stampRule.minOrderTotal}
        words={{
          card: W.card(needed),
          free: W.free,
          play: W.play,
          pause: W.pause,
          prize: W.prize,
          none: W.none,
          welcome: W.welcome,
          full: W.full,
          soFar: Array.from({ length: needed }, (_, n) => W.soFar(needed - n)),
          stamps: Array.from({ length: needed }, (_, i) => W.stamp(i + 1)),
        }}
        phone={
          <Clip
            clip={CLIPS.stamps}
            label={S.stamps}
            words={landingWords.clip}
            frame="land-phone"
            className="mx-auto max-w-60 land-tilt-2"
          />
        }
      />
      <div className="mt-10 grid land-cols-35 items-center gap-x-15 gap-y-5 lg:mt-16">
        <div>
          <h3 className="mb-2.5 land-head land-size-4 uppercase">{W.seeTitle}</h3>
          <p>{W.seeLine}</p>
        </div>
        <Clip
          clip={CLIPS.giveStamp}
          label={S.giveStamp}
          lines={landingWords.cues.stamp}
          words={landingWords.clip}
          frame="land-laptop"
        />
      </div>
    </Section>
  );
}
