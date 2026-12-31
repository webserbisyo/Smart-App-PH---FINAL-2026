'use client';

import { useState } from 'react';
import { GiftIcon, ShoppingBagIcon, StampIcon, SunIcon } from 'lucide-react';
import {
  artPath,
  formatPeso,
  formatManila,
  memberQrUrl,
  pointsShopWords,
  words,
  type LedgerEntry,
  type MemberAccount,
  type StampRule,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { dashboardOrigin } from '@/env';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from '@smartapp/ui/components/reui/timeline';
import { EmptyState } from '@smartapp/ui/compositions/empty-state';
import { ledgerLine } from '../rewards-rules';

const W = words.rewards;
const PAGE = 20;

// Dot colours by kind: stamps in, pending, used, taken back.
const DOT: Record<MemberAccount['history'][number]['kind'], string> = {
  welcome: 'bg-member',
  pending: 'bg-warning',
  earned: 'bg-success',
  used: 'bg-highlight',
  claimed: 'bg-highlight',
  returned: 'bg-success',
  reversed: 'bg-destructive',
  given: 'bg-success',
  removed: 'bg-destructive',
  undone: 'bg-muted-foreground',
  converted: 'bg-muted-foreground',
};

/** Points have their own words for the two lines that name them (T240). */
function historyLine(entry: LedgerEntry): string {
  const H = pointsShopWords.history;
  if (entry.kind === 'converted') return entry.unit === 'point' ? H.toPoints : H.toStamps;
  return entry.kind === 'welcome' && entry.unit === 'point' ? H.welcome : ledgerLine(entry);
}

/** Every stamp change, newest first (c-timeline-7 look), 20 at a time. */
export function StampHistory({ history }: { history: MemberAccount['history'] }) {
  const [shown, setShown] = useState(PAGE);
  if (history.length === 0) {
    return (
      <EmptyState
        variant="plain"
        art={artPath('gift')}
        title={W.historyEmpty}
        description={W.historyEmptyBody}
      />
    );
  }
  return (
    <section
      aria-label={W.historyTitle}
      className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-foreground/8 sm:p-5"
    >
      <Timeline defaultValue={0} className="gap-4">
        {history.slice(0, shown).map((entry, index) => (
          <TimelineItem
            key={`${entry.at}-${index}`}
            step={index + 1}
            className="group-orientation-vertical/timeline:not-last:pb-0"
          >
            <TimelineHeader className="flex items-center gap-2.5">
              <TimelineSeparator />
              <TimelineIndicator className={`size-2.5 border-none ${DOT[entry.kind]}`} />
              <TimelineDate className="mb-0 text-xs font-semibold text-muted-foreground">
                {formatManila(entry.at, 'datetime')}
              </TimelineDate>
            </TimelineHeader>
            <TimelineContent className="flex items-baseline justify-between gap-3 text-sm font-medium text-foreground">
              <span>{historyLine(entry)}</span>
              <span
                className={`flex shrink-0 items-center gap-1 self-center font-semibold tabular ${entry.delta < 0 ? 'text-destructive-text' : 'text-success-text'}`}
              >
                {W.delta(entry.delta)}
                {entry.unit !== 'point' && entry.delta > 0 ? (
                  <StampIcon aria-hidden="true" className="size-4" />
                ) : null}
              </span>
            </TimelineContent>
          </TimelineItem>
        ))}
      </Timeline>
      {history.length > shown ? (
        <Button
          variant="outline"
          onClick={() => setShown((n) => n + PAGE)}
          className="h-11 self-center rounded-full px-6"
        >
          {W.showMore}
        </Button>
      ) : null}
    </section>
  );
}

/** How the card works in three steps (T259), where the second progress bar used to be. */
export function HowItWorks({ rule }: { rule: StampRule }) {
  const cap = rule.maxEarned !== null && rule.period ? W.cap(rule.maxEarned, rule.period) : null;
  const steps = [
    {
      Icon: ShoppingBagIcon,
      text: W.how.order(rule.minOrderTotal > 0 ? formatPeso(rule.minOrderTotal) : null),
      hint: null,
    },
    { Icon: StampIcon, text: W.how.earn, hint: cap },
    { Icon: GiftIcon, text: W.how.prize(rule.stampsNeeded), hint: null },
  ];
  return (
    <section
      aria-labelledby="rewards-how-title"
      className="flex flex-col gap-3 rounded-3xl bg-member-soft p-4 text-member-soft-foreground"
    >
      <h2 id="rewards-how-title" className="font-semibold">
        {W.how.title}
      </h2>
      <ol className="grid grid-cols-3 gap-2">
        {steps.map(({ Icon, text, hint }) => (
          <li key={text} className="flex flex-col items-center gap-2 text-center text-sm">
            <span className="flex size-11 items-center justify-center rounded-full bg-member text-member-foreground">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <span className="flex flex-col">
              <span className="font-medium text-balance">{text}</span>
              {hint ? <span className="text-xs">{hint}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The member code for walk-in stamps at the counter (c-card-1 look + DiceUI QR code). */
export function MemberQr({ account }: { account: MemberAccount }) {
  return (
    <section
      aria-labelledby="rewards-qr-title"
      className="flex flex-col items-center gap-4 rounded-3xl bg-card p-5 text-center shadow-xs ring-1 ring-foreground/8 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="rewards-qr-title" className="text-lg font-bold">
          {W.qrTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{W.qrHint}</p>
      </div>
      {/* Black on white on every shop, so any scanner reads it. */}
      <figure className="flex flex-col items-center gap-3 rounded-2xl bg-paper p-4 text-paper-foreground ring-1 ring-foreground/8">
        <QRCode value={memberQrUrl(account.memberCode, dashboardOrigin)} size={200}>
          <QRCodeSvg role="img" aria-label={W.qrLabel(account.memberCode)} />
        </QRCode>
        <figcaption className="font-mono text-2xl font-bold tracking-widest">
          {account.memberCode}
        </figcaption>
      </figure>
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold">{account.name}</span>
        <span className="text-sm text-muted-foreground">
          {W.since(formatManila(account.joinedAt, 'date'))}
        </span>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <SunIcon aria-hidden="true" className="size-4" />
        {W.brightness}
      </p>
    </section>
  );
}
