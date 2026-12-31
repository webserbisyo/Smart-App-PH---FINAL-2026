import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { authWords, errorWords, teamCodeText, teamLinkCode, words } from '@smartapp/core';
import { errorCodeOf, useOpenDeviceLink } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { staffDoor } from '@/app/data';
import { forgetShellSession } from '@/app/shell-session';
import { useOnlineStatus } from '@/app/use-online-status';

const W = authWords.team;

/**
 * The Team side of Log in (T255): the short code from the owner, once per phone or computer. Then the faces and the
 * PIN on /lock, like a link. The whole link or the owner's message can be pasted here too: the code is found in it.
 */
export function TeamCodeForm() {
  const id = React.useId();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const open = useOpenDeviceLink(staffDoor);
  const [text, setText] = React.useState('');
  const [problem, setProblem] = React.useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const code = teamLinkCode(text);
    if (!code) {
      setProblem(W.bad);
      return;
    }
    setProblem(null);
    open.mutate(
      { code },
      {
        onSuccess: () => {
          forgetShellSession();
          void navigate({ to: '/lock', replace: true });
        },
        onError: (error) => {
          const c = errorCodeOf(error);
          setProblem(c === 'link_ended' ? W.ended : errorWords(c));
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={submit}>
      <FieldGroup>
        <Field data-invalid={problem !== null}>
          <FieldLabel htmlFor={id}>{W.label}</FieldLabel>
          <Input
            id={id}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={W.placeholder}
            className="h-12 text-center font-mono text-lg tracking-widest uppercase placeholder:normal-case"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setProblem(null);
            }}
            onBlur={() => {
              // Typed without the dash: shown the way the owner reads it out.
              const code = teamLinkCode(text);
              if (code && code.length === 8) setText(teamCodeText(code));
            }}
            disabled={open.isPending}
            aria-invalid={problem !== null}
            aria-describedby={problem ? `${id}-problem` : `${id}-hint`}
          />
          {problem ? (
            <FieldError id={`${id}-problem`}>{problem}</FieldError>
          ) : (
            <FieldDescription id={`${id}-hint`}>{W.hint}</FieldDescription>
          )}
        </Field>
        <Field>
          <Button
            type="submit"
            disabled={open.isPending || !isOnline || text.trim() === ''}
            className="h-12 w-full text-base font-semibold"
          >
            {!isOnline ? words.auth.offline : open.isPending ? W.opening : W.go}
          </Button>
          <FieldDescription className="text-center">{W.next}</FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
