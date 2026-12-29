import { CheckIcon, SmartphoneIcon, StampIcon } from 'lucide-react';
import {
  askWords,
  formatPeso,
  formatPhPhone,
  giveBackWords,
  giveLaterWords,
  isTransfer,
  type BoardOrder,
  type ReturnedItem,
  type StaffFaceData,
} from '@smartapp/core';
import { AsyncButton, type AsyncStatus } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import { ItemPic } from '../item-pic.js';
import { customerTitle } from '../orders/customer-avatar.js';
import { StaffFace } from '../team/staff-face.js';
import { firstName } from './ask-card.js';
import { allByCash, itemsText, type BackPart } from './money-look.js';

const W = giveBackWords;

export interface GiveStepProps {
  order: BoardOrder;
  amount: number;
  // One for each way the money came in.
  parts: readonly BackPart[];
  // The customer's number on the order, for money that goes by GCash or Maya.
  phone: string | null;
  items: readonly ReturnedItem[];
  why: string;
  // Who said yes, when somebody had to.
  yes: StaffFaceData | null;
  // The stamp this order earned goes back too.
  stamp: boolean;
  // Whose name it is saved under; null for an owner whose login has none.
  me: string | null;
  status: AsyncStatus;
  disabled: boolean;
  onGive: () => void;
}

/**
 * The money goes out now (T230): how much, to whom and which way, as big as it matters. One tap says it is done,
 * and that tap is what the shop's records keep.
 */
export function GiveStep({
  order,
  amount,
  parts,
  phone,
  items,
  why,
  yes,
  stamp,
  me,
  status,
  disabled,
  onGive,
}: GiveStepProps) {
  const to = customerTitle(order);
  const only = parts.length === 1 ? parts[0] : undefined;
  const cash = allByCash(parts);
  const title = cash ? W.giveCash(to) : only ? W.sendBy(only.method, to) : W.giveBoth(to);
  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      {yes ? (
        <p
          role="status"
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 flex items-center gap-2 rounded-full bg-success-soft py-1.5 pr-3 pl-1.5 text-sm font-bold text-success-text"
        >
          <StaffFace person={yes} size="sm" badge={false} />
          {askWords.saidYes(firstName(yes))}
          <DrawnCheckIcon className="size-5" />
        </p>
      ) : null}
      <div>
        <p className="text-base font-bold text-muted-foreground">{title}</p>
        <p className="text-6xl leading-tight font-extrabold tabular-nums">{formatPeso(amount)}</p>
      </div>
      {cash || only ? null : (
        <ul className="flex flex-wrap justify-center gap-2">
          {parts.map((p) => (
            <li
              key={p.method}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold tabular-nums"
            >
              <PayMethodIcon method={p.method} />
              {W.part(p.method, formatPeso(p.amount))}
            </li>
          ))}
        </ul>
      )}
      {phone && !cash ? (
        <div className="flex w-full items-center gap-2 rounded-xl bg-muted/60 py-1.5 pr-1.5 pl-3 text-left">
          <SmartphoneIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold tabular-nums">{formatPhPhone(phone)}</span>
            <span className="text-xs text-muted-foreground">{giveLaterWords.sameNumber}</span>
          </span>
          <CopyButton
            value={formatPhPhone(phone)}
            label={giveLaterWords.copy}
            className="h-11 md:h-9"
          />
        </div>
      ) : null}
      {items.length > 0 ? (
        <ul className="flex justify-center -space-x-3">
          {items.slice(0, 5).map((item, i) => (
            <li key={i}>
              <ItemPic
                name={item.name}
                photo={item.photo}
                width={128}
                className="size-16 ring-4 ring-popover"
              />
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm wrap-anywhere text-muted-foreground">
        {[itemsText(items), why].filter(Boolean).join(' · ')}
      </p>
      {stamp ? (
        <p className="flex items-center gap-2 rounded-full bg-member-soft px-3.5 py-1.5 text-sm font-semibold text-member-text">
          <StampIcon aria-hidden="true" className="size-4 shrink-0" />
          {W.stampToo}
        </p>
      ) : null}
      <AsyncButton
        status={status}
        busyLabel={W.saving}
        doneLabel={W.done(formatPeso(amount))}
        disabled={disabled}
        className="h-14 w-full gap-2 text-base font-bold"
        onClick={onGive}
      >
        <CheckIcon aria-hidden="true" />
        {cash ? W.gaveCash : parts.every((p) => isTransfer(p.method)) ? W.sent : W.gaveBoth}
      </AsyncButton>
      <p className="text-xs text-muted-foreground">{W.saved(me)}</p>
    </div>
  );
}
