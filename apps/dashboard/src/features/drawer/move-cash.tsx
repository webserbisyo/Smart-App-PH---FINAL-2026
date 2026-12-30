import * as React from 'react';
import {
  BanknoteArrowDownIcon,
  BanknoteArrowUpIcon,
  BikeIcon,
  CheckIcon,
  CoinsIcon,
  HandCoinsIcon,
  PencilLineIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  Undo2Icon,
  UsersIcon,
  VaultIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  askWords,
  CASH_IN_WHY,
  CASH_IN_WHYS,
  CASH_NOTE_MAX,
  CASH_OUT_WHY,
  CASH_OUT_WHYS,
  cashOutFor,
  DRAWER_MAX,
  drawerWords,
  errorWords,
  formatPeso,
  type Ask,
  type CashInWhy,
  type CashOutWhy,
  type MyDrawer,
} from '@smartapp/core';
import { errorCodeOf, useAsk, useAskForYes, useMoveCash, useStopAsk } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { firstName } from '@/app/asks/ask-card';
import { AskWait } from '@/app/asks/ask-wait';
import { useMoneyRule } from '@/app/asks/use-money-rule';
import { ChoiceChips } from '@/app/choice-chips';
import { holdLock } from '@/app/lock';
import { useStaff } from '@/app/me';
import { PesoInput } from '@/app/peso-input';
import { StepTrack, type TrackStep } from '@/app/step-track';
import { StaffFace } from '@/app/team/staff-face';
import { useOnlineStatus } from '@/app/use-online-status';

const W = drawerWords.move;
const QUICK = [10_000, 20_000, 50_000, 100_000] as const;

const OUT_ICONS: Readonly<Record<CashOutWhy, LucideIcon>> = {
  supplies: ShoppingCartIcon,
  rider: BikeIcon,
  change: CoinsIcon,
  safe: VaultIcon,
  staff: UsersIcon,
  other: PencilLineIcon,
};
const IN_ICONS: Readonly<Record<CashInWhy, LucideIcon>> = {
  float: CoinsIcon,
  change: BanknoteArrowDownIcon,
  unused: Undo2Icon,
  other: PencilLineIcon,
};

const HOW_MUCH: TrackStep = { icon: BanknoteArrowUpIcon, label: W.steps.amount };
const GET_YES: TrackStep = { icon: ShieldCheckIcon, label: W.steps.yes };
const TAKE: TrackStep = { icon: HandCoinsIcon, label: W.steps.take };

export type MoveKind = 'out' | 'in';
type OpenDrawer = NonNullable<MyDrawer['open']>;

/**
 * Cash that leaves the drawer, or goes in it, for something else than an order (T232). Out has the same limit and the
 * same yes as money back; in needs neither.
 */
export function MoveCash({
  drawer,
  kind,
  open,
  onClose,
}: {
  drawer: OpenDrawer;
  // Kept while the window slides away.
  kind: MoveKind;
  open: boolean;
  onClose: () => void;
}) {
  const stop = useStopAsk();
  // The question this window sent, taken back when the window closes before the cash was taken.
  const asked = React.useRef<string | null>(null);
  const close = () => {
    if (asked.current) void stop.mutateAsync({ id: asked.current }).catch(() => undefined);
    asked.current = null;
    onClose();
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      title={kind === 'out' ? drawerWords.out.title : drawerWords.in.title}
      scroll
    >
      {kind === 'out' ? (
        <TakeOut
          drawerId={drawer.id}
          onAsked={(id) => {
            asked.current = id;
          }}
          onClose={close}
        />
      ) : (
        <PutIn drawerId={drawer.id} onClose={close} />
      )}
    </ResponsiveDialog>
  );
}

