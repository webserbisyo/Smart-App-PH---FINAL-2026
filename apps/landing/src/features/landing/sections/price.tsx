import { landingWords, type StarterPrices } from '@smartapp/core/plan-words.js';
import { links } from '../links';
import { PriceSwitch } from '../parts/price-switch';
import { Section, Sub, Title } from '../parts/section';
import { StartLink } from '../parts/start-link';

const W = landingWords.price;

/** The one plan, as a receipt. */
export function Price({ prices }: { prices: StarterPrices }) {
  const rows = [
    ...W.items.map((name) => ({ name, amount: W.included })),
    { name: W.commission, amount: W.noCommission },
  ];
  return (
    <Section
      id="price"
      tone="land-fill-blue text-land-white"
      flip
      className="grid land-cols-price items-center gap-x-20 gap-y-7"
    >
      <div>
        <Title>{W.title}</Title>
        <Sub>{W.line(prices.perDay)}</Sub>
      </div>
      <PriceSwitch
        label={W.length}
        lengths={[
          {
            id: 'one',
            tab: W.one,
            total: W.totalOne,
            amount: prices.monthly,
            line: W.afterTrial(prices.trialDays),
          },
          {
            id: 'six',
            tab: W.six,
            total: W.totalSix,
            amount: prices.six,
            line: W.sixLine(prices.freeMonths, prices.sixPerMonth),
          },
        ]}
        start={
          <StartLink href={links.start} className="mt-3.5 w-full">
            {landingWords.start(prices.trialDays)}
          </StartLink>
        }
      >
        <ul>
          {rows.map(({ name, amount }) => (
            <li
              key={name}
              className="flex justify-between gap-3 border-b-2 border-dashed border-land-ink/25 py-1.75"
            >
              {name}
              <span>{amount}</span>
            </li>
          ))}
        </ul>
      </PriceSwitch>
    </Section>
  );
}
