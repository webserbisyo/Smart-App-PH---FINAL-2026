import * as React from 'react';
import { GiftIcon, InfoIcon, PlusIcon, TicketPercentIcon, Trash2Icon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  membersWords,
  nextPrize,
  POINT_PRIZES_MAX,
  pointsWords,
  type OwnerItem,
  type ShopLook,
  type StampCardSettings,
} from '@smartapp/core';
import { errorCodeOf, useMembersOverview, useSavePoints } from '@smartapp/data';
import { ActionBar, ActionBarSelection } from '@smartapp/ui/components/action-bar';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { FieldLabel } from '@smartapp/ui/components/field';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { Slider } from '@smartapp/ui/components/slider';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PointsCard } from '@smartapp/ui/compositions/points-card';
import { ItemPicker } from '@/app/catalog/item-picker';
import { ChoiceChips } from '@/app/choice-chips';
import { PrizePic } from '@/app/members/prize-pic';
import { Notice } from '@/app/notice';
import { PesoInput } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import { ShopLookTheme } from '@/app/shop-look';
import { useDockClearance } from '@/app/use-dock-clearance';
import { StepCard } from './card-parts.js';
import {
  EVERY_PICKS,
  fairPoints,
  itemPrize,
  offPrize,
  POINT_STEP,
  samePoints,
  shareOf,
  sorted,
  spendFor,
  stampWorth,
  startingState,
  stateOf,
  toDraft,
  worthOf,
  type DraftPrize,
  type PointsState,
} from './points-draft.js';

const W = pointsWords;
const C = membersWords.card;
const OTHER = 'other';
const POINTS_MAX = 5000;
// More than this share is a lot to give back.
const GENEROUS = 20;
// Centavos.
const OFF_PICKS = [5_000, 10_000, 15_000, 20_000] as const;

export interface PointsEditorProps {
  card: StampCardSettings;
  // Every item, for the prizes' photos and prices.
  items: readonly OwnerItem[];
  look: ShopLook | undefined;
  online: boolean;
  // A shop that went back to Starter keeps its points and can't change them.
  locked: boolean;
  // Changing over: back to the stamp card without saving.
  onCancel: () => void;
}

/**
 * Points in place of stamps (T240): how they earn, up to six prizes, and the card customers see with a slider to try
 * it. While the shop still gives stamps, a third step says what a stamp becomes and the bar changes the shop over.
 */