function TakeOut({
  drawerId,
  onAsked,
  onClose,
}: {
  drawerId: string;
  onAsked: (id: string | null) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = React.useState(0);
  const [why, setWhy] = React.useState<CashOutWhy | null>(null);
  const [note, setNote] = React.useState('');
  // `alone`: within what this person may take without asking.
  const [step, setStep] = React.useState<'form' | 'alone' | { askId: string; since: number }>(
    'form',
  );
  const online = useOnlineStatus();
  const rule = useMoneyRule(amount, true);
  const askForYes = useAskForYes();
  const move = useMoveCash();
  const take = useAsyncAction();
  const askId = typeof step === 'string' ? null : step.askId;
  const asked = useAsk(askId);
  // A shared tablet locks after two quiet minutes; the owner may need longer to answer.
  React.useEffect(() => holdLock(), []);

  const cash = why ? { amount, why, note: why === 'other' ? note.trim() : null } : null;
  const ready = cash !== null && amount > 0 && cash.note !== '';
  const mustAsk = askId !== null || rule.asks;
  const said = asked.data;
  const taking = step === 'alone' || said?.status === 'yes' || take.busy;

  const failed = (err: unknown) => {
    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    // Their limit changed, or the yes ran out: back to the start with what they typed.
    if (step === 'alone') setStep('form');
    else void asked.refetch();
  };
  const ask = () => {
    if (!cash) return;
    askForYes
      .mutateAsync({ cause: 'cash_out', ...cash })
      .then((sent) => {
        onAsked(sent.id);
        setStep({ askId: sent.id, since: Date.now() });
      })
      .catch(failed);
  };
  const takeIt = () => {
    if (!cash) return;
    take
      .run(() => move.mutateAsync({ id: drawerId, kind: 'out', ...cash, askId }))
      .then(() => {
        onAsked(null);
        notify({ title: W.out(formatPeso(amount)), tone: 'success' });
        onClose();
      })
      .catch(failed);
  };

  const steps = mustAsk ? [HOW_MUCH, GET_YES, TAKE] : [HOW_MUCH, TAKE];
  return (
    <div className="flex flex-col gap-5">
      <StepTrack steps={steps} at={taking ? steps.length - 1 : askId ? 1 : 0} />
      {taking && cash ? (
        <TakeNow
          amount={amount}
          why={cashOutFor(cash.why, cash.note)}
          yes={said?.answer?.by ?? null}
          status={take.status}
          disabled={!online}
          onTake={takeIt}
        />
      ) : askId ? (
        said ? (
          <AskWait
            ask={said}
            since={typeof step === 'string' ? 0 : step.since}
            onStop={onClose}
            onClose={onClose}
            onAgain={() => {
              onAsked(null);
              setStep('form');
            }}
          />
        ) : null
      ) : (
        <>
          <Amount value={amount} onChange={setAmount} />
          <Why
            title={W.whatFor}
            options={CASH_OUT_WHYS.map((id) => ({
              id,
              icon: OUT_ICONS[id],
              label: CASH_OUT_WHY[id],
            }))}
            value={why}
            onChange={setWhy}
          />
          {why === 'other' ? <Note value={note} onChange={setNote} /> : null}
          <ResponsiveDialogFooter>
            {rule.line && amount > 0 ? (
              <p className="pb-2 text-center text-sm text-muted-foreground">{rule.line}</p>
            ) : null}
            <Button
              className="h-12 w-full gap-2 text-base font-bold tabular-nums"
              disabled={!ready || !online || askForYes.isPending}
              onClick={mustAsk ? ask : () => setStep('alone')}
            >
              {mustAsk ? (
                <ShieldCheckIcon aria-hidden="true" />
              ) : (
                <HandCoinsIcon aria-hidden="true" />
              )}
              {amount === 0
                ? W.pick
                : why === null
                  ? W.pickWhy(formatPeso(amount))
                  : mustAsk
                    ? askWords.askFor(formatPeso(amount))
                    : W.takeOut(formatPeso(amount))}
            </Button>
          </ResponsiveDialogFooter>
        </>
      )}
    </div>
  );
}

/** The cash goes now: how much and what for, as big as it matters. One tap writes it down. */
function TakeNow({
  amount,
  why,
  yes,
  status,
  disabled,
  onTake,
}: {
  amount: number;
  why: string;
  // Who said yes, when somebody had to.
  yes: NonNullable<Ask['answer']>['by'] | null;
  status: React.ComponentProps<typeof AsyncButton>['status'];
  disabled: boolean;
  onTake: () => void;
}) {
  const me = useStaff()?.person ?? null;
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
        <p className="text-base font-bold text-muted-foreground">{W.takeFrom}</p>
        <p className="text-6xl leading-tight font-extrabold tabular-nums">{formatPeso(amount)}</p>
      </div>
      <p className="text-sm wrap-anywhere text-muted-foreground">{why}</p>
      <AsyncButton
        status={status}
        busyLabel={W.saving}
        doneLabel={W.out(formatPeso(amount))}
        disabled={disabled}
        className="h-14 w-full gap-2 text-base font-bold"
        onClick={onTake}
      >
        <CheckIcon aria-hidden="true" />
        {W.tookIt}
      </AsyncButton>
      <p className="text-xs text-muted-foreground">{W.saved(me ? firstName(me) : null)}</p>
    </div>
  );
}

