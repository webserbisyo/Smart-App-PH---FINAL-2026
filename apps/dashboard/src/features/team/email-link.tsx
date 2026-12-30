import * as React from 'react';
import { CheckCircle2Icon, MailIcon } from 'lucide-react';
import { EmailLinkInputSchema, errorWords, handOverWords } from '@smartapp/core';
import { errorCodeOf, useEmailLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Spinner } from '@smartapp/ui/components/spinner';
import { useNow } from '@/app/orders/use-now';

const W = handOverWords.email;

/** Sends the link to the person's own email (T244), for who wants it: the message and the QR stay. */
export function EmailLink({ deviceId, code }: { deviceId: string; code: string }) {
  const id = React.useId();
  const [email, setEmail] = React.useState('');
  const [bad, setBad] = React.useState(false);
  const { mutate, isPending, error, data, reset } = useEmailLink();
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const now = useNow(1000);
  const limit = error !== null && errorCodeOf(error) === 'email_limit';
  const over = limit || data?.nextAt === null;
  const wait = data?.nextAt ? Math.ceil((Date.parse(data.nextAt) - now.getTime()) / 1000) : 0;
  const problem = bad ? W.invalid : error ? errorWords(errorCodeOf(error)) : null;

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = EmailLinkInputSchema.shape.email.safeParse(email);
    setBad(!parsed.success);
    if (!parsed.success || isPending || wait > 0) return;
    mutate(
      { id: deviceId, code, email: parsed.data },
      { onSuccess: () => setSentTo(parsed.data), onError: () => setSentTo(null) },
    );
  };
  return (
    <form noValidate onSubmit={send} className="mt-4 flex flex-col gap-2 border-t py-4">
      {/* The answer stands over the box: under it, a small screen would hide it behind Done. */}
      {over ? null : <FieldLabel htmlFor={id}>{W.label}</FieldLabel>}
      {problem ? <FieldError id={`${id}-problem`}>{problem}</FieldError> : null}
      <div role="status">
        {sentTo && !problem ? (
          <p className="flex items-start gap-2 text-sm">
            <CheckCircle2Icon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-success-text"
            />
            <span className="min-w-0 break-words">
              {W.sent(sentTo)}
              {over ? ` ${W.noMore}` : null}
            </span>
          </p>
        ) : null}
      </div>
      {over ? null : (
        <div className="flex flex-wrap gap-2">
          <Input
            id={id}
            type="email"
            inputMode="email"
            // Someone else's address, not the owner's own.
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-12 min-w-48 flex-1 text-base"
            placeholder={W.placeholder}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setBad(false);
              if (error) reset();
            }}
            aria-invalid={problem !== null}
            aria-describedby={problem ? `${id}-problem` : undefined}
          />
          <Button
            type="submit"
            variant="outline"
            className="h-12 grow gap-2 px-5 font-bold sm:grow-0"
            disabled={isPending || wait > 0 || email.trim() === ''}
          >
            {isPending ? <Spinner aria-hidden="true" /> : <MailIcon aria-hidden="true" />}
            <span className="tabular-nums">
              {wait > 0 ? W.againIn(wait) : sentTo ? W.again : W.send}
            </span>
          </Button>
        </div>
      )}
    </form>
  );
}
