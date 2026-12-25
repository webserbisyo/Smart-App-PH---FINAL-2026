import type { ReactNode } from 'react';
import { landingWords, starterPrices } from '@smartapp/core/plan-words.js';
import { cn } from '@smartapp/ui/lib/utils';
import { CLIPS } from '../media';
import { CheckList } from '../parts/check-list';
import { Clip } from '../parts/clip';
import { OrderBuilder } from '../parts/order-builder';
import { Picture } from '../parts/picture';
import { Screen } from '../parts/screen';
import { Section, Sub, Title } from '../parts/section';
import { burger } from '../sample';

const W = landingWords.all;
const S = landingWords.screens;
const clip = landingWords.clip;

function Block({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        '-mx-2 grid items-center gap-x-14 gap-y-7 px-5 py-8 md:mx-0 md:p-9 lg:p-13.5',
        tone,
      )}
    >
      {children}
    </div>
  );
}

/** A block's number, name and line, then its own list. */
function BlockWords({
  n,
  title,
  line,
  onBlue = false,
  children,
}: {
  n: number;
  title: string;
  line: string;
  onBlue?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 content-center justify-items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-12.5 -land-tilt-6 place-items-center rounded-full land-head text-2xl leading-none',
          onBlue ? 'bg-land-yellow text-land-ink' : 'bg-land-ink text-land-white',
        )}
      >
        {n}
      </span>
      <h3 className="land-title land-size-5">{title}</h3>
      <p className="text-lg/relaxed font-semibold">{line}</p>
      {children}
    </div>
  );
}

