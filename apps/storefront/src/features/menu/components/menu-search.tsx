'use client';

import { useState } from 'react';
import { words } from '@smartapp/core';
import { Field } from '@smartapp/ui/components/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@smartapp/ui/components/input-group';
import { Spinner } from '@smartapp/ui/components/spinner';
import { SearchIcon, XIcon } from 'lucide-react';

export interface MenuSearchProps {
  // "search" so Home's search pill (/menu#search) lands on it.
  id: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  isPending?: boolean;
  className?: string | undefined;
}

/**
 * Menu search (c-input-group-37: search icon and clear button; c-input-group-15: spinner while
 * filtering). 44 px tall, 16 px text, a round pill on the glass bar.
 */
export function MenuSearch({
  id,
  placeholder,
  value,
  onChange,
  isPending,
  className,
}: MenuSearchProps) {
  // What is being typed (T199). The address follows a moment later and drops a space at the end, so the box
  // keeps its own text until the two are the same: no letter is lost and two words can be typed.
  const [typed, setTyped] = useState<string | null>(null);
  if (typed !== null && typed === value) setTyped(null);
  const text = typed ?? value;
  const change = (next: string) => {
    setTyped(next);
    onChange(next);
  };

  return (
    <Field className={className}>
      <InputGroup className="h-11 rounded-full bg-card shadow-xs">
        <InputGroupAddon align="inline-start" className="pl-4">
          <SearchIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        </InputGroupAddon>

        <InputGroupInput
          id={id}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={placeholder}
          aria-label={placeholder}
          value={text}
          onChange={(event) => change(event.target.value)}
          onBlur={() => setTyped((now) => now?.trim() ?? null)}
          className="text-base [&::-webkit-search-cancel-button]:hidden"
        />

        {isPending ? (
          <InputGroupAddon align="inline-end" className="pr-4">
            <Spinner className="size-4 text-muted-foreground" />
          </InputGroupAddon>
        ) : text.length > 0 ? (
          <InputGroupAddon align="inline-end" className="pr-1.5">
            <InputGroupButton
              aria-label={words.storefrontShell.menu.clearSearch}
              size="icon-sm"
              variant="ghost"
              className="size-8 rounded-full"
              onClick={() => change('')}
            >
              <XIcon className="size-4" aria-hidden="true" />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    </Field>
  );
}
