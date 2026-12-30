import type * as React from 'react';
import { CoinsIcon, StampIcon } from 'lucide-react';
import { pointsWords } from '@smartapp/core';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';

export type LoyaltyKind = 'stamps' | 'points';

const W = pointsWords.pick;

function Label({
  icon,
  tone,
  title,
  hint,
}: {
  icon: React.ReactNode;
  tone: string;
  title: string;
  hint: string;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5',
          tone,
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-base font-bold">{title}</span>
        <span className="text-xs font-normal text-muted-foreground">{hint}</span>
      </span>
    </>
  );
}

/** Stamps or points (T240): one choice for the whole shop, so customers never have two cards. */
export function LoyaltyPicker({
  value,
  onChange,
}: {
  value: LoyaltyKind;
  onChange: (kind: LoyaltyKind) => void;
}) {
  return (
    <ChoiceChips<LoyaltyKind>
      label={W.label}
      value={value}
      onChange={onChange}
      className="mb-3 grid grid-cols-2 items-stretch md:mb-4 md:max-w-3xl"
      itemClassName="h-auto min-h-18 justify-start gap-3 rounded-2xl p-3 text-left whitespace-normal"
      choices={[
        {
          value: 'stamps',
          label: (
            <Label
              icon={<StampIcon />}
              tone="bg-member-soft text-member-text"
              title={W.stamps}
              hint={W.stampsHint}
            />
          ),
        },
        {
          value: 'points',
          label: (
            <Label
              icon={<CoinsIcon />}
              tone="bg-highlight/20 text-warning-text"
              title={W.points}
              hint={W.pointsHint}
            />
          ),
        },
      ]}
    />
  );
}
