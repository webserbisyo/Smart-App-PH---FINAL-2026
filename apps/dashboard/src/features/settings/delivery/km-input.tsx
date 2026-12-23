import * as React from 'react';
import { settingsWords } from '@smartapp/core';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';

const W = settingsWords.delivery;

export function kmText(km: number): string {
  return Number.isInteger(km) ? String(km) : km.toFixed(1);
}

/** Kilometres with one decimal; the text is kept while typing ("2.") so the dot isn't lost. */
export function KmInput({
  id,
  label,
  from,
  value,
  invalid,
  onChange,
}: {
  id?: string | undefined;
  label?: string | undefined;
  // Where the row starts, said before the box: "0 to".
  from?: number | undefined;
  value: number;
  invalid: boolean;
  onChange: (km: number) => void;
}) {
  const [text, setText] = React.useState(() => kmText(value));
  const [last, setLast] = React.useState(value);
  if (value !== last) {
    setLast(value);
    if (Number(text.replace(',', '.')) !== value) setText(kmText(value));
  }
  return (
    <InputGroup className="h-11 bg-card">
      {from === undefined ? null : (
        <InputGroupAddon className="text-foreground">{W.from(kmText(from))}</InputGroupAddon>
      )}
      <InputGroupInput
        id={id}
        aria-label={label}
        className="tabular-nums"
        inputMode="decimal"
        value={text}
        aria-invalid={invalid ? true : undefined}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d.,]/g, '');
          setText(next);
          const km = Math.round(Number(next.replace(',', '.')) * 10) / 10;
          if (next && Number.isFinite(km) && km <= 100) onChange(km);
        }}
        onBlur={() => setText(kmText(value))}
      />
      <InputGroupAddon align="inline-end">km</InputGroupAddon>
    </InputGroup>
  );
}
