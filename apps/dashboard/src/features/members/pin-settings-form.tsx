import * as React from 'react';
import {
  addMemberWords,
  errorWords,
  isEasyPin,
  PIN_LENGTHS,
  type PinLength,
  type PinSettings,
} from '@smartapp/core';
import { errorCodeOf, useSavePinSettings } from '@smartapp/data';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ChoiceChips } from '@/app/choice-chips';

const W = addMemberWords;
const STARTERS = ['random', 'shared'] as const;
type Starter = (typeof STARTERS)[number];

/** How this shop gives PINs (T216): 4 or 6 digits, and a random starter PIN each or one for everyone. */
export function PinSettingsForm({
  settings,
  onSaved,
}: {
  settings: PinSettings;
  onSaved: () => void;
}) {
  const save = useSavePinSettings();
  const action = useAsyncAction();
  const [length, setLength] = React.useState<PinLength>(settings.length);
  const [starter, setStarter] = React.useState<Starter>(settings.sharedPin ? 'shared' : 'random');
  const [pin, setPin] = React.useState(settings.sharedPin ?? '');
  const [error, setError] = React.useState<string | null>(null);

  const submit = async () => {
    if (starter === 'shared') {
      const problem = pin.length !== length ? W.sharedDigits(length) : null;
      setError(problem ?? (isEasyPin(pin) ? errorWords('pin_too_easy') : null));
      if (problem || isEasyPin(pin)) return;
    }
    try {
      await action.run(() =>
        save.mutateAsync({ length, sharedPin: starter === 'shared' ? pin : null }),
      );
      onSaved();
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field>
        <FieldLabel>{W.length}</FieldLabel>
        <ChoiceChips
          label={W.length}
          look="segments"
          choices={PIN_LENGTHS.map((n) => ({ value: String(n), label: W.digits(n) }))}
          value={String(length)}
          onChange={(value) => {
            setLength(PIN_LENGTHS.find((n) => String(n) === value) ?? 4);
            setError(null);
          }}
        />
      </Field>
      <Field>
        <FieldLabel>{W.starter}</FieldLabel>
        <RadioGroup
          value={starter}
          onValueChange={(value) => setStarter(STARTERS.find((s) => s === value) ?? 'random')}
          className="grid gap-2"
        >
          {STARTERS.map((s) => (
            <label
              key={s}
              htmlFor={`starter-${s}`}
              className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm"
            >
              <RadioGroupItem value={s} id={`starter-${s}`} className="mt-0.5" />
              <span>
                <span className="block font-semibold">{W[s]}</span>
                <span className="text-muted-foreground">
                  {s === 'random' ? W.randomHint : W.sharedHint}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </Field>
      {starter === 'shared' ? (
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="shared-pin">{W.sharedPin}</FieldLabel>
          <Input
            id="shared-pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={length}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              setError(null);
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'shared-pin-error' : undefined}
            className="h-11 text-base tracking-widest"
          />
          {error ? <FieldError id="shared-pin-error">{error}</FieldError> : null}
        </Field>
      ) : null}
      <AsyncButton
        type="submit"
        status={action.status}
        busyLabel={W.settingsSaving}
        doneLabel={W.settingsSaved}
        className="h-12 text-base font-bold"
      >
        {W.settingsSave}
      </AsyncButton>
    </form>
  );
}