export function PointsEditor({ card, items, look, online, locked, onCancel }: PointsEditorProps) {
  const [saved] = React.useState<PointsState>(() =>
    card.points ? stateOf(card.points) : startingState(items),
  );
  const [state, setState] = React.useState(saved);
  const [typedWorth, setTypedWorth] = React.useState<number | null>(null);
  const [round, setRound] = React.useState(0);
  const [asking, setAsking] = React.useState(false);
  const save = useSavePoints();
  const action = useAsyncAction();
  const dockClearance = useDockClearance();
  const members = useMembersOverview().data?.members ?? 0;

  const changing = !card.points;
  const { pesosPerPoint, prizes } = state;
  const perStamp = card.points?.perStamp ?? typedWorth ?? stampWorth(card, items, state);
  const dirty = JSON.stringify(state) !== JSON.stringify(saved);
  const same = samePoints(prizes);
  const valid = prizes.length > 0 && same === null;
  const setPrizes = (change: (now: DraftPrize[]) => DraftPrize[]) =>
    setState((s) => ({ ...s, prizes: change(s.prizes) }));

  const onSave = async () => {
    try {
      await action.run(() => save.mutateAsync(toDraft(state, perStamp)));
      notify({ title: changing ? W.change.done : W.saved, tone: 'success' });
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-5 xl:grid-cols-3">
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:order-last lg:col-span-2 xl:col-span-1">
        <TryIt state={state} look={look} dim={card.status === 'off'} />
      </aside>
      <fieldset
        key={round}
        disabled={locked}
        className="flex min-w-0 flex-col gap-4 lg:col-span-3 xl:col-span-2"
      >
        <EarnStep
          value={pesosPerPoint}
          onChange={(next) => setState((s) => ({ ...s, pesosPerPoint: next }))}
          welcome={card.rule.welcomeStamps * perStamp}
        />
        <PrizesStep state={state} items={items} same={same} onChange={setPrizes} />
        {changing ? (
          <WorthStep
            value={perStamp}
            stamps={card.rule.stampsNeeded}
            first={sorted(prizes)[0]}
            onChange={setTypedWorth}
          />
        ) : null}
      </fieldset>

      <ActionBar
        open={!locked && (changing || dirty)}
        onOpenChange={() => undefined}
        side="bottom"
        sideOffset={dockClearance}
        className="w-11/12 max-w-xl items-center gap-2 border-border/80 bg-card px-3 py-2 text-card-foreground shadow-xl"
      >
        <ActionBarSelection className="border-0 px-0 font-semibold whitespace-nowrap max-sm:hidden">
          {changing ? W.change.bar : C.unsaved}
        </ActionBarSelection>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            className="h-11 md:h-9"
            onClick={() => {
              if (changing) return onCancel();
              setState(saved);
              setRound((n) => n + 1);
            }}
          >
            {changing ? W.back.cancel : C.discard}
          </Button>
          <AsyncButton
            status={action.status}
            busyLabel={C.saving}
            doneLabel={C.saved}
            disabled={!valid || !online}
            className="h-11 font-semibold md:h-9"
            onClick={() => (changing ? setAsking(true) : void onSave())}
          >
            {changing ? W.change.start : C.save}
          </AsyncButton>
        </div>
      </ActionBar>

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.change.ask}</AlertDialogTitle>
            <AlertDialogDescription>{W.change.askBody(members, perStamp)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{W.back.cancel}</AlertDialogCancel>
            <Button
              className="h-11 md:h-9"
              onClick={() => {
                setAsking(false);
                void onSave();
              }}
            >
              {W.change.start}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Step 1: how many pesos make a point. */
function EarnStep({
  value,
  welcome,
  onChange,
}: {
  value: number;
  // The points a new member starts with, from the stamp card's welcome stamp.
  welcome: number;
  onChange: (next: number) => void;
}) {
  const isPick = EVERY_PICKS.some((pick) => pick === value);
  const [other, setOther] = React.useState(!isPick);
  const typing = other || !isPick;
  return (
    <StepCard step={1} title={W.earn.title} help={W.earn.help}>
      <ChoiceChips
        label={W.earn.picks}
        value={typing ? OTHER : String(value)}
        onChange={(next) => {
          setOther(next === OTHER);
          if (next !== OTHER) onChange(Number(next));
        }}
        className="grid grid-cols-4"
        itemClassName="h-16 min-w-0 flex-col justify-center gap-0 px-1 text-base font-extrabold"
        choices={[
          ...EVERY_PICKS.map((pick) => ({
            value: String(pick),
            label: (
              <>
                {formatPeso(pick * 100)}
                <span className="text-xs font-semibold text-muted-foreground">{W.earn.one}</span>
              </>
            ),
          })),
          { value: OTHER, label: W.earn.other, className: 'border-dashed text-sm' },
        ]}
      />
      {typing ? (
        <div className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
          <FieldLabel htmlFor="points-every">{W.earn.otherLabel}</FieldLabel>
          <NumberField
            id="points-every"
            value={value}
            min={1}
            max={1000}
            onValueChange={(next) => {
              if (next !== null && Number.isInteger(next)) onChange(next);
            }}
            className="w-44"
          >
            <NumberFieldGroup className="h-11">
              <NumberFieldDecrement />
              <NumberFieldInput className="text-base font-extrabold" />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberField>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {W.earn.fine}
        {welcome > 0 ? ` ${W.welcome(welcome)}` : null}
      </p>
    </StepCard>
  );
}

/** Step 2: the ladder of prizes, each with what it costs the shop. */
function PrizesStep({
  state,
  items,
  same,
  onChange,
}: {
  state: PointsState;
  items: readonly OwnerItem[];
  same: number | null;
  onChange: (change: (now: DraftPrize[]) => DraftPrize[]) => void;
}) {
  const [adding, setAdding] = React.useState(false);
  const { prizes, pesosPerPoint } = state;
  const setPoints = (key: string, points: number) =>
    onChange((now) => now.map((p) => (p.key === key ? { ...p, points } : p)));
  const add = (prize: DraftPrize) => {
    setAdding(false);
    onChange((now) => sorted([...now, prize]));
  };
  const costs = prizes.map((prize) => {
    const worth = worthOf(prize, items);
    return worth === null ? null : shareOf(worth, prize.points, pesosPerPoint);
  });
  const most = Math.max(0, ...costs.map((c) => c ?? 0));
  return (
    <StepCard step={2} title={W.prizes.title} help={W.prizes.help}>
      <ul className="flex flex-col gap-3">
        {prizes.map((prize, i) => {
          const cost = costs[i] ?? null;
          return (
            <li
              key={prize.key}
              className="flex flex-wrap items-center gap-3 rounded-2xl border p-3"
            >
              <PrizePic prize={prize} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-base leading-snug font-bold">{prize.title}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {cost === null
                    ? W.prizes.soldOut
                    : W.prizes.after(
                        formatPeso(spendFor(prize.points, pesosPerPoint)),
                        cost.toFixed(1),
                      )}
                </span>
              </span>
              <span className="flex items-center gap-1 max-sm:w-full">
                <NumberField
                  value={prize.points}
                  min={POINT_STEP}
                  max={POINTS_MAX}
                  step={POINT_STEP}
                  largeStep={50}
                  onValueChange={(next) => {
                    if (next !== null && Number.isInteger(next)) setPoints(prize.key, next);
                  }}
                  // The ladder sorts itself once the owner is done with a number, not on every tap.
                  onBlur={() => onChange(sorted)}
                  className="w-36 max-sm:flex-1"
                >
                  <NumberFieldGroup className="h-11">
                    <NumberFieldDecrement aria-label={W.prizes.fewer(prize.title)} />
                    <NumberFieldInput
                      aria-label={W.prizes.pointsFor(prize.title)}
                      className="text-base font-extrabold"
                    />
                    <NumberFieldIncrement aria-label={W.prizes.more(prize.title)} />
                  </NumberFieldGroup>
                </NumberField>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground"
                  aria-label={W.prizes.remove(prize.title)}
                  onClick={() => onChange((now) => now.filter((p) => p.key !== prize.key))}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {same !== null || prizes.length === 0 ? (
        <Notice tone="error" icon={<InfoIcon className="size-4" />}>
          {same !== null ? W.prizes.same(same) : W.prizes.none}
        </Notice>
      ) : most > GENEROUS ? (
        <Notice tone="warning" icon={<InfoIcon className="size-4" />}>
          {W.prizes.generous(most.toFixed(0))}
        </Notice>
      ) : null}
      {prizes.length >= POINT_PRIZES_MAX ? (
        <p className="text-sm text-muted-foreground">{W.prizes.full}</p>
      ) : adding ? (
        <AddPrize state={state} onAdd={add} onCancel={() => setAdding(false)} />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-12 gap-2 border-dashed font-bold"
          onClick={() => setAdding(true)}
        >
          <PlusIcon aria-hidden="true" />
          {W.prizes.add}
        </Button>
      )}
    </StepCard>
  );
}

/** A new prize: something from the menu, or money off. It starts at the points that give back the usual share. */
function AddPrize({
  state,
  onAdd,
  onCancel,
}: {
  state: PointsState;
  onAdd: (prize: DraftPrize) => void;
  onCancel: () => void;
}) {
  const { kind } = useShop();
  const A = W.addPrize;
  const [picking, setPicking] = React.useState(false);
  const [off, setOff] = React.useState<number | null>(null);
  const [other, setOther] = React.useState(false);
  const points = (worth: number) => fairPoints(worth, state.pesosPerPoint, state.prizes);
  // Starts on an amount that is not a prize yet.
  const taken = state.prizes.map((p) => p.amount);
  const fresh = OFF_PICKS.find((pick) => pick >= 10_000 && !taken.includes(pick)) ?? OFF_PICKS[0];
  const pickOff = (amount: number) => {
    setOther(false);
    setOff(amount);
  };
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">{A.title}</h3>
          <p className="text-sm text-muted-foreground">{A.body}</p>
        </div>
        <Button type="button" variant="ghost" className="h-11 md:h-9" onClick={onCancel}>
          {W.back.cancel}
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className="h-14 justify-start gap-3 bg-card font-bold"
          onClick={() => setPicking(true)}
        >
          <GiftIcon aria-hidden="true" className="size-5 text-member-text" />
          {A.item}
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-expanded={off !== null}
          className="h-14 justify-start gap-3 bg-card font-bold aria-expanded:border-primary aria-expanded:bg-primary-soft aria-expanded:text-primary"
          onClick={() => pickOff(fresh)}
        >
          <TicketPercentIcon aria-hidden="true" className="size-5 text-warning-text" />
          {A.off}
        </Button>
      </div>
      {off !== null ? (
        <div className="flex flex-col gap-3">
          <ChoiceChips
            label={A.offLabel}
            value={other ? OTHER : String(off)}
            onChange={(next) => {
              if (next === OTHER) setOther(true);
              else pickOff(Number(next));
            }}
            choices={[
              ...OFF_PICKS.map((pick) => ({ value: String(pick), label: formatPeso(pick) })),
              { value: OTHER, label: C.amountOther, className: 'border-dashed' },
            ]}
          />
          {other ? (
            <PesoInput
              value={off}
              aria-label={A.offLabel}
              invalid={off <= 0}
              onChange={setOff}
              className="sm:w-48"
            />
          ) : null}
          <Button
            type="button"
            className="h-11 self-start font-bold"
            disabled={off <= 0}
            onClick={() => onAdd(offPrize(off, points(off)))}
          >
            {A.use}
          </Button>
        </div>
      ) : null}
      <ItemPicker
        open={picking}
        onOpenChange={setPicking}
        kind={kind}
        title={A.pickItem}
        description={A.pickHint}
        itemId={null}
        withVariants
        actionLabel={A.use}
        onUse={(item, variantId) => {
          const size = item.variants.find((v) => v.id === variantId) ?? item.variants[0];
          onAdd(itemPrize(item, variantId, points(size?.price ?? item.basePrice)));
        }}
      />
    </div>
  );
}

/** Step 3, only while changing over: what each stamp a member has becomes. */
function WorthStep({
  value,
  stamps,
  first,
  onChange,
}: {
  value: number;
  stamps: number;
  first: DraftPrize | undefined;
  onChange: (next: number) => void;
}) {
  const full = value * stamps;
  return (
    <StepCard step={3} title={W.change.title} help={W.change.help}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <NumberField
          value={value}
          min={1}
          max={100}
          onValueChange={(next) => {
            if (next !== null && Number.isInteger(next)) onChange(next);
          }}
          className="w-44"
        >
          <NumberFieldGroup className="h-12">
            <NumberFieldDecrement className="h-full w-12" />
            <NumberFieldInput
              aria-label={W.change.label}
              className="text-2xl font-extrabold tabular-nums md:text-2xl"
            />
            <NumberFieldIncrement className="h-full w-12" />
          </NumberFieldGroup>
        </NumberField>
        <p className="min-w-0 flex-1 basis-56 text-sm font-semibold" aria-live="polite">
          {W.change.line(stamps, full)}
        </p>
      </div>
      {first && full < first.points ? (
        <Notice tone="warning" icon={<InfoIcon className="size-4" />}>
          {W.change.short(first.title)}
        </Notice>
      ) : null}
    </StepCard>
  );
}

/** The card as customers see it, with a slider that fills it. */
function TryIt({
  state,
  look,
  dim,
}: {
  state: PointsState;
  look: ShopLook | undefined;
  dim: boolean;
}) {
  const ladder = sorted(state.prizes);
  const top = ladder.at(-1)?.points ?? 100;
  const [share, setShare] = React.useState(0.6);
  const have = Math.round(top * share);
  const next = nextPrize({ prizes: ladder }, have);
  const best = sorted(ladder)
    .filter((p) => p.points <= have)
    .at(-1);
  return (
    <>
      <h2 className="text-sm font-semibold text-muted-foreground">{W.see.title}</h2>
      <div className={dim ? 'opacity-60' : undefined}>
        <ShopLookTheme look={look}>
          <PointsCard
            points={have}
            pointsLabel={W.unit(have)}
            title={
              !next
                ? W.see.all
                : best
                  ? W.see.ready(best.title)
                  : W.see.more(next.points - have, next.title)
            }
            body={best && next ? W.see.saveUp(next.points - have, next.title) : null}
            ready={best !== undefined}
            prizes={ladder.map((p) => ({ id: p.key, points: p.points }))}
            progressLabel={W.see.aria(have)}
          />
        </ShopLookTheme>
      </div>
      <div className="flex flex-col gap-2 rounded-2xl border bg-card p-4 text-sm">
        <span className="font-bold">{W.see.try}</span>
        <Slider
          aria-label={W.see.tryLabel}
          value={[have]}
          min={0}
          max={top}
          onValueChange={(v) => setShare((typeof v === 'number' ? v : (v[0] ?? 0)) / top)}
          className="py-2"
        />
        <span className="text-muted-foreground">
          {W.see.about(have, formatPeso(spendFor(have, state.pesosPerPoint)))}
        </span>
      </div>
    </>
  );
}
