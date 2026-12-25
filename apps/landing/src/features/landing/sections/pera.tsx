import { landingWords, starterPrices } from '@smartapp/core/plan-words.js';
import { PLAN_CATALOG } from '@smartapp/core/rules/platform.js';
import { Commission } from '../parts/commission';
import { Section, Sub, Title } from '../parts/section';

const W = landingWords.pera;

/** ₱399 against commission: a bill to pull apart, a month to work out, and a fair word about delivery apps. */
export function Pera() {
  return (
    <Section id="pera" tone="land-fill-yellow" edge="2" flip>
      <Title strip={W.strip} number paper="white">
        {W.title}
      </Title>
      <Sub>{W.line}</Sub>
      <Commission
        fee={PLAN_CATALOG.starter.priceMonthly}
        words={{
          bill: W.bill,
          owner: W.owner,
          from: W.from,
          delivery: W.delivery,
          own: W.own,
          rate: W.rate,
          month: W.month,
          orders: W.orders,
          average: W.average,
          commission: W.commission,
          flat: W.flat,
          whole: W.whole,
          small: W.small(starterPrices().monthly),
          oneInFive: W.oneInFive,
        }}
        lines={{
          you: W.you('{amount}'),
          app: W.app('{amount}'),
          gone: W.gone('{amount}'),
          keep: W.keep('{amount}'),
        }}
      />
      <div className="mt-11 grid gap-x-11 gap-y-6 md:grid-cols-3 lg:mt-16">
        {W.talk.map(({ title, line }) => (
          <div key={title}>
            <h3 className="mb-2 land-head land-size-2">{title}</h3>
            <p>{line}</p>
          </div>
        ))}
      </div>
      <p className="mt-5.5 text-sm font-semibold">{W.source}</p>
    </Section>
  );
}
