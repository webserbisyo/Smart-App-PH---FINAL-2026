'use client';

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { formatPeso } from '@smartapp/core/rules/money.js';
import { commissionMonth } from '@smartapp/core/rules/commission.js';
import { cssVars, setCssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from '@smartapp/ui/lib/utils';
import { billCut } from '../bill-cut';
import { useCalm, watchStage } from '../stage';
import { Picture } from './picture';

const peso = (pesos: number) => formatPeso(pesos * 100);
const RATE = { min: 10, max: 35, start: 30 };
const ORDERS = { min: 1, max: 60, start: 10 };
const AVERAGE = { min: 50, max: 1000, step: 10, start: 200 };
// Bea's face for each answer; each picture has its own height.
const FACES = {
  whole: { file: 'bea_laugh', height: 514 },
  worried: { file: 'bea_worried', height: 506 },
  shocked: { file: 'bea_shocked', height: 492 },
} as const;

export interface CommissionWords {
  bill: string;
  owner: string;
  from: string;
  delivery: string;
  own: string;
  rate: string;
  month: string;
  orders: string;
  average: string;
  commission: string;
  flat: string;
  whole: string;
  small: string;
  oneInFive: string;
}

/** Sentences with an amount in them, with `{amount}` where it goes: functions can't travel from the server. */
export interface CommissionLines {
  you: string;
  app: string;
  gone: string;
  keep: string;
}

const fill = (line: string, amount: string) => line.replace('{amount}', amount);

function Slider({
  label,
  shown,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  shown: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  const id = useId();
  return (
    <div className="mb-5">
      <div className="flex items-end justify-between gap-3 font-bold">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="land-head land-size-1 leading-none">
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="land-range"
      />
    </div>
  );
}

/** Pull the ₱100 bill apart, then see one month of it (T214). The rate slider moves both. */
export function Commission({
  words,
  lines,
  fee,
  children,
}: {
  words: CommissionWords;
  lines: CommissionLines;
  /** Our flat fee for a month, in centavos. */
  fee: number;
  children?: ReactNode;
}) {
  const bill = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; far: number } | null>(null);
  const [rate, setRate] = useState(RATE.start);
  const [orders, setOrders] = useState(ORDERS.start);
  const [average, setAverage] = useState(AVERAGE.start);
  const [cut, setCut] = useState(false);
  const calm = useCalm();

  // It tears by itself once, a moment after the bill comes into view.
  useEffect(() => {
    const element = bill.current;
    if (!element) return undefined;
    let timer = 0;
    const stop = watchStage(element, 0.6, (on) => {
      window.clearTimeout(timer);
      if (!on) return;
      timer = window.setTimeout(
        () => {
          setCut(true);
          stop();
        },
        calm ? 0 : 900,
      );
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [calm]);

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, far: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const x = event.clientX - drag.current.x;
    const y = event.clientY - drag.current.y;
    drag.current.far = Math.hypot(x, y);
    if (cut || drag.current.far <= 5) return;
    event.currentTarget.toggleAttribute('data-drag', true);
    setCssVars(event.currentTarget, {
      '--pull': `translate(${Math.max(0, x)}px, ${y * 0.6}px) rotate(${Math.min(12, drag.current.far / 8)}deg)`,
    });
  };
  const onEnd = (event: PointerEvent<HTMLDivElement>) => {
    const far = drag.current?.far;
    drag.current = null;
    if (far === undefined) return;
    event.currentTarget.toggleAttribute('data-drag', false);
    setCssVars(event.currentTarget, { '--pull': 'none' });
    if (event.type !== 'pointerup') return;
    if (far < 6) setCut(!cut);
    else if (far > 24) setCut(true);
  };

  const month = commissionMonth({ ordersPerDay: orders, averageOrder: average * 100, rate, fee });
  const longest = Math.max(month.commission, fee);
  const face = cut ? (rate > 24 ? FACES.shocked : FACES.worried) : FACES.whole;
  const rateSlider = (
    <Slider
      label={words.rate}
      shown={`${rate}%`}
      value={rate}
      onChange={setRate}
      min={RATE.min}
      max={RATE.max}
    />
  );
  return (
    <>
      <div className="mt-7 grid land-cols-60 items-center gap-x-15 gap-y-6">
        <div
          ref={bill}
          data-cut={cut || undefined}
          style={cssVars(billCut(rate))}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          className="land-bill mr-6 md:mr-14"
        >
          <div data-half="you">
            <i />
            <Picture file="billfull" alt={words.bill} width={1300} height={589} />
          </div>
          <div data-half="app">
            <i />
            <Picture file="billfull" alt="" width={1300} height={589} />
          </div>
          <span data-tape="1" />
          <span data-tape="2" />
          <span data-share="you" className="land-head">
            {fill(lines.you, peso(cut ? 100 - rate : 100))}
          </span>
          <span data-share="app" aria-hidden={!cut} className="land-head">
            {fill(lines.app, peso(rate))}
          </span>
        </div>
        <div>
          <div className="flex items-center gap-3.5">
            <Picture
              file={face.file}
              alt={words.owner}
              width={420}
              height={face.height}
              className="h-auto w-24 flex-none"
            />
            <p
              aria-live="polite"
              className="grid min-h-19 flex-1 items-center rounded-2xl rounded-bl-sm bg-land-white px-4 py-3 leading-snug font-bold"
            >
              {cut ? fill(lines.gone, peso(rate)) : words.whole}
            </p>
          </div>
          <div role="group" aria-label={words.from} className="mt-5.5 land-switch w-max">
            <button type="button" aria-pressed={cut} onClick={() => setCut(true)}>
              {words.delivery}
            </button>
            <button type="button" aria-pressed={!cut} onClick={() => setCut(false)}>
              {words.own}
            </button>
          </div>
          <div className="mt-5">{rateSlider}</div>
        </div>
      </div>

      <div className="mt-10 grid land-cols-40 items-center gap-x-10 gap-y-5.5 border-2 border-land-ink bg-land-white p-5 land-shadow md:mt-14 md:p-9">
        <div>
          <h3 className="mb-4 land-head land-size-3 uppercase">{words.month}</h3>
          <Slider
            label={words.orders}
            shown={String(orders)}
            value={orders}
            onChange={setOrders}
            min={ORDERS.min}
            max={ORDERS.max}
          />
          <Slider
            label={words.average}
            shown={peso(average)}
            value={average}
            onChange={setAverage}
            min={AVERAGE.min}
            max={AVERAGE.max}
            step={AVERAGE.step}
          />
          {rateSlider}
        </div>
        <div className="grid gap-5 border-t-2 border-dashed border-land-ink pt-5.5 md:border-t-0 md:border-l-2 md:pt-0 md:pl-10">
          {[
            { label: words.commission, amount: month.commission, look: 'lose' },
            { label: words.flat, amount: fee, look: 'flat' },
          ].map(({ label, amount, look }) => (
            <div key={look}>
              <p className="font-bold">{label}</p>
              <b
                className={cn(
                  'my-1 block land-head land-size-6 leading-none',
                  look === 'lose' ? 'text-land-red-deep' : 'text-land-blue',
                )}
              >
                {formatPeso(amount)}
              </b>
              <i className="land-bar" style={cssVars({ '--part': amount / longest })}>
                <u className={look === 'lose' ? 'bg-land-red' : 'bg-land-blue'} />
              </i>
            </div>
          ))}
          <p aria-live="polite" className="bg-land-yellow px-4 py-3 text-lg leading-snug font-bold">
            {month.keep > 0
              ? `${fill(lines.keep, formatPeso(month.keep))}${month.oneInFivePays ? ` ${words.oneInFive}` : ''}`
              : words.small}
          </p>
        </div>
      </div>
      {children}
    </>
  );
}
