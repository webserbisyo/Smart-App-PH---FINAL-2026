import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { doorWords, pasteLinkWords, teamLinkCode } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { LinkIcon } from 'lucide-react';
import { LockFrame } from './frame.js';
import { LockNotice } from './notice.js';

const W = pasteLinkWords;

/**
 * The owner's link, by hand (T246). A link in a chat opens the browser, never the app on the Home Screen, and on an
 * iPhone only that app may ring. The whole message can be pasted: the code is found in it.
 */
export function PasteLink({
  onCode,
  loggedIn,
}: {
  onCode: (code: string) => void;
  loggedIn: boolean;
}) {
  const id = React.useId();
  const [text, setText] = React.useState('');
  const [wrong, setWrong] = React.useState(false);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const code = teamLinkCode(text);
    if (code) onCode(code);
    else setWrong(true);
  };
  return (
    <LockFrame shop={null}>
      <LockNotice
        icon={LinkIcon}
        title={W.title}
        body={W.body}
        action={
          <>
            <form noValidate onSubmit={submit} className="flex flex-col gap-2 text-left">
              <FieldLabel htmlFor={id}>{W.label}</FieldLabel>
              <Input
                id={id}
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-12 text-base"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setWrong(false);
                }}
                aria-invalid={wrong}
                aria-describedby={wrong ? `${id}-wrong` : undefined}
              />
              {wrong ? <FieldError id={`${id}-wrong`}>{W.wrong}</FieldError> : null}
              <Button
                type="submit"
                className="h-12 w-full text-base font-bold"
                disabled={text.trim() === ''}
              >
                {W.go}
              </Button>
            </form>
            <Button
              variant="outline"
              className="h-12 w-full text-base font-bold"
              nativeButton={false}
              render={<Link to="/" />}
            >
              {loggedIn ? doorWords.link.home : W.login}
            </Button>
          </>
        }
      />
    </LockFrame>
  );
}
