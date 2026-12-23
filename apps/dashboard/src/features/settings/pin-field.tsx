import * as React from 'react';
import { CheckCircle2Icon, CircleAlertIcon, MapPinIcon, XIcon } from 'lucide-react';
import { isShortMapsLink, parseMapsLink, settingsWords, type LatLng } from '@smartapp/core';
import { useResolveMapsLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Spinner } from '@smartapp/ui/components/spinner';

const W = settingsWords.shop;

/** Paste a Google Maps link; a short link is read by the server (no Maps API, decision Location A). */
export function PinField({
  pin,
  onChange,
}: {
  pin: LatLng | null;
  onChange: (pin: LatLng | null) => void;
}) {
  const [text, setText] = React.useState('');
  const [bad, setBad] = React.useState(false);
  const resolve = useResolveMapsLink();

  const read = async (value: string) => {
    const trimmed = value.trim();
    setBad(false);
    if (!trimmed) return;
    const parsed = parseMapsLink(trimmed);
    if (parsed) {
      onChange(parsed);
      setText('');
      return;
    }
    if (isShortMapsLink(trimmed)) {
      try {
        onChange(await resolve.mutateAsync({ url: trimmed }));
        setText('');
        return;
      } catch {
        // Falls through to the error line.
      }
    }
    setBad(true);
  };

  return (
    <Field data-invalid={bad ? true : undefined}>
      {/* The row over it says the same with the Google Maps mark. */}
      <FieldLabel htmlFor="shop-pin" className="sr-only">
        {W.pin}
      </FieldLabel>
      {pin ? (
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm text-success-soft-foreground">
          <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {W.pinFound(pin.lat.toFixed(5), pin.lng.toFixed(5))}
            <span className="block text-xs opacity-80">{W.pinSet}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 md:size-9"
            aria-label={W.pinClear}
            onClick={() => onChange(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : null}
      <div className="relative">
        <MapPinIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id="shop-pin"
          type="url"
          inputMode="url"
          value={text}
          placeholder={W.pinPlaceholder}
          className="h-11 pl-9 md:h-9"
          aria-invalid={bad ? true : undefined}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (pasted) {
              e.preventDefault();
              setText(pasted);
              void read(pasted);
            }
          }}
          onBlur={() => void read(text)}
        />
        {resolve.isPending ? (
          <Spinner
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2"
            aria-label={W.pinChecking}
          />
        ) : null}
      </div>
      {bad ? (
        <FieldError className="flex items-start gap-1">
          <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {W.pinBad}
        </FieldError>
      ) : (
        <FieldDescription>{W.pinHelp}</FieldDescription>
      )}
    </Field>
  );
}