function OwnApp() {
  const rows = [
    {
      ...W.app.logo,
      picture: (
        <Picture
          file="app_ks"
          alt=""
          width={96}
          height={96}
          className="size-15.5 -land-tilt-5 rounded-2xl shadow-lg"
        />
      ),
    },
    {
      ...W.app.colors,
      picture: [
        'bg-land-shop-kanto -land-tilt-9',
        'bg-land-yellow',
        'bg-land-frame land-tilt-9',
      ].map((look) => (
        <i
          key={look}
          className={cn('-mr-2.75 h-13 w-8.5 border-3 border-land-white shadow-md last:mr-0', look)}
        />
      )),
    },
    {
      title: W.app.link.title,
      line: (
        <span className="mt-1 inline-block bg-land-white px-2 pt-1 pb-1.5 text-sm font-bold wrap-anywhere sm:px-3 sm:text-base lg:text-lg">
          <b className="font-extrabold text-land-red-deep">{W.app.link.shop}</b>
          {W.app.link.domain}
        </span>
      ),
      picture: (
        <span className="w-full -land-tilt-3 bg-land-ink py-3.75 text-center land-head text-xl leading-none text-land-white">
          {W.app.link.www}
        </span>
      ),
    },
  ];
  return (
    <ul className="mt-2 mb-1 w-full border-b-3 border-land-ink">
      {rows.map(({ title, line, picture }) => (
        <li
          key={title}
          className="grid land-cols-icon items-center gap-4.5 border-t-3 border-land-ink py-3.25"
        >
          <span aria-hidden="true" className="flex items-center justify-center">
            {picture}
          </span>
          <span>
            <b className="block land-head land-size-2">{title}</b>
            <span className="font-semibold">{line}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function MenuStep({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <li>
      {children}
      <h4 className="mt-4.5 mb-1.5 land-head land-size-2">{title}</h4>
      <p className="font-semibold">{line}</p>
    </li>
  );
}

/** Everything in the one price: five blocks, then a short list. */
export function All() {
  const plus = [
    {
      ...W.delivery,
      tone: 'bg-land-yellow',
      screen: <Screen file="L_deliv_ks" alt={S.delivery} frame="land-laptop" />,
    },
    {
      ...W.later,
      tone: 'bg-land-pink',
      screen: <Screen file="L_cal_ks" alt={S.calendar} frame="land-laptop" />,
    },
    {
      ...W.suki,
      tone: 'bg-land-sky',
      screen: <Clip clip={CLIPS.insights} label={S.insights} words={clip} frame="land-laptop" />,
    },
  ];
  return (
    <Section id="all" tone="land-fill-cream" flip>
      <Title strip={starterPrices().monthly} number>
        {W.title}
      </Title>
      <Sub>{W.line}</Sub>
      <div className="mt-9 grid grid-cols-1 gap-6">
        <Block tone="grid-cols-1 bg-land-blue text-land-white">
          <BlockWords n={1} title={W.pos.title} line={W.pos.line} onBlue>
            <CheckList points={W.pos.points} check="yellow" className="mt-3.5" />
          </BlockWords>
          <div className="relative md:pb-14">
            <Clip
              clip={CLIPS.dashboard}
              label={S.dashboard}
              words={clip}
              frame="land-monitor"
              corner="left"
              className="md:w-39/50"
            />
            <Clip
              clip={CLIPS.counter}
              label={S.counter}
              words={clip}
              frame="land-tablet"
              className="mx-auto -mt-4 w-18/25 md:absolute md:right-0 md:bottom-0 md:mt-0 md:w-31/100"
            />
          </div>
        </Block>

        <Block tone="bg-land-yellow land-cols-60">
          <div className="land-table">
            <figure className="relative w-2/3 -land-tilt-1.5 border-8 border-land-paper shadow-xl">
              <Picture
                file="poster_kanto"
                alt={S.poster}
                width={1400}
                height={933}
                sizes="(min-width: 768px) 420px, 60vw"
                className="w-full"
              />
            </figure>
            <div className="land-bag">
              <Picture
                file="qr_stick"
                alt={S.sticker}
                width={355}
                height={430}
                className="mt-3 h-auto w-7/10 -land-tilt-3 shadow-md"
              />
            </div>
            <Picture
              file="c-hero_burger"
              alt=""
              width={360}
              height={345}
              className="absolute bottom-0 left-11/25 h-auto w-11/50"
            />
          </div>
          <BlockWords n={2} title={W.qr.title} line={W.qr.line}>
            <CheckList points={W.qr.points} layout="column" className="mt-2" />
          </BlockWords>
        </Block>

        <Block tone="bg-land-pink land-cols-35">
          <Clip
            clip={CLIPS.icon}
            label={S.icon}
            words={clip}
            frame="land-phone"
            className="order-1 mx-auto max-w-67.5 md:order-none"
          />
          <BlockWords n={3} title={W.app.title} line={W.app.line}>
            <OwnApp />
            <p className="font-semibold">{W.app.home}</p>
          </BlockWords>
        </Block>

        <Block tone="grid-cols-1 bg-land-peach">
          <BlockWords n={4} title={W.menu.title} line={W.menu.line} />
          <ol className="grid grid-cols-1 items-start gap-9.5 md:grid-cols-3 md:gap-6 lg:gap-11">
            <MenuStep {...W.menu.add}>
              <Clip
                clip={CLIPS.add}
                label={S.add}
                words={clip}
                frame="land-tablet"
                className="mx-auto max-w-82.5"
              />
            </MenuStep>
            <MenuStep {...W.menu.sizes}>
              <Clip
                clip={CLIPS.sizes}
                label={S.sizes}
                words={clip}
                frame="land-tablet"
                className="mx-auto max-w-82.5"
              />
            </MenuStep>
            <MenuStep {...W.menu.try}>
              <OrderBuilder
                item={burger.name}
                price={burger.price}
                sizeName={burger.sizeName}
                sizes={burger.sizes}
                extras={burger.extras}
                words={{
                  extras: W.menu.extras,
                  total: W.menu.total,
                  more: W.menu.more('{amount}'),
                }}
              />
            </MenuStep>
          </ol>
        </Block>

        <Block tone="bg-land-mint land-cols-60">
          <BlockWords n={5} title={W.stock.title} line={W.stock.line}>
            <ul className="mt-2 grid gap-4 text-lg/relaxed font-semibold">
              {W.stock.points.map(({ title, line }) => (
                <li key={title} className="border-l-7 border-land-ink pl-4.5">
                  <b className="block land-head land-size-1">{title}</b>
                  {line}
                </li>
              ))}
            </ul>
          </BlockWords>
          <Clip
            clip={CLIPS.soldToday}
            label={S.soldToday}
            words={clip}
            frame="land-tablet"
            className="mx-auto max-w-82.5 md:max-w-92.5"
          />
        </Block>
      </div>

      <h3 className="mt-10 land-hand land-size-4 lg:mt-15">{W.plus}</h3>
      <ul className="mt-4.5 grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3 md:gap-x-5 lg:gap-x-8">
        {plus.map(({ title, line, tone, screen }) => (
          <li key={title} className="grid content-start gap-3.5">
            <div
              className={cn(
                'grid items-center px-3.5 py-5.5 md:min-h-55 md:px-3 lg:min-h-80',
                tone,
              )}
            >
              {screen}
            </div>
            <div>
              <h4 className="mb-1.25 land-head land-size-1">{title}</h4>
              <p>{line}</p>
            </div>
          </li>
        ))}
      </ul>
      <CheckList
        points={W.more.map((title) => ({ title }))}
        layout="small"
        className="mt-8.5 border-t-3 border-land-ink pt-6"
      />
    </Section>
  );
}