function PutIn({ drawerId, onClose }: { drawerId: string; onClose: () => void }) {
  const [amount, setAmount] = React.useState(0);
  const [why, setWhy] = React.useState<CashInWhy | null>(null);
  const [note, setNote] = React.useState('');
  const online = useOnlineStatus();
  const move = useMoveCash();
  const put = useAsyncAction();
  const text = note.trim();
  const ready = why !== null && amount > 0 && (why !== 'other' || text !== '');
  const save = () => {
    if (!why) return;
    put
      .run(() =>
        move.mutateAsync({
          id: drawerId,
          kind: 'in',
          amount,
          why,
          note: why === 'other' ? text : null,
        }),
      )
      .then(() => {
        notify({ title: W.in(formatPeso(amount)), tone: 'success' });
        onClose();
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <div className="flex flex-col gap-5">
      <Amount value={amount} onChange={setAmount} />
      <Why
        title={W.whereFrom}
        options={CASH_IN_WHYS.map((id) => ({ id, icon: IN_ICONS[id], label: CASH_IN_WHY[id] }))}
        value={why}
        onChange={setWhy}
      />
      {why === 'other' ? <Note value={note} onChange={setNote} /> : null}
      <ResponsiveDialogFooter>
        <AsyncButton
          status={put.status}
          busyLabel={W.saving}
          doneLabel={W.in(formatPeso(amount))}
          disabled={!ready || !online}
          className="h-12 w-full gap-2 text-base font-bold tabular-nums"
          onClick={save}
        >
          <BanknoteArrowDownIcon aria-hidden="true" />
          {amount === 0
            ? W.pick
            : why === null
              ? W.pickFrom(formatPeso(amount))
              : W.putIn(formatPeso(amount))}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </div>
  );
}

/** The amounts people take most, and any other one typed. */
function Amount({ value, onChange }: { value: number; onChange: (centavos: number) => void }) {
  const id = React.useId();
  const quick = QUICK.find((q) => q === value);
  return (
    <section className="flex flex-col gap-2">
      <h3 id={id} className="text-base font-bold">
        {W.howMuch}
      </h3>
      <ChoiceChips
        label={W.quick}
        value={quick ? String(quick) : null}
        onChange={(next) => onChange(Number(next))}
        className="grid grid-cols-4"
        itemClassName="h-14 justify-center px-1 text-base font-extrabold tabular-nums"
        choices={QUICK.map((q) => ({ value: String(q), label: formatPeso(q) }))}
      />
      <PesoInput
        value={value}
        onChange={(centavos) => onChange(Math.min(DRAWER_MAX, centavos))}
        aria-label={W.amount}
        placeholder={W.other}
        enterKeyHint="done"
        className="h-12 rounded-xl md:h-12"
      />
    </section>
  );
}

function Why<Id extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly { id: Id; icon: LucideIcon; label: string }[];
  value: Id | null;
  onChange: (id: Id) => void;
}) {
  const id = React.useId();
  return (
    <section className="flex flex-col gap-2">
      <h3 id={id} className="text-base font-bold">
        {title}
      </h3>
      <ToggleGroup
        value={value ? [value] : []}
        onValueChange={(next) => {
          const picked = options.find((o) => o.id === next[0]);
          if (picked) onChange(picked.id);
        }}
        aria-labelledby={id}
        spacing={2}
        className="grid w-full grid-cols-2"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.id}
            value={o.id}
            className="h-14 min-w-0 justify-start gap-2.5 rounded-2xl border border-border bg-card px-3 text-left font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
          >
            <o.icon aria-hidden="true" className="size-5" />
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  );
}

function Note({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const id = React.useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{W.note}</FieldLabel>
      <Input
        id={id}
        value={value}
        maxLength={CASH_NOTE_MAX}
        autoComplete="off"
        enterKeyHint="done"
        className="h-12 rounded-xl text-base"
        onChange={(e) => onChange(e.target.value)}
      />
      <FieldDescription>{W.noteHint}</FieldDescription>
    </Field>
  );
}
